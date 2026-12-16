const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, prisma } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

test('cadastro cria a conta com senha em hash e as 7 categorias padrão', async () => {
  const { email, token, user } = await signUp('Ana');
  assert.equal(user.email, email);
  assert.equal(user.name, 'Ana');
  assert.ok(token);

  const saved = await prisma.user.findUnique({ where: { email } });
  assert.notEqual(saved.passwordHash, 'Senha-Forte-De-Teste-9137');
  assert.match(saved.passwordHash, /^\$2[aby]\$/);

  const categories = await call('GET', '/categories', { token });
  assert.equal(categories.status, 200);
  assert.equal(categories.body.length, 7);
});

test('e-mail repetido (com outra caixa) não cria segunda conta e não revela que existe', async () => {
  const { email } = await signUp();
  const again = await call('POST', '/auth/register', {
    body: { name: 'Outra', email: email.toUpperCase(), password: 'Outra-Senha-Forte-4821' },
  });
  assert.equal(again.status, 200);
  assert.equal(await prisma.user.count({ where: { email: { equals: email, mode: 'insensitive' } } }), 1);
});

test('login aceita e-mail em maiúsculas e recusa senha errada', async () => {
  const { email, password } = await signUp();
  const ok = await call('POST', '/auth/login', { body: { email: email.toUpperCase(), password } });
  assert.equal(ok.status, 200);

  const wrong = await call('POST', '/auth/login', { body: { email, password: 'senha-errada-123' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error, 'Email ou senha inválidos.');
});

test('rota protegida sem token ou com token falso responde 401', async () => {
  assert.equal((await call('GET', '/transactions')).status, 401);
  assert.equal((await call('GET', '/transactions', { token: 'abc.def.ghi' })).status, 401);
});

test('"sair de todos os aparelhos" derruba o token antigo na hora', async () => {
  const { token, email, password } = await signUp();
  assert.equal((await call('POST', '/account/logout-all', { token })).status, 204);
  const old = await call('GET', '/categories', { token });
  assert.equal(old.status, 401);

  const fresh = await call('POST', '/auth/login', { body: { email, password } });
  assert.equal((await call('GET', '/categories', { token: fresh.body.token })).status, 200);
});

test('excluir a conta apaga tudo dela em cascata', async () => {
  const { token, password, email } = await signUp();
  const food = (await call('GET', '/categories', { token })).body.find((c) => c.type === 'EXPENSE');
  await call('POST', '/transactions', {
    token,
    body: { description: 'Mercado', amount: 50, date: '2026-12-10', categoryId: food.id },
  });

  const deleted = await call('DELETE', '/account', { token, body: { password } });
  assert.equal(deleted.status, 204);
  assert.equal(await prisma.user.count({ where: { email } }), 0);
  assert.equal(await prisma.category.count({ where: { id: food.id } }), 0);
});
