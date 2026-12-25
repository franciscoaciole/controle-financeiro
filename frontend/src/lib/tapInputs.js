// Regras dos campos sem digitar: sugestões em botões, limpeza do que foi falado
// e valores prontos. Funções puras, testadas à parte (test/tapInputs.test.js).
import { normalize } from './categorySuggestion.js';
import { getLang } from '../i18n/idioma.js';

// Frase falada vira texto de campo: sem espaço sobrando, sem ponto final,
// primeira letra maiúscula e no máximo maxLength letras.
// "  netflix da família. " -> "Netflix da família"; "iFood" continua "iFood"
export function spokenText(text, maxLength = 100) {
  const clean = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?…]+$/, '')
    .trim();
  if (!clean) return '';
  // Marca escrita com maiúscula no meio ("iFood", "eBay") fica como está
  const keep = /^\p{Ll}\p{Lu}/u.test(clean);
  const out = keep ? clean : clean.charAt(0).toLocaleUpperCase('pt-BR') + clean.slice(1);
  return out.slice(0, maxLength).trim();
}

function sameText(a, b) {
  return normalize(String(a || '').trim()) === normalize(String(b || '').trim());
}

// Descrições que a pessoa já usou, as mais repetidas primeiro (e as mais recentes no empate).
// Com categoryId, só as daquela categoria. O nome da própria categoria não entra:
// ela já vira a descrição quando o campo fica vazio.
export function descriptionSuggestions(transactions = [], { categoryId, exclude = [], limit = 6 } = {}) {
  const found = new Map();
  transactions.forEach((t, index) => {
    const id = t.categoryId || t.category?.id;
    if (categoryId && id !== categoryId) return;
    const text = spokenText(t.description);
    if (!text) return;
    const key = normalize(text);
    const entry = found.get(key) || { text, count: 0, first: index };
    entry.count += 1;
    found.set(key, entry);
  });
  return [...found.values()]
    .filter((e) => !exclude.some((x) => sameText(x, e.text)))
    .sort((a, b) => b.count - a.count || a.first - b.first)
    .slice(0, limit)
    .map((e) => e.text);
}

// Nomes de categoria prontos, por tipo. As que a pessoa já tem não aparecem.
export const CATEGORY_PRESETS = {
  EXPENSE: [
    'Mercado',
    'Educação',
    'Pets',
    'Assinaturas',
    'Saúde',
    'Lazer',
    'Viagem',
    'Vestuário',
    'Beleza',
    'Presentes',
    'Filhos',
    'Contas',
    'Cartão de crédito',
    'Doações',
  ],
  INCOME: ['Salário', 'Freelance', 'Vendas', 'Investimentos', 'Reembolso', 'Presente', 'Aluguel recebido', 'Pix'],
};

export function categoryPresets(type = 'EXPENSE', categories = [], limit = 9) {
  const taken = categories.map((c) => c.name);
  return (CATEGORY_PRESETS[type] || [])
    .filter((name) => !taken.some((t) => sameText(t, name)))
    .slice(0, limit);
}

// Contas fixas mais comuns no Brasil. As que a pessoa já cadastrou não aparecem.
export const BILL_PRESETS = [
  'Aluguel',
  'Condomínio',
  'Luz',
  'Água',
  'Internet',
  'Celular',
  'Academia',
  'Streaming',
  'Plano de saúde',
  'Escola',
  'Cartão de crédito',
  'Financiamento',
];

export function billPresets(bills = [], limit = 9) {
  const taken = bills.map((b) => b.description);
  return BILL_PRESETS.filter((name) => !taken.some((t) => sameText(t, name))).slice(0, limit);
}

// Limites prontos para a categoria: valores redondos e, se já tem limite, o atual
// e o que ela gastou no mês arredondado para cima (de 50 em 50).
export const ROUND_LIMITS = [100, 200, 300, 500, 800, 1000, 1500, 2000];

export function limitSuggestions(budget = null, limit = 8) {
  const values = new Set();
  const spent = Number(budget?.spent);
  if (spent > 0) values.add(Math.ceil(spent / 50) * 50);
  for (const v of ROUND_LIMITS) values.add(v);
  const current = Number(budget?.limit);
  return [...values]
    .filter((v) => v > 0 && v !== current)
    .sort((a, b) => a - b)
    .slice(0, limit);
}

// Dias do mês para a grade de vencimento (1 a 31)
export const MONTH_DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

// Toque curto no celular confirma que o botão pegou (onde o aparelho deixa)
export function tap() {
  globalThis.navigator?.vibrate?.(8);
}

// "1234,5" -> "1.234,5": separa os milhares enquanto a pessoa toca.
// Em inglês só a escrita muda ("1,234.5"); por dentro continua a vírgula.
export function displayAmount(text, lang = getLang()) {
  if (!text) return '0';
  const [thousands, decimal] = lang === 'en' ? [',', '.'] : ['.', ','];
  const [integer, decimals] = text.split(',');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, thousands);
  return decimals === undefined ? grouped : `${grouped}${decimal}${decimals}`;
}

// Tecla decimal do teclado de valor: vírgula, ou ponto em inglês
export const decimalKeyLabel = (lang = getLang()) => (lang === 'en' ? '.' : ',');
