const { test } = require('node:test');
const assert = require('node:assert/strict');
const { transcribeAudio, geminiMime } = require('../src/lib/transcribe');

const env = { GEMINI_API_KEY: 'chave-de-teste' };
const audio = Buffer.from('audio-falso');

function fakeFetch(status, body, seen = {}) {
  return async (url, init) => {
    seen.url = url;
    seen.body = JSON.parse(init.body);
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
}

const reply = (text) => ({ candidates: [{ content: { parts: [{ text }] } }] });

test('tipos dos celulares viram nomes que o Gemini aceita', () => {
  assert.equal(geminiMime('audio/mp4'), 'audio/m4a');
  assert.equal(geminiMime('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(geminiMime('video/mp4'), null);
  assert.equal(geminiMime(undefined), null);
});

test('manda o áudio em base64 e devolve só o texto, limpo', async () => {
  const seen = {};
  const text = await transcribeAudio(audio, 'audio/mp4', { env, fetchImpl: fakeFetch(200, reply('"gastei 25 no almoço."\n'), seen) });
  assert.equal(text, 'gastei 25 no almoço');
  const inline = seen.body.contents[0].parts[1].inlineData;
  assert.equal(inline.mimeType, 'audio/m4a');
  assert.equal(inline.data, audio.toString('base64'));
});

test('cota grátis acabou vira código "quota"', async () => {
  await assert.rejects(
    transcribeAudio(audio, 'audio/webm', { env, fetchImpl: fakeFetch(429, {}) }),
    (e) => e.code === 'quota',
  );
});

test('sem chave, formato estranho ou áudio vazio: código claro, sem chamar o Gemini', async () => {
  let called = false;
  const spy = async () => {
    called = true;
  };
  await assert.rejects(transcribeAudio(audio, 'audio/webm', { env: {}, fetchImpl: spy }), (e) => e.code === 'unavailable');
  await assert.rejects(transcribeAudio(audio, 'text/plain', { env, fetchImpl: spy }), (e) => e.code === 'format');
  await assert.rejects(transcribeAudio(Buffer.alloc(0), 'audio/webm', { env, fetchImpl: spy }), (e) => e.code === 'empty');
  assert.equal(called, false);
});

test('erro de rede ou do Gemini vira "unavailable"', async () => {
  const boom = async () => {
    throw Object.assign(new Error('x'), { name: 'TypeError' });
  };
  await assert.rejects(transcribeAudio(audio, 'audio/webm', { env, fetchImpl: boom }), (e) => e.code === 'unavailable');
  await assert.rejects(transcribeAudio(audio, 'audio/webm', { env, fetchImpl: fakeFetch(500, {}) }), (e) => e.code === 'unavailable');
});

test('sem fala: devolve vazio', async () => {
  const text = await transcribeAudio(audio, 'audio/webm', { env, fetchImpl: fakeFetch(200, reply('')) });
  assert.equal(text, '');
});

const { buildPhrase, buildInstruction } = require('../src/lib/transcribe');

test('pede JSON com os pedaços e manda os nomes das categorias de contexto', async () => {
  const seen = {};
  const json = JSON.stringify({ fala: 'vinte e cinco conto no ifude', valor: 25, tipo: 'gasto', descricao: 'iFood', quando: '', dia: null });
  const text = await transcribeAudio(audio, 'audio/mp4', {
    env,
    categories: [{ name: 'Alimentação' }, { name: 'Pets' }],
    fetchImpl: fakeFetch(200, reply(json), seen),
  });
  assert.equal(text, 'iFood 25 reais');
  assert.equal(seen.body.generationConfig.responseMimeType, 'application/json');
  assert.ok(seen.body.generationConfig.responseSchema.properties.valor);
  assert.match(seen.body.contents[0].parts[0].text, /Alimentação, Pets/);
});

test('a instrução não leva descrições nem valores da pessoa', () => {
  const text = buildInstruction([{ name: 'Mercado' }]);
  assert.match(text, /vinte e cinco/);
  assert.doesNotMatch(text, /undefined/);
});

// O que o Gemini devolve para falas reais -> frase que o app entende
const FALAS = [
  [{ valor: 25, tipo: 'gasto', descricao: 'almoço' }, 'almoço 25 reais'],
  [{ valor: 2.5, tipo: 'gasto', descricao: 'pão' }, 'pão 2,50 reais'],
  [{ valor: 1.5, tipo: 'gasto', descricao: 'bala' }, 'bala 1,50 reais'],
  [{ valor: 1200, tipo: 'gasto', descricao: 'aluguel', quando: 'ontem' }, 'aluguel 1200 reais ontem'],
  [{ valor: 300, tipo: 'receita', descricao: 'freela' }, 'recebi freela 300 reais'],
  [{ valor: 89.9, tipo: 'gasto', descricao: 'Netflix', dia: 10 }, 'Netflix 89,90 reais dia 10'],
  [{ valor: 0.99, tipo: 'gasto', descricao: 'chiclete' }, 'chiclete 0,99 reais'],
  [{ valor: null, tipo: 'gasto', descricao: 'Uber' }, 'Uber'],
  [{ valor: 40, tipo: 'gasto', descricao: '' }, '40 reais'],
  [{ valor: null, tipo: 'gasto', descricao: '' }, ''],
  [{ valor: -5, tipo: 'gasto', descricao: 'teste' }, 'teste'],
];

for (const [parsed, expected] of FALAS) {
  test(`Gemini ${JSON.stringify(parsed)} -> "${expected}"`, () => {
    assert.equal(buildPhrase({ fala: '', ...parsed }), expected);
  });
}
