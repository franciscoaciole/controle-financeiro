const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

test('chave do atalho: criada na primeira leitura, sempre a mesma, e só vale para a própria conta', async () => {
  const ana = await signUp('Ana');
  const bia = await signUp('Bia');

  const first = await call('GET', '/account/shortcut-key', { token: ana.token });
  assert.equal(first.status, 200);
  assert.match(first.body.key, /^[A-Za-z0-9_-]{24}$/);
  const again = await call('GET', '/account/shortcut-key', { token: ana.token });
  assert.equal(again.body.key, first.body.key);

  const ok = await call('POST', '/account/shortcut-key/check', { token: ana.token, body: { key: first.body.key } });
  assert.deepEqual(ok.body, { valid: true });

  // A chave da Ana não vale na conta da Bia (que ainda nem tem chave)
  const other = await call('POST', '/account/shortcut-key/check', { token: bia.token, body: { key: first.body.key } });
  assert.deepEqual(other.body, { valid: false });

  for (const bad of ['', 'x'.repeat(65), 123, null]) {
    const res = await call('POST', '/account/shortcut-key/check', { token: ana.token, body: { key: bad } });
    assert.deepEqual(res.body, { valid: false });
  }
});

test('trocar a chave invalida a antiga', async () => {
  const { token } = await signUp();
  const old = (await call('GET', '/account/shortcut-key', { token })).body.key;
  const rotated = await call('POST', '/account/shortcut-key', { token });
  assert.equal(rotated.status, 200);
  assert.notEqual(rotated.body.key, old);

  const oldCheck = await call('POST', '/account/shortcut-key/check', { token, body: { key: old } });
  assert.deepEqual(oldCheck.body, { valid: false });
  const newCheck = await call('POST', '/account/shortcut-key/check', { token, body: { key: rotated.body.key } });
  assert.deepEqual(newCheck.body, { valid: true });
});

test('rotas da chave exigem login', async () => {
  assert.equal((await call('GET', '/account/shortcut-key')).status, 401);
  assert.equal((await call('POST', '/account/shortcut-key/check', { body: { key: 'a' } })).status, 401);
});
