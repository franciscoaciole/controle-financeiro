// Fala -> valor com algarismos: "vinte e cinco conto" -> "25 reais",
// "dois e cinquenta" -> "2,50 reais", "real e meio" -> "1,50 reais".
//
// O Gemini já devolve números em algarismos, mas a voz do navegador (Android e
// computador) escreve do jeito que ouviu. Função pura, testada com frases reais.

const UNITS = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9,
  dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16,
  dezessete: 17, dezoito: 18, dezenove: 19,
};
const TENS = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 };
const HUNDREDS = {
  cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400,
  quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700,
  setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
};
// Diminutivos que o povo fala de dinheiro
const NICKNAMES = { cinquentinha: 50, vintinho: 20, dezinho: 10, cinquentao: 50, centao: 100, cincao: 5 };

// Gírias de "reais"
const MONEY_WORDS = /\b(conto|contos|pila|pilas|paus|pau|mango|mangos|pratas|reau|reais|real)\b/g;

const strip = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');

function wordValue(word) {
  const w = strip(word);
  if (w in UNITS) return { value: UNITS[w], size: w === 'zero' || UNITS[w] < 10 ? 1 : 2 };
  if (w in TENS) return { value: TENS[w], size: 2 };
  if (w in HUNDREDS) return { value: HUNDREDS[w], size: 3 };
  if (w in NICKNAMES) return { value: NICKNAMES[w], size: 2, alone: true };
  if (w === 'mil') return { value: 1000, size: 4, mil: true };
  if (/^\d+$/.test(w)) return { value: Number(w), size: w.length, digits: true };
  return null;
}

// Junta palavras de número: "cento e vinte e cinco" -> 125, "dois mil e duzentos" -> 2200.
// Para quando a próxima parte não cabe (ex.: "dois e cinquenta": 50 > 2 vira centavos depois).
function readNumber(tokens, start) {
  let total = 0;
  let group = 0;
  let lastSize = 99;
  let i = start;
  let used = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    if (token === 'e' && used > 0) {
      const next = tokens[i + 1] && wordValue(tokens[i + 1]);
      if (!next || next.digits || next.alone || next.size >= lastSize) break;
      i += 1;
      continue;
    }
    const w = wordValue(token);
    if (!w || w.digits || (w.alone && used > 0)) break;
    if (w.mil) {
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
    if (w.alone) break;
  }
  return used ? { value: total + group, next: i } : null;
}

const fmt = (reais, cents) => (cents ? `${reais},${String(cents).padStart(2, '0')}` : String(reais));

// Converte as palavras de número da frase em algarismos e as gírias em "reais"
export function spokenToDigits(text) {
  const tokens = (text || '')
    .toLowerCase()
    .replace(/(?<!\d)[,.!?;:]|[,.!?;:](?!\d)/g, ' ') // pontuação, mas não a vírgula de "25,90"
    .replace(/r\$\s*/g, ' r$ ')
    .split(/\s+/)
    .filter(Boolean);
  const out = [];
  let i = 0;
  while (i < tokens.length) {
    const read = readNumber(tokens, i);
    const isLoneUm = read && read.next === i + 1 && /^(um|uma)$/.test(strip(tokens[i]));
    // "um"/"uma" sozinho é artigo ("uma pizza"), a não ser que venha dinheiro logo depois
    if (!read || (isLoneUm && !/^(real|reais|conto|pila|mil|e)$/.test(tokens[i + 1] || ''))) {
      out.push(tokens[i]);
      i += 1;
      continue;
    }
    out.push(String(read.value));
    i = read.next;
  }
  let phrase = out.join(' ');

  // "real e meio" / "dez e meio" / "dez reais e meio"
  phrase = phrase.replace(/\b(?:(\d+)\s+)?(?:real|reais)\s+e\s+meio\b/g, (_, n) => `${n || 1},50 reais `);
  phrase = phrase.replace(/\b(\d+)\s+e\s+meio\b/g, (_, n) => `${n},50`);
  // "25 reais e 90 (centavos)" / "25 e 90" / "2 conto e 50"
  phrase = phrase.replace(
    /\b(\d+)\s*(?:(?:reais|real|conto|contos|pila|pilas|paus|mango|mangos)\s+)?e\s+(\d{1,2})\s*(?:centavos?)?(?!\s*(?:\d|mil))\b/g,
    (_, r, c) => `${fmt(Number(r), Number(c))} reais `,
  );
  // "90 centavos" sozinho
  phrase = phrase.replace(/(^|\s)(\d{1,2})\s+centavos?\b/g, (_, s, c) => `${s}0,${c.padStart(2, '0')} reais `);
  // gírias viram "reais" (marca o número como valor em dinheiro)
  phrase = phrase.replace(MONEY_WORDS, 'reais').replace(/\breais(\s+reais)+\b/g, 'reais');
  return phrase.replace(/\s+/g, ' ').trim();
}
