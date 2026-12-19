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

// QA dez/2026 (carga): o resumo passou a somar por dia no próprio banco.
// O resultado tem que ser o mesmo de antes: receitas e despesas por dia, saldo acumulado.
test('resumo soma por dia, separa receita e despesa e não mistura contas', async () => {
  const { token } = await signUp();
  const other = await signUp();
  const cats = (await call('GET', '/categories', { token })).body;
  const food = cats.find((c) => c.name === 'Alimentação');
  const fun = cats.find((c) => c.name === 'Lazer');
  const salary = cats.find((c) => c.type === 'INCOME');
  const otherFood = (await call('GET', '/categories', { token: other.token })).body.find((c) => c.name === 'Alimentação');
  const add = (t, body) => call('POST', '/transactions', { token: t, body });
  await add(token, { description: 'Salário', amount: '3000', date: '2026-11-05', categoryId: salary.id });
  await add(token, { description: 'Mercado', amount: '100.10', date: '2026-11-05', categoryId: food.id });
  await add(token, { description: 'Cinema', amount: '40.20', date: '2026-11-05', categoryId: fun.id });
  await add(token, { description: 'Pão', amount: '9.70', date: '2026-12-01T15:30:00Z', categoryId: food.id });
  await add(other.token, { description: 'Outro', amount: '999', date: '2026-11-05', categoryId: otherFood.id });

  const { status, body } = await call('GET', '/transactions/summary', { token });
  assert.equal(status, 200);
  assert.equal(body.totalIncome, 3000);
  assert.equal(body.totalExpense, 150);
  assert.equal(body.balance, 2850);
  assert.deepEqual(body.dailyData, [
    { date: '2026-11-05', balance: 2859.7, income: 3000, expense: 140.3 },
    { date: '2026-12-01', balance: 2850, income: 0, expense: 9.7 },
  ]);
  assert.deepEqual(body.months, ['2026-12', '2026-11']);
});

test('listas grandes saem compactadas; login e conta não', async () => {
  const { token } = await signUp();
  const cats = (await call('GET', '/categories', { token })).body;
  const food = cats.find((c) => c.name === 'Alimentação');
  const transactions = Array.from({ length: 50 }, (_, i) => ({
    description: `Mercado ${i}`, amount: '12.30', date: '2026-12-01', categoryId: food.id,
  }));
  await call('POST', '/transactions/import', { token, body: { transactions } });
  const list = await fetch(`${address()}/transactions`, {
    headers: { Authorization: `Bearer ${token}`, 'Accept-Encoding': 'gzip' },
  });
  assert.equal(list.headers.get('content-encoding'), 'gzip');
  const rows = await list.json();
  assert.equal(rows.length, 50);
  assert.equal(rows[0].userId, undefined);
  assert.deepEqual(Object.keys(rows[0].category).sort(), ['id', 'name', 'type']);

  const shortcut = await fetch(`${address()}/account/shortcut-key`, {
    headers: { Authorization: `Bearer ${token}`, 'Accept-Encoding': 'gzip' },
  });
  assert.equal(shortcut.headers.get('content-encoding'), null);
});

// Terceira passada: o vigia precisa de uma rota que confira o banco de verdade.
test('/health responde ok com o banco no ar, sem dados de ninguém', async () => {
  const response = await fetch(`${address()}/health`);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, version: 'local' });
  assert.equal(response.headers.get('cache-control'), 'no-store');
});
