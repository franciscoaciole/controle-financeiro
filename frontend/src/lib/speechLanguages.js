// Voz em inglês e espanhol: a frase falada vira a frase em português que o app
// já entende ("spent twenty five at the market yesterday" -> "gastei 25 reais at
// the market ontem"). A descrição fica como a pessoa disse; só os números, as
// datas, os verbos e o dinheiro são trocados. Função pura, testada com frases reais.

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

// ---------- Números falados ----------

const EN = {
  units: {
    zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19,
  },
  tens: { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 },
  hundreds: {},
  hundredWord: 'hundred',
  thousandWord: 'thousand',
  and: 'and',
  // "a hundred" / "a thousand"
  article: /^(a|one)$/,
};

const ES = {
  units: {
    cero: 0, uno: 1, una: 1, un: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
    diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17,
    dieciocho: 18, diecinueve: 19, veinte: 20, veintiuno: 21, veintiuna: 21, veintiun: 21, veintidos: 22,
    veintitres: 23, veinticuatro: 24, veinticinco: 25, veintiseis: 26, veintisiete: 27, veintiocho: 28,
    veintinueve: 29,
  },
  tens: { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 },
  hundreds: {
    cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
    cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600,
    seiscientas: 600, setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800,
    novecientos: 900, novecientas: 900,
  },
  hundredWord: null,
  thousandWord: 'mil',
  and: 'y',
  article: /^(un|una)$/,
};

function wordValue(cfg, word) {
  const w = strip(word);
  if (w in cfg.units) return { value: cfg.units[w], size: cfg.units[w] < 10 ? 1 : 2 };
  if (w in cfg.tens) return { value: cfg.tens[w], size: 2 };
  if (w in cfg.hundreds) return { value: cfg.hundreds[w], size: 3 };
  if (cfg.hundredWord && w === cfg.hundredWord) return { hundred: true };
  if (w === cfg.thousandWord) return { thousand: true };
  return null;
}

// "one hundred twenty five" -> 125; "treinta y cinco" -> 35; "dos mil quinientos" -> 2500
function readNumber(cfg, tokens, start) {
  let total = 0;
  let group = 0;
  let lastSize = 99;
  let used = 0;
  let i = start;
  while (i < tokens.length) {
    const token = strip(tokens[i]);
    if (token === cfg.and && used > 0) {
      const next = tokens[i + 1] && wordValue(cfg, tokens[i + 1]);
      if (!next || next.hundred || next.thousand || (next.size && next.size >= lastSize)) break;
      i += 1;
      continue;
    }
    // "a hundred" / "un mil": o artigo vale 1 só se o multiplicador vem logo depois
    if (used === 0 && cfg.article.test(token)) {
      const next = tokens[i + 1] && wordValue(cfg, tokens[i + 1]);
      if (next && (next.hundred || next.thousand)) {
        group = 1;
        lastSize = 1;
        used += 1;
        i += 1;
        continue;
      }
    }
    const w = wordValue(cfg, tokens[i]);
    if (!w) break;
    if (w.hundred) {
      if (used === 0) break;
      group = (group || 1) * 100;
      lastSize = 3;
    } else if (w.thousand) {
      total += (group || 1) * 1000;
      group = 0;
      lastSize = 4;
    } else {
      if (used > 0 && w.size >= lastSize) break;
      group += w.value;
      lastSize = w.size;
    }
    used += 1;
    i += 1;
  }
  return used ? { value: total + group, next: i } : null;
}

function wordsToDigits(cfg, text) {
  const tokens = text.split(/\s+/).filter(Boolean);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const read = readNumber(cfg, tokens, i);
    // "un"/"una"/"a" sozinho é artigo ("una pizza"), não o número 1
    const loneArticle = read && read.next === i + 1 && cfg.article.test(strip(tokens[i]));
    if (!read || loneArticle) {
      out.push(tokens[i]);
      i += 1;
      continue;
    }
    out.push(String(read.value));
    i = read.next;
  }
  return out.join(' ');
}

const fmt = (whole, cents) => (cents ? `${whole},${String(cents).padStart(2, '0')}` : String(whole));

// ---------- Inglês ----------

const EN_MONEY = '(?:dollars?|bucks?|reais|reals?|reales)';

