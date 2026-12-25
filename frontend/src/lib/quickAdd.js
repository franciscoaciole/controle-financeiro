// Regras do registro sem digitar: teclado de botões, valores e categorias
// mais usados e a leitura da frase falada. Funções puras, testadas à parte.
import { parseQuickEntry } from './quickEntry.js';
import { spokenToDigits } from './spokenNumbers.js';
import { toPortugueseSpeech } from './speechLanguages.js';
import { normalize, suggestCategory } from './categorySuggestion.js';
import { t, getLang } from '../i18n/idioma.js';

export const MAX_INTEGER_DIGITS = 7; // até R$ 9.999.999
export const DEFAULT_AMOUNTS = [10, 20, 50, 100];

// Teclado: o valor é guardado como texto ("25,9") enquanto a pessoa toca.
// key: '0'-'9', ',' ou 'back'
export function pressKey(current, key) {
  const text = current || '';
  if (key === 'back') return text.slice(0, -1);

  const [integer, decimals] = text.split(',');
  if (key === ',') {
    if (text.includes(',')) return text;
    return (integer || '0') + ',';
  }
  if (!/^\d$/.test(key)) return text;

  if (decimals !== undefined) {
    return decimals.length >= 2 ? text : text + key;
  }
  if (integer === '0') return key; // "0" seguido de "5" vira "5"
  if (integer.length >= MAX_INTEGER_DIGITS) return text;
  return text + key;
}

// Tamanho do valor grande na tela: encolhe para caber num celular de 375 px
// (56 px fixo estourava a partir de "999.999,99"). Recebe o número já formatado.
export function amountSizeClass(text) {
  const length = String(text || '').length;
  if (length <= 9) return 'text-[56px]';
  if (length <= 10) return 'text-[48px]';
  if (length <= 12) return 'text-[40px]';
  if (length <= 13) return 'text-[36px]';
  return 'text-[30px]';
}

// "1250,5" -> 1250.5 | "" -> 0
export function amountFromText(text) {
  if (!text) return 0;
  const n = Number(text.replace(',', '.'));
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

// 25.9 -> "25,90" | 100 -> "100"
export function textFromAmount(amount) {
  const n = Math.round(Number(amount) * 100) / 100;
  if (!(n > 0)) return '';
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace('.', ',');
}

// Valores que a pessoa mais usa naquele tipo (despesa ou receita),
// completados com valores redondos quando o histórico é curto.
export function frequentAmounts(transactions = [], type = 'EXPENSE', limit = 4) {
  const counts = new Map();
  for (const t of transactions) {
    if (t.category?.type !== type) continue;
    const amount = Math.round(Number(t.amount) * 100) / 100;
    if (!(amount > 0)) continue;
    counts.set(amount, (counts.get(amount) || 0) + 1);
  }
  const used = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1] || a[0] - b[0])
    .map(([amount]) => amount)
    .slice(0, limit);

  for (const value of DEFAULT_AMOUNTS) {
    if (used.length >= limit) break;
    if (!used.includes(value)) used.push(value);
  }
  return used.sort((a, b) => a - b);
}

