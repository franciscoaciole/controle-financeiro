// Troca de idioma: todo texto marcado com t('...') ou msg('...') no app
// tem tradução em inglês e em espanhol, com as mesmas variáveis {assim}.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { t, pickStartLang } from '../src/i18n/idioma.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'i18n' ? [] : files(path);
    return /\.(jsx?|mjs)$/.test(name) ? [path] : [];
  });
}

// t('texto'), t("texto"), msg('texto'); não pega obj.t( nem template com ${}
const CALL = /(?<![\w.$])(?:t|msg)\(\s*(['"])((?:\\.|(?!\1)[^\\\n])*)\1/g;

function marked() {
  const found = new Map();
  for (const path of files(root)) {
    const source = readFileSync(path, 'utf8');
    for (const match of source.matchAll(CALL)) {
      const text = new Function(`return ${match[1]}${match[2]}${match[1]}`)();
      if (!found.has(text)) found.set(text, path.slice(root.length + 1));
    }
  }
  return found;
}

async function dictionary(lang) {
  const dir = join(root, 'i18n', lang);
  const merged = {};
  for (const name of readdirSync(dir)) {
    if (name === 'index.js' || !name.endsWith('.js')) continue;
    const part = (await import(pathToFileURL(join(dir, name)))).default;
    for (const [key, value] of Object.entries(part)) {
      assert.equal(typeof value, 'string', `${lang}/${name}: "${key}" sem texto`);
      merged[key] = value;
    }
  }
  return merged;
}

const vars = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

for (const lang of ['en', 'es']) {
  test(`todo texto do app tem tradução em ${lang}`, async () => {
    const dict = await dictionary(lang);
    const missing = [];
    for (const [text, where] of marked()) {
      if (!dict[text]) missing.push(`${where}: ${text}`);
      else assert.deepEqual(vars(dict[text]), vars(text), `${lang}: variáveis diferentes em "${text}"`);
    }
    assert.deepEqual(missing, [], `faltam ${missing.length} traduções em ${lang}`);
  });
}

test('sem dicionário carregado, t devolve o português e troca as variáveis', () => {
  assert.equal(t('Registrar'), 'Registrar');
  assert.equal(t('Oi, {nome}', { nome: 'Ana' }), 'Oi, Ana');
  assert.equal(t('Faltam {n}', {}), 'Faltam {n}');
});

test('primeira visita segue o idioma do navegador', () => {
  assert.equal(pickStartLang('es', ['pt-BR']), 'es');
  assert.equal(pickStartLang(null, ['en-US', 'pt-BR']), 'pt');
  assert.equal(pickStartLang(null, ['de-DE', 'es-AR']), 'es');
  assert.equal(pickStartLang(null, ['fr-FR']), 'en');
  assert.equal(pickStartLang(null, []), 'pt');
  assert.equal(pickStartLang('xx', ['en']), 'en');
});
