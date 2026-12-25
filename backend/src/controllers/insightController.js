const prisma = require('../lib/prisma');
const {
  parseMonth,
  buildMonthStats,
  buildSummaryText,
} = require('../lib/monthSummary');
const { generateAiSummary } = require('../lib/aiSummary');
const { todayInAppZone, monthKeyOf } = require('../lib/dates');
const { normalizeLang, localeOf, categoryLabel } = require('../lib/i18n');

// Mês de hoje no fuso do app (o mesmo usado no resto do back)
const thisMonthKey = () => monthKeyOf(todayInAppZone());

// "2026-10" -> "outubro de 2026" (ou "October 2026", "octubre de 2026")
function monthLabel(monthKey, lang) {
  const [year, month] = monthKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(localeOf(lang), {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

// POST /insights/month  { "month": "2026-10", "lang": "en" }  (sem month = mês atual)
// lang: idioma do app na hora; sem ele, vale o idioma guardado na conta
async function monthInsight(req, res) {
  const userId = req.userId;
  const monthKey = req.body?.month ?? thisMonthKey();
  const range = parseMonth(monthKey);

  if (!range) {
    return res.status(400).json({ error: 'Mês inválido. Use o formato AAAA-MM.' });
  }

  try {
    // Mês pedido + mês anterior em uma consulta só
    const transactions = await prisma.transaction.findMany({
      where: { userId, date: { gte: range.prevStart, lt: range.end } },
      select: {
        amount: true,
        date: true,
        category: { select: { name: true, type: true } },
      },
    });

    const current = transactions.filter((t) => t.date >= range.start);
    const previous = transactions.filter((t) => t.date < range.start);

    if (current.length === 0) {
      return res.status(422).json({ error: 'Não há transações nesse mês para resumir.' });
    }

    let lang = req.body?.lang;
    if (!lang) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { language: true } });
      lang = user?.language;
    }
    lang = normalizeLang(lang);

    const stats = buildMonthStats(current, previous);
    // Categorias padrão no idioma da pessoa (no texto local, no da IA e nos números)
    for (const c of stats.expensesByCategory) c.name = categoryLabel(c.name, lang);
    // Mês atual (ou futuro) ainda não fechou: o texto fala em "até agora"
    const ongoing = monthKey >= thisMonthKey();
    const localSummary = buildSummaryText(monthKey, stats, { ongoing, lang });

    // A IA só redige a partir dos totais; se falhar, o texto local é a resposta
    const ai = await generateAiSummary({
      monthLabel: monthLabel(monthKey, lang),
      stats,
      localSummary,
      ongoing,
      lang,
    });

    return res.status(200).json({
      month: monthKey,
      ongoing,
      summary: ai ? ai.text : localSummary,
      source: ai ? 'ai' : 'local',
      stats,
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao gerar o resumo do mês.' });
  }
}

module.exports = { monthInsight };
