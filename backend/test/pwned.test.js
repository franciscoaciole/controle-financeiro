const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { isPwnedPassword } = require('../src/lib/pwned');

const PASSWORD = 'senha-de-teste-123';
const HASH = crypto.createHash('sha1').update(PASSWORD).digest('hex').toUpperCase();

function fakeFetch(body, { ok = true, calls = [] } = {}) {
  return async (url, options) => {
    calls.push({ url, options });
    return { ok, text: async () => body };
  };
}

test('senha vazada: encontra o sufixo na resposta', async () => {
  const calls = [];
  const body = `0000000000000000000000000000000000A:3\r\n${HASH.slice(5)}:42\r\n`;
  assert.equal(await isPwnedPassword(PASSWORD, { fetchImpl: fakeFetch(body, { calls }) }), true);
});

test('só os 5 primeiros caracteres do hash saem, com padding ligado', async () => {
  const calls = [];
  await isPwnedPassword(PASSWORD, { fetchImpl: fakeFetch('', { calls }) });
  assert.equal(calls[0].url, `https://api.pwnedpasswords.com/range/${HASH.slice(0, 5)}`);
  assert.ok(!calls[0].url.includes(HASH.slice(5)));
  assert.ok(!calls[0].url.includes(PASSWORD));
  assert.equal(calls[0].options.headers['Add-Padding'], 'true');
});

test('senha fora da lista passa', async () => {
  const body = '0000000000000000000000000000000000A:3\r\n';
  assert.equal(await isPwnedPassword(PASSWORD, { fetchImpl: fakeFetch(body) }), false);
});

test('linha de padding (contagem 0) não conta como vazamento', async () => {
  const body = `${HASH.slice(5)}:0\r\n`;
  assert.equal(await isPwnedPassword(PASSWORD, { fetchImpl: fakeFetch(body) }), false);
});

test('API fora do ar ou com erro: deixa passar', async () => {
  assert.equal(await isPwnedPassword(PASSWORD, { fetchImpl: fakeFetch('', { ok: false }) }), false);
  const broken = async () => { throw new Error('rede caiu'); };
  assert.equal(await isPwnedPassword(PASSWORD, { fetchImpl: broken }), false);
});

test('API lenta: desiste no tempo limite e deixa passar', async () => {
  const slow = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason));
  });
  // O timer do AbortSignal.timeout não segura o processo; no servidor a
  // conexão aberta segura, aqui um timer de apoio faz esse papel
  const keepAlive = setTimeout(() => {}, 2000);
  const started = Date.now();
  assert.equal(await isPwnedPassword(PASSWORD, { fetchImpl: slow, timeoutMs: 50 }), false);
  clearTimeout(keepAlive);
  assert.ok(Date.now() - started < 1000);
});
