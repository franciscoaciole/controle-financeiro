const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, signUp, address } = require('./helpers');

// O Gemini é trocado por uma resposta fixa: o teste não sai para a internet
const previousFetch = globalThis.fetch;
let geminiStatus = 200;
let lastGeminiBody = null;
globalThis.fetch = async (url, options) => {
  if (String(url).startsWith('https://generativelanguage.googleapis.com/')) {
    lastGeminiBody = JSON.parse(options.body);
    if (geminiStatus !== 200) return new Response('{}', { status: geminiStatus });
    return Response.json({ candidates: [{ content: { parts: [{ text: 'gastei 25 no almoço' }] } }] });
  }
  return previousFetch(url, options);
};

test.before(async () => {
  process.env.GEMINI_API_KEY = 'chave-de-teste';
  await start();
  await resetDatabase();
});
test.after(async () => {
  delete process.env.GEMINI_API_KEY;
  await stop();
});

async function send(token, bytes, type = 'audio/mp4') {
  const response = await previousFetch(`${address()}/voice/transcribe`, {
    method: 'POST',
    headers: { 'Content-Type': type, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: bytes,
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

test('fala gravada vira texto, e o áudio chega inteiro no Gemini', async () => {
  const { token } = await signUp('Voz');
  const audio = Buffer.from('audio-do-iphone');
  const res = await send(token, audio);
  assert.equal(res.status, 200);
  assert.deepEqual(res.body, { text: 'gastei 25 no almoço' });
  assert.equal(lastGeminiBody.contents[0].parts[1].inlineData.data, audio.toString('base64'));
});

test('sem login não transcreve', async () => {
  assert.equal((await send(null, Buffer.from('x'))).status, 401);
});

test('formato que não é áudio é recusado', async () => {
  const { token } = await signUp('Formato');
  const res = await send(token, Buffer.from('x'), 'application/octet-stream');
  assert.equal(res.status, 415);
});

test('cota grátis do Gemini acabou: aviso claro', async () => {
  const { token } = await signUp('Cota');
  geminiStatus = 429;
  try {
    const res = await send(token, Buffer.from('x'));
    assert.equal(res.status, 503);
    assert.equal(res.body.code, 'quota');
  } finally {
    geminiStatus = 200;
  }
});

test('áudio grande demais é barrado antes do Gemini', async () => {
  const { token } = await signUp('Grande');
  const res = await send(token, Buffer.alloc(700 * 1024));
  assert.equal(res.status, 413);
});
