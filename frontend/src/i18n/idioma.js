// Idioma do Finan+: português é a base; inglês e espanhol traduzem o texto.
// O próprio texto em português é a chave: t('Registrar') procura a tradução
// no dicionário do idioma escolhido e, se faltar, mostra o português.
// Funciona fora do React (lib/) e no Node (testes): sem janela, fica no português.

export const LANGS = ['pt', 'en', 'es'];

// Nome de cada idioma escrito nele mesmo, como nos outros projetos do autor
export const LANG_INFO = {
  pt: { name: 'Português', tag: 'pt-BR', locale: 'pt-BR' },
  en: { name: 'English', tag: 'en', locale: 'en-US' },
  es: { name: 'Español', tag: 'es', locale: 'es-ES' },
};

const STORAGE_KEY = 'finan-idioma';
const dictionaries = { pt: {} };
const listeners = new Set();
let current = 'pt';

export const isLang = (value) => LANGS.includes(value);

/**
 * Idioma da primeira visita: vale a última escolha guardada; sem escolha,
 * quem lê português em qualquer posição fica no português, quem lê inglês ou
 * espanhol vai para o primeiro dos dois, e o resto vai para o inglês.
 */
export function pickStartLang(saved, languages = []) {
  if (isLang(saved)) return saved;
  const read = languages.map((item) => String(item).slice(0, 2).toLowerCase());
  if (read.length === 0 || read.includes('pt')) return 'pt';
  return read.find((item) => item === 'en' || item === 'es') ?? 'en';
}

export function getLang() {
  return current;
}

// Etiqueta para Intl (moeda, datas): "pt-BR", "en-US", "es-ES"
export function locale() {
  return LANG_INFO[current].locale;
}

/** Traduz um texto em português. vars troca {nome} pelo valor: t('Oi, {nome}', { nome }) */
export function t(text, vars) {
  const found = dictionaries[current]?.[text];
  let out = typeof found === 'string' && found ? found : text;
  if (vars) out = out.replace(/\{(\w+)\}/g, (match, key) => (key in vars ? String(vars[key]) : match));
  return out;
}

/** Só marca um texto para tradução (listas montadas fora da tela); traduz com t(item.label) ao desenhar */
export const msg = (text) => text;

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

async function loadDictionary(lang) {
  if (dictionaries[lang]) return;
  const mod = lang === 'en' ? await import('./en/index.js') : await import('./es/index.js');
  dictionaries[lang] = mod.default;
}

function mark(lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = LANG_INFO[lang].tag;
}

/** Troca o idioma: carrega o dicionário (só na primeira vez), guarda a escolha e redesenha o app */
export async function setLang(lang, { save = true } = {}) {
  if (!isLang(lang)) return;
  await loadDictionary(lang);
  current = lang;
  if (save) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // aba anônima sem armazenamento: vale só nesta visita
    }
  }
  mark(lang);
  listeners.forEach((listener) => listener(lang));
}

/** Antes de desenhar o app: escolha guardada ou idioma do navegador */
export async function startLang() {
  if (typeof window === 'undefined') return;
  let saved;
  try {
    saved = localStorage.getItem(STORAGE_KEY);
  } catch {
    saved = null;
  }
  // Link do e-mail semanal traz ?lang=: vale como escolha (o e-mail estava nesse idioma)
  const fromLink = new URLSearchParams(window.location.search).get('lang');
  // Testes automáticos e buscadores ficam no português, como no portfólio
  const languages = navigator.webdriver ? [] : navigator.languages || [navigator.language];
  const start = isLang(fromLink) ? fromLink : pickStartLang(saved, languages);
  try {
    await setLang(start, { save: isLang(fromLink) });
  } catch {
    // dicionário não carregou (sem internet): segue no português
    current = 'pt';
    mark('pt');
  }
}
