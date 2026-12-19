// Achados do teste de QA de dezembro de 2026 (ver docs/qa-2026-12.md).
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, address } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

// Dados financeiros não podem ficar no cache do navegador (disco do aparelho), e
// uma resposta 304 com cabeçalhos guardados trazia de volta um token velho.
test('respostas da API saem com no-store e sem ETag', async () => {
  const { token } = await signUp();
  const response = await fetch(`${address()}/categories`, { headers: { Authorization: `Bearer ${token}` } });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('etag'), null);
});

test('pedido repetido não volta 304 (nada para o navegador reaproveitar)', async () => {
  const { token } = await signUp();
  const url = `${address()}/transactions/summary`;
  const first = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const etag = first.headers.get('etag') || 'W/"qualquer"';
  const again = await fetch(url, { headers: { Authorization: `Bearer ${token}`, 'If-None-Match': etag } });
  assert.equal(again.status, 200);
});

// O bcrypt só usa os primeiros 72 BYTES. Com acento ou emoji, 72 letras passam disso
// e o fim da senha era ignorado sem aviso.
test('cadastro recusa senha com mais de 72 bytes (acentos contam 2)', async () => {
  const password = 'çÇ'.repeat(30); // 60 letras, 120 bytes
  const reg = await call('POST', '/auth/register', {
    body: { name: 'Bytes', email: `bytes-${Date.now()}@teste.dev`, password },
  });
  assert.equal(reg.status, 400);
  assert.match(reg.body.error, /senha/i);
});

test('trocar senha recusa a nova com mais de 72 bytes', async () => {
  const { token, password } = await signUp();
  const res = await call('PUT', '/account/password', {
    token,
    body: { currentPassword: password, newPassword: 'ã'.repeat(40) },
  });
  assert.equal(res.status, 400);
});
