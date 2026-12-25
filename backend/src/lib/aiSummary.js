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

// Os dados vão com chaves em inglês (neutras): chaves em português faziam o
// modelo copiar palavras como "despesas" num texto em espanhol.
function buildPrompt(monthLabel, stats, localSummary, ongoing, lang) {
  const money = moneyFor(lang);
  const facts = {
    month: monthLabel,
    monthInProgress: ongoing,
    income: money(stats.income),
    expenses: money(stats.expense),
    balance: money(stats.balance),
    savingsRate: stats.savingsRate === null ? null : `${stats.savingsRate}%`,
    expensesByCategory: stats.expensesByCategory.map((c) => ({
      category: c.name,
      total: money(c.total),
      share: `${c.share}%`,
      previousMonth: money(c.previousTotal),
      change: c.changePct === null ? null : `${c.changePct}%`,
    })),
    previousMonth: stats.previousMonth.hasData
      ? { income: money(stats.previousMonth.income), expenses: money(stats.previousMonth.expense) }
      : null,
  };

  return [
    PROMPT_LABELS[lang].data,
    JSON.stringify(facts, null, 2),
    '',
    PROMPT_LABELS[lang].reference,
    localSummary,
  ].join('\n');
}

const PROMPT_LABELS = {
  pt: { data: 'Dados do mês (JSON):', reference: 'Resumo de referência, já conferido:' },
  en: { data: 'Month data (JSON):', reference: 'Reference summary, already checked:' },
  es: { data: 'Datos del mes (JSON):', reference: 'Resumen de referencia, ya revisado:' },
};

// A instrução vai inteira no idioma da resposta: assim o modelo não mistura
// português num texto em inglês ou espanhol.
const INSTRUCTIONS = {
  pt: (ongoing) => [
    'Você escreve o resumo financeiro mensal de um app brasileiro de controle de gastos.',
    'Escreva em português do Brasil, em segunda pessoa ("você"), tom próximo e direto, sem julgamentos.',
    'Use exatamente 3 parágrafos curtos separados por uma linha em branco:',
    '1) panorama de receitas, despesas e saldo; 2) destaques por categoria e comparação com o mês anterior;',
    '3) uma sugestão prática e específica para o próximo mês.',
    'Use somente os valores em reais fornecidos, copiados exatamente como estão. Não faça contas novas nem invente números.',
    ongoing ? 'O mês está em andamento: fale em "até agora" e não compare com o mês anterior.' : '',
    'Sem markdown, sem listas, sem emojis, sem saudação e no máximo 120 palavras.',
  ],
  en: (ongoing) => [
    'You write the monthly money summary for a Brazilian personal finance app.',
    'Write only in natural American English, addressing the reader as "you", in a warm, direct, non-judgmental tone.',
    'Do not use any Portuguese word. Say "income", "expenses" and "balance"; write category names exactly as given in the data.',
    'Use exactly 3 short paragraphs separated by a blank line:',
    '1) overview of income, expenses and balance; 2) category highlights and comparison with the previous month;',
    '3) one practical, specific suggestion for next month.',
    'Use only the amounts in reais given, copied exactly as written. Do not do new math or invent numbers.',
    ongoing ? 'The month is still in progress: say "so far" and do not compare with the previous month.' : '',
    'No markdown, no lists, no emojis, no greeting, and at most 120 words.',
  ],
  es: (ongoing) => [
    'Escribes el resumen financiero mensual de una app brasileña de control de gastos.',
    'Escribe solo en español neutro y correcto, tuteando al lector ("tú"), con un tono cercano, directo y sin juicios.',
    'No uses ninguna palabra en portugués: di "ingresos", "gastos" y "saldo" (nunca "despesas" ni "receitas"); escribe los nombres de las categorías tal como vienen en los datos.',
    'Usa exactamente 3 párrafos cortos separados por una línea en blanco:',
    '1) panorama de ingresos, gastos y saldo; 2) categorías destacadas y comparación con el mes anterior;',
    '3) una sugerencia práctica y concreta para el próximo mes.',
    'Usa solo los montos en reales que se dan, copiados exactamente como están. No hagas cuentas nuevas ni inventes números.',
    ongoing ? 'El mes todavía está en curso: di "hasta ahora" y no compares con el mes anterior.' : '',
    'Sin markdown, sin listas, sin emojis, sin saludo y como máximo 120 palabras.',
  ],
};

const systemInstruction = (lang, ongoing = false) => INSTRUCTIONS[lang](ongoing).filter(Boolean).join(' ');

// Palavras que só existem em português: se aparecerem num texto em inglês ou
// espanhol, o modelo misturou os idiomas e o app usa o texto local.
const PORTUGUESE_ONLY = /(^|[^\p{L}])(despesas?|receitas?|você|não|mês|também|então)(?=$|[^\p{L}])/iu;

function mixesPortuguese(text, lang) {
  return lang !== 'pt' && PORTUGUESE_ONLY.test(text);
}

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
        systemInstruction: { parts: [{ text: systemInstruction(lang, ongoing) }] },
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

    if (mixesPortuguese(text, lang)) {
      console.warn('[resumo-ia] Texto misturou português em outro idioma; usando o texto local.');
      return null;
    }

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
  mixesPortuguese,
  systemInstruction,
};
