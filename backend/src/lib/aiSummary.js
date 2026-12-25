// Resumo do mês escrito por um LLM (Google Gemini), com o texto local como reserva.
//
// Regras de projeto:
// - Só totais agregados saem do servidor (nada de descrições, nomes ou e-mails).
// - Os números são calculados aqui; o modelo só redige. Se o texto citar um valor
//   em reais que não foi enviado, a resposta é descartada (proteção contra
//   "alucinação" de números) e o app usa o resumo montado por regras.
// - Qualquer falha (sem chave, timeout, erro HTTP, resposta vazia) devolve null,
//   e quem chamou cai no texto local. A IA nunca derruba o recurso.

const DEFAULT_MODEL = 'gemini-flash-lite-latest';
const TIMEOUT_MS = 8000;
const MAX_CHARS = 1500;

const { normalizeLang, moneyFor } = require('./i18n');

// Normaliza espaços (o Intl usa espaço não separável depois de "R$")
const normalizeSpaces = (text) => text.replace(/[\u00a0\u202f]/g, ' ');

// "R$ 1.234,56" (português e espanhol) ou "R$1,234.56" (inglês) -> centavos
function centsOf(raw, lang) {
  const digits = raw.replace(/R\$\s?/, '').replace(/[.,]$/, '');
  const [thousands, decimal] = normalizeLang(lang) === 'en' ? [',', '.'] : ['.', ','];
  const [whole, fraction = ''] = digits.split(decimal);
  const n = Number(`${whole.split(thousands).join('')}.${fraction.padEnd(2, '0').slice(0, 2)}`);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

const MONEY_RE = /R\$ ?\d[\d.,]*/g;

// Todos os valores em reais que o modelo pode citar, em centavos
function allowedMoneyValues(stats, localSummary, lang = 'pt') {
  const values = [
    stats.income,
    stats.expense,
    stats.balance,
    Math.abs(stats.balance),
    stats.previousMonth.income,
    stats.previousMonth.expense,
  ];
  for (const c of stats.expensesByCategory) {
    values.push(c.total, c.previousTotal);
  }
  const allowed = new Set(values.map((n) => Math.round(n * 100)));
  // Valores que já aparecem no texto local também são confiáveis
  for (const m of normalizeSpaces(localSummary).match(MONEY_RE) || []) {
    allowed.add(centsOf(m, lang));
  }
  return allowed;
}

// true se todo "R$ x" do texto estiver na lista permitida (comparado em centavos,
// para valer em qualquer idioma: "R$ 3.000" e "R$3,000.00" são o mesmo valor)
function moneyValuesAreGrounded(text, allowed, lang = 'pt') {
  const found = normalizeSpaces(text).match(MONEY_RE) || [];
  return found.every((m) => allowed.has(centsOf(m, lang)));
}

// Tira marcações de markdown e espaços extras que o modelo às vezes devolve
function cleanText(text) {
  return text
    .replace(/\*\*|__|#+\s?/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function buildPrompt(monthLabel, stats, localSummary, ongoing, lang) {
  const money = moneyFor(lang);
  const facts = {
    mes: monthLabel,
    mesEmAndamento: ongoing,
    receitas: money(stats.income),
    despesas: money(stats.expense),
    saldo: money(stats.balance),
    taxaDeEconomia: stats.savingsRate === null ? null : `${stats.savingsRate}%`,
    despesasPorCategoria: stats.expensesByCategory.map((c) => ({
      categoria: c.name,
      total: money(c.total),
      participacao: `${c.share}%`,
      mesAnterior: money(c.previousTotal),
      variacao: c.changePct === null ? null : `${c.changePct}%`,
    })),
    mesAnterior: stats.previousMonth.hasData
      ? { receitas: money(stats.previousMonth.income), despesas: money(stats.previousMonth.expense) }
      : null,
  };

  return [
    'Dados do mês (JSON):',
    JSON.stringify(facts, null, 2),
    '',
    'Resumo de referência, já conferido:',
    localSummary,
  ].join('\n');
}

// Idioma em que a pessoa usa o app; a instrução fica em português para todos
const LANGUAGE_LINE = {
  pt: 'Escreva em português do Brasil, em segunda pessoa ("você"), tom próximo e direto, sem julgamentos.',
  en: 'Escreva em inglês dos Estados Unidos, em segunda pessoa ("you"), tom próximo e direto, sem julgamentos.',
  es: 'Escreva em espanhol neutro, em segunda pessoa com "tú", tom próximo e direto, sem julgamentos.',
};
const ONGOING_WORDS = { pt: '"até agora"', en: '"so far"', es: '"hasta ahora"' };

const systemInstruction = (lang) => [
  'Você escreve o resumo financeiro mensal de um app brasileiro de controle de gastos.',
  LANGUAGE_LINE[lang],
  'Use exatamente 3 parágrafos curtos separados por uma linha em branco:',
  '1) panorama de receitas, despesas e saldo; 2) destaques por categoria e comparação com o mês anterior;',
  '3) uma sugestão prática e específica para o próximo mês.',
  'Use somente os valores em reais fornecidos, copiados exatamente como estão. Não faça contas novas nem invente números.',
  `Se o mês estiver em andamento, fale em ${ONGOING_WORDS[lang]} e não compare com o mês anterior.`,
  'Sem markdown, sem listas, sem emojis, sem saudação e no máximo 120 palavras.',
].join(' ');

// fetchImpl e env podem ser trocados nos testes
async function generateAiSummary(
  { monthLabel, stats, localSummary, ongoing, lang: rawLang },
  { fetchImpl = globalThis.fetch, env = process.env } = {},
) {
  const lang = normalizeLang(rawLang);
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey || typeof fetchImpl !== 'function') return null;

  const model = env.GEMINI_MODEL || DEFAULT_MODEL;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemInstruction(lang) }] },
        contents: [{ role: 'user', parts: [{ text: buildPrompt(monthLabel, stats, localSummary, ongoing, lang) }] }],
        generationConfig: { temperature: 0.4, maxOutputTokens: 400 },
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
      console.warn(`[resumo-ia] Gemini respondeu ${response.status}; usando o texto local.`);
      return null;
    }

    const data = await response.json();
    const raw = (data?.candidates?.[0]?.content?.parts || [])
      .map((p) => p.text || '')
      .join('');
    const text = cleanText(raw);

    if (!text || text.length > MAX_CHARS) return null;

    if (!moneyValuesAreGrounded(text, allowedMoneyValues(stats, localSummary, lang), lang)) {
      console.warn('[resumo-ia] Texto citou valor fora dos dados; usando o texto local.');
      return null;
    }

    return { text, model };
  } catch (error) {
    console.warn(`[resumo-ia] Falha ao chamar o Gemini (${error.name}); usando o texto local.`);
    return null;
  }
}

module.exports = {
  generateAiSummary,
  // exportados para teste
  moneyValuesAreGrounded,
  allowedMoneyValues,
  cleanText,
};