// Categorias do tipo pedido, as mais usadas primeiro
export function rankCategories(categories = [], transactions = [], type = 'EXPENSE') {
  const counts = new Map();
  for (const t of transactions) {
    const id = t.categoryId || t.category?.id;
    if (id) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return categories
    .filter((c) => c.type === type)
    .sort(
      (a, b) =>
        (counts.get(b.id) || 0) - (counts.get(a.id) || 0) ||
        a.name.localeCompare(b.name, 'pt-BR'),
    );
}

// Comprovante compartilhado salva sozinho: usa a categoria que o texto indica;
// sem pista, a que a pessoa mais usa nesse tipo (dá pra trocar no "Editar" do aviso).
export function autoCategoryId(suggestedId, categories = [], transactions = [], type = 'EXPENSE') {
  if (suggestedId && categories.some((c) => c.id === suggestedId && c.type === type)) return suggestedId;
  return rankCategories(categories, transactions, type)[0]?.id || '';
}

// Lançamento igual já salvo (mesmo valor, dia e descrição): evita salvar duas vezes
// o mesmo comprovante compartilhado de novo.
export function findSameEntry(entry, transactions = []) {
  if (!entry) return null;
  const desc = String(entry.description || '').trim().toLowerCase();
  return (
    transactions.find(
      (t) =>
        Math.abs(Number(t.amount) - Number(entry.amount)) < 0.005 &&
        String(t.date || '').slice(0, 10) === entry.date &&
        String(t.description || '').trim().toLowerCase() === desc
    ) || null
  );
}

// O reconhecimento de voz escreve do jeito que ouviu: "vinte e cinco conto",
// "25 reais e 90 centavos", "R$ 25,90". Tudo vira algarismo + "reais".
// Em inglês ou espanhol, a frase passa antes para o formato português (speechLanguages)
export function normalizeSpeech(text, lang = getLang()) {
  const said = lang === 'pt' ? (text || '').toLowerCase() : toPortugueseSpeech(text, lang);
  return spokenToDigits(said)
    .replace(/(\d+)\s*(?:reais|real)\s*e\s*(\d{1,2})\s*centavos?/g, (_, r, c) => `${r},${c.padStart(2, '0')} reais`)
    .replace(/\s+/g, ' ')
    .trim();
}

// "Uma pizza" -> "Pizza": o artigo não ajuda a reconhecer o gasto depois
function dropArticle(description) {
  const rest = (description || '').replace(/^(um|uma|uns|umas|o|a|os|as|an|the|un|una|unos|unas|el|la|los|las)\s+/i, '');
  return rest ? rest.charAt(0).toUpperCase() + rest.slice(1) : description;
}

const LONE_VERB = /^(gastei|paguei|comprei|recebi|ganhei|gasto)$/i;
const INCOME_WORDS = /\b(recebi|ganhei|entrou|caiu)\b/i;

// Grafia que a pessoa já usa: "ifude" -> "iFood" se ela já registrou "iFood".
// Feito aqui no celular, com o histórico dela: nada disso vai para o servidor.
function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 99;
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

export function matchKnownDescription(description, transactions = []) {
  const said = normalize(description || '').trim();
  if (said.length < 3) return description;
  let best = null;
  let bestScore = 99;
  for (const t of transactions) {
    const known = (t.description || '').trim();
    const key = normalize(known);
    if (!key) continue;
    if (key === said) return known;
    if (said.length >= 5) {
      const d = distance(said, key);
      if (d <= 2 && d < bestScore) {
        best = known;
        bestScore = d;
      }
    }
  }
  return best || description;
}

// Frase falada -> rascunho do registro. A descrição vira opcional: se a frase
// só tiver o valor ("gastei 30"), a categoria é escolhida depois nos botões.
// Sem valor ("almoço no ifood"), devolve o que entendeu em `partial` para o app
// pedir só o valor, sem fazer a pessoa falar tudo de novo.
export function entryFromSpeech(text, categories = [], now = new Date(), transactions = [], lang = getLang()) {
  const normalized = normalizeSpeech(text, lang);
  if (!normalized) return { ok: false, message: t('Não ouvi nada. Tente de novo.') };

  let result = parseQuickEntry(normalized, categories, now);
  if (!result.ok && result.reason === 'description') {
    // só o valor: completa com uma palavra para aproveitar o resto da leitura
    result = parseQuickEntry(`${normalized} gasto`, categories, now);
    if (result.ok) result.entry = { ...result.entry, description: '', categoryId: '' };
  }
  if (!result.ok && result.reason === 'amount') {
    // entendeu o resto: lê de novo com um valor de mentira só para pegar data e descrição
    const rest = parseQuickEntry(`${normalized} 1 reais`, categories, now);
    if (rest.ok && rest.entry.description && !LONE_VERB.test(rest.entry.description)) {
      const description = matchKnownDescription(dropArticle(rest.entry.description), transactions);
      const categoryId = rest.entry.categoryId || suggestCategory(description, categories) || '';
      const category = categories.find((c) => c.id === categoryId);
      const type = category?.type || (INCOME_WORDS.test(normalized) ? 'INCOME' : 'EXPENSE');
      return {
        ok: false,
        missing: 'amount',
        partial: { description, date: rest.entry.date, categoryId, type },
        message: t('Entendi “{descricao}”. Falta só o valor: toque nos números.', { descricao: description }),
      };
    }
  }
  if (!result.ok) {
    return { ok: false, message: t('Não entendi o valor. Fale o número de novo ou toque nos números.') };
  }

  // "gastei 30": a palavra que sobrou é só o verbo, não uma descrição
  if (LONE_VERB.test(result.entry.description)) {
    result.entry = { ...result.entry, description: '', categoryId: '' };
  }
  result.entry = { ...result.entry, description: dropArticle(result.entry.description) };
  if (result.entry.description) {
    const description = matchKnownDescription(result.entry.description, transactions);
    if (description !== result.entry.description) {
      result.entry = {
        ...result.entry,
        description,
        categoryId: result.entry.categoryId || suggestCategory(description, categories) || '',
      };
    }
  }

  const category = categories.find((c) => c.id === result.entry.categoryId);
  const type = category?.type || (INCOME_WORDS.test(normalized) ? 'INCOME' : 'EXPENSE');
  return { ok: true, entry: { ...result.entry, type } };
}
