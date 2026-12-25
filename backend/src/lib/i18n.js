// Idioma dos textos que o servidor escreve (resumo do mês e resumo semanal).
// Português é a base; inglês e espanhol traduzem. O texto em português é a
// chave, igual ao front (frontend/src/i18n/idioma.js).

const LANGS = ['pt', 'en', 'es'];
const DICTIONARIES = { en: require('../i18n/en'), es: require('../i18n/es') };

const normalizeLang = (value) => (LANGS.includes(value) ? value : 'pt');

// Etiqueta do Intl para datas e nomes de mês
const LOCALES = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };

/** t('Oi, {nome}.', { nome }) no idioma pedido; sem tradução, fica o português */
function makeT(lang) {
  const dict = DICTIONARIES[normalizeLang(lang)] || {};
  return (text, vars) => {
    let out = dict[text] || text;
    if (vars) out = out.replace(/\{(\w+)\}/g, (m, key) => (key in vars ? String(vars[key]) : m));
    return out;
  };
}

// Sempre real; em inglês "R$1,234.56", em português e espanhol "R$ 1.234,56"
// (es-ES escreveria "1234,56 BRL", então o espanhol usa a escrita do Brasil, como no app)
function moneyFor(lang) {
  const tag = normalizeLang(lang) === 'en' ? 'en-US' : 'pt-BR';
  return (n) => n.toLocaleString(tag, { style: 'currency', currency: 'BRL' });
}

// Categorias que toda conta nova recebe (lib/defaultCategories.js), salvas em
// português: no texto, saem no idioma da pessoa. As criadas por ela ficam como estão.
const DEFAULT_CATEGORY_NAMES = new Set(require('./defaultCategories').map((c) => c.name));

function categoryLabel(name, lang) {
  return DEFAULT_CATEGORY_NAMES.has(name) ? makeT(lang)(name) : name;
}

function localeOf(lang) {
  return LOCALES[normalizeLang(lang)];
}

module.exports = { LANGS, normalizeLang, makeT, moneyFor, localeOf, categoryLabel };
