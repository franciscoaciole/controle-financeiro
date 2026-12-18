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