function english(text) {
  // "1,250.50" -> "1250,50": em inglês a vírgula separa milhar
  let s = text.replace(/\b(\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?\b/g, (_, w, c) => w.replace(/,/g, '') + (c ? `.${c}` : ''));
  s = wordsToDigits(EN, s);
  // "25 dollars and 90 cents" / "25 and 90 cents"
  s = s.replace(new RegExp(`\\b(\\d+)\\s*(?:${EN_MONEY}\\s+)?and\\s+(\\d{1,2})\\s*cents?\\b`, 'g'), (_, w, c) => `${fmt(w, Number(c))} reais `);
  // "10 and a half" / "10 dollars and a half"
  s = s.replace(new RegExp(`\\b(\\d+)\\s*(?:${EN_MONEY}\\s+)?and\\s+a\\s+half\\b`, 'g'), (_, w) => `${w},50 reais `);
  // "90 cents" sozinho
  s = s.replace(/(^|\s)(\d{1,2})\s+cents?\b/g, (_, sp, c) => `${sp}0,${c.padStart(2, '0')} reais `);
  s = s.replace(new RegExp(`\\b${EN_MONEY}\\b`, 'g'), 'reais');
  // Datas
  s = s
    .replace(/\b(?:the\s+)?day\s+before\s+yesterday\b/g, ' anteontem ')
    .replace(/\byesterday\b/g, ' ontem ')
    .replace(/\btoday\b/g, ' hoje ')
    .replace(/\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)\b/g, ' dia $1 ')
    .replace(/\b(?:on\s+)?day\s+(\d{1,2})\b/g, ' dia $1 ');
  // Verbos do começo
  s = s
    .replace(/^\s*(?:i\s+)?(?:got\s+paid|received|earned|made|got)\b/, 'recebi ')
    .replace(/^\s*(?:i\s+)?(?:spent|paid|bought)\b/, 'gastei ');
  return s;
}

// ---------- Espanhol ----------

const ES_MONEY = '(?:reales|real|reais|pesos?|d[oó]lares|pavos|lucas)';

function spanish(text) {
  let s = wordsToDigits(ES, text);
  // "25 reales con 90 (centavos)" / "25 con 90" / "25 y 90 centavos"
  s = s.replace(
    new RegExp(`\\b(\\d+)\\s*(?:${ES_MONEY}\\s+)?(?:con|y)\\s+(\\d{1,2})\\s*(?:centavos?|c[eé]ntimos?)?(?!\\s*\\d)\\b`, 'g'),
    (_, w, c) => `${fmt(w, Number(c))} reais `,
  );
  // "10 y medio"
  s = s.replace(new RegExp(`\\b(\\d+)\\s*(?:${ES_MONEY}\\s+)?y\\s+medio\\b`, 'g'), (_, w) => `${w},50 reais `);
  // "90 centavos" sozinho
  s = s.replace(/(^|\s)(\d{1,2})\s+(?:centavos?|c[eé]ntimos?)\b/g, (_, sp, c) => `${sp}0,${c.padStart(2, '0')} reais `);
  s = s.replace(new RegExp(`\\b${ES_MONEY}\\b`, 'g'), 'reais');
  // Datas ("antier" é como se fala no México)
  s = s
    .replace(/\b(?:anteayer|antier|antes\s+de\s+ayer)\b/g, ' anteontem ')
    .replace(/\bayer\b/g, ' ontem ')
    .replace(/\bhoy\b/g, ' hoje ')
    .replace(/\b(?:el\s+)?d[ií]a\s+(\d{1,2})\b/g, ' dia $1 ');
  // Verbos do começo
  s = s
    .replace(/^\s*(?:me\s+pagaron|recib[ií]|gan[eé]|cobr[eé]|entraron|me\s+cayeron)(?=\s|$)/, 'recebi ')
    .replace(/^\s*(?:gast[eé]|pagu[eé]|compr[eé])(?=\s|$)/, 'gastei ');
  return s;
}

/** Frase falada em inglês ou espanhol -> frase no formato português do app */
export function toPortugueseSpeech(text, lang) {
  const lower = String(text || '')
    .toLowerCase()
    .replace(/(?<!\d)[,.!?;:¡¿]|[,.!?;:](?!\d)/g, ' ') // pontuação, mas não a de "25.90"
    .replace(/(?<=[a-z])-(?=[a-z])/g, ' ') // "twenty-five"
    .replace(/(?:us|r)?\$\s*/g, ' r$ ');
  let out = lang === 'en' ? english(lower) : lang === 'es' ? spanish(lower) : lower;
  // "25.90" falado em inglês ou espanhol: o app lê a vírgula como decimal
  out = out.replace(/\b(\d+)\.(\d{2})\b/g, '$1,$2');
  return out.replace(/\s+/g, ' ').trim();
}
