// Regras do registro sem digitar: teclado de botões, valores e categorias
// mais usados e a leitura da frase falada. Funções puras, testadas à parte.
import { parseQuickEntry } from './quickEntry.js';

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

// O reconhecimento de voz às vezes escreve "25 reais e 90 centavos" ou "R$ 25,90"
export function normalizeSpeech(text) {
  return (text || '')
    .toLowerCase()
    .replace(/(\d+)\s*(?:reais|real)\s*e\s*(\d{1,2})\s*centavos?/g, (_, r, c) => `${r},${c.padStart(2, '0')} reais`)
    .replace(/\s+/g, ' ')
    .trim();
}

const LONE_VERB = /^(gastei|paguei|comprei|recebi|ganhei|gasto)$/i;
const INCOME_WORDS = /\b(recebi|ganhei|entrou|caiu)\b/i;

// Frase falada -> rascunho do registro. A descrição vira opcional: se a frase
// só tiver o valor ("gastei 30"), a categoria é escolhida depois nos botões.
export function entryFromSpeech(text, categories = [], now = new Date()) {
  const normalized = normalizeSpeech(text);
  if (!normalized) return { ok: false, message: 'Não ouvi nada. Tente de novo.' };

  let result = parseQuickEntry(normalized, categories, now);
  if (!result.ok && result.reason === 'description') {
    // só o valor: completa com uma palavra para aproveitar o resto da leitura
    result = parseQuickEntry(`${normalized} gasto`, categories, now);
    if (result.ok) result.entry = { ...result.entry, description: '' };
  }
  if (!result.ok) {
    return { ok: false, message: 'Não entendi o valor. Tente de novo ou use os botões.' };
  }

  // "gastei 30": a palavra que sobrou é só o verbo, não uma descrição
  if (LONE_VERB.test(result.entry.description)) {
    result.entry = { ...result.entry, description: '' };
  }

  const category = categories.find((c) => c.id === result.entry.categoryId);
  const type = category?.type || (INCOME_WORDS.test(normalized) ? 'INCOME' : 'EXPENSE');
  return { ok: true, entry: { ...result.entry, type } };
}
