// Nomes das categorias padrão (as que toda conta nova recebe, salvas em português)
// aparecem no idioma do app. A conta continua guardando o nome em português:
// só a tela traduz. Categorias criadas pela pessoa ficam como ela escreveu.
import { t, msg } from '../i18n/idioma.js';

export const DEFAULT_CATEGORY_NAMES = [
  msg('Salário'),
  msg('Alimentação'),
  msg('Transporte'),
  msg('Moradia'),
  msg('Saúde'),
  msg('Assinaturas'),
  msg('Lazer'),
];

const DEFAULTS = new Set(DEFAULT_CATEGORY_NAMES);
const KINDS = new Set(['INCOME', 'EXPENSE']);

/** Nome para mostrar: a categoria padrão no idioma do app; as outras, como estão */
export function categoryLabel(name) {
  return typeof name === 'string' && DEFAULTS.has(name) ? t(name) : name;
}

/** Nome para salvar: "Food" (padrão traduzida) volta a ser "Alimentação" */
export function storedCategoryName(name) {
  if (typeof name !== 'string') return name;
  const typed = name.trim().toLocaleLowerCase();
  const found = DEFAULT_CATEGORY_NAMES.find((pt) => t(pt).toLocaleLowerCase() === typed);
  return found || name;
}

// Um objeto é categoria quando vem na chave "category", numa lista de
// categorias, ou quando traz o tipo de categoria (INCOME/EXPENSE)
const isCategoryKey = (key) => typeof key === 'string' && /categor/i.test(key);

/** Traduz, numa resposta do servidor, os nomes das categorias padrão */
export function translateCategoryNames(value, key) {
  if (Array.isArray(value)) {
    for (const item of value) translateCategoryNames(item, key);
    return value;
  }
  if (!value || typeof value !== 'object') return value;
  if (typeof value.name === 'string' && (isCategoryKey(key) || KINDS.has(value.type))) {
    value.name = categoryLabel(value.name);
  }
  if (typeof value.categoryName === 'string') value.categoryName = categoryLabel(value.categoryName);
  for (const [childKey, child] of Object.entries(value)) {
    if (child && typeof child === 'object') translateCategoryNames(child, childKey);
  }
  return value;
}
