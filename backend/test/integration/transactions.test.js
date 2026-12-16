const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, categoryByName } = require('./helpers');

let token;
let food;
let salary;

test.before(async () => {
  await start();
  await resetDatabase();
  ({ token } = await signUp());
  food = await categoryByName(token, 'Alimentação');
  salary = await categoryByName(token, 'Salário');
});
test.after(stop);

function add(body) {
  return call('POST', '/transactions', { token, body });
}

test('criar, editar e apagar lançamento', async () => {
  const created = await add({ description: 'Almoço', amount: '25.90', date: '2026-11-03', categoryId: food.id });
  assert.equal(created.status, 201);
  // Decimal do banco chega como texto com 2 casas
  assert.equal(created.body.amount, '25.9');

  const edited = await call('PUT', `/transactions/${created.body.id}`, {
    token,
    body: { amount: 30, description: 'Almoço de domingo' },
  });
  assert.equal(edited.status, 200);
  assert.equal(Number(edited.body.amount), 30);
  assert.equal(edited.body.description, 'Almoço de domingo');

  assert.equal((await call('DELETE', `/transactions/${created.body.id}`, { token })).status, 204);
  assert.equal((await call('DELETE', `/transactions/${created.body.id}`, { token })).status, 404);
});

test('valor com 3 casas é arredondado e centavos não se perdem na soma', async () => {
  const other = await signUp();
  const cat = await categoryByName(other.token, 'Lazer');
  for (const amount of [0.1, 0.2, 0.005]) {
    await call('POST', '/transactions', {
      token: other.token,
      body: { description: 'Centavos', amount, date: '2026-10-01', categoryId: cat.id },
    });
  }
  const summary = await call('GET', '/transactions/summary', { token: other.token });
  // 0,10 + 0,20 + 0,01 (0,005 arredonda para cima) = 0,31, sem 0,30000000000000004
  assert.equal(summary.body.totalExpense, 0.31);
});

test('listagem por mês, por intervalo e com limite, mais recente primeiro', async () => {
  await add({ description: 'Mercado dez', amount: 100, date: '2026-12-02', categoryId: food.id });
  await add({ description: 'Padaria dez', amount: 10, date: '2026-12-15', categoryId: food.id });
  await add({ description: 'Salário dez', amount: 3000, date: '2026-12-05', categoryId: salary.id });
  await add({ description: 'Mercado nov', amount: 80, date: '2026-11-20', categoryId: food.id });

  const dec = await call('GET', '/transactions?month=2026-12', { token });
  assert.equal(dec.status, 200);
  assert.deepEqual(dec.body.map((t) => t.description), ['Padaria dez', 'Salário dez', 'Mercado dez']);
  assert.equal(dec.body[0].category.name, 'Alimentação');

  const range = await call('GET', '/transactions?from=2026-11-20&to=2026-12-02', { token });
  assert.deepEqual(range.body.map((t) => t.description), ['Mercado dez', 'Mercado nov']);

  const latest = await call('GET', '/transactions?limit=1', { token });
  assert.equal(latest.body.length, 1);
  assert.equal(latest.body[0].description, 'Padaria dez');

  assert.equal((await call('GET', '/transactions?month=2026-13', { token })).status, 400);
  assert.equal((await call('GET', '/transactions?limit=500', { token })).status, 400);
});

test('resumo soma receitas e despesas por dia no banco', async () => {
  const fresh = await signUp();
  const f = await categoryByName(fresh.token, 'Alimentação');
  const s = await categoryByName(fresh.token, 'Salário');
  const post = (body) => call('POST', '/transactions', { token: fresh.token, body });
  await post({ description: 'Salário', amount: 2000, date: '2026-11-05', categoryId: s.id });
  await post({ description: 'Feira', amount: 150.5, date: '2026-11-05', categoryId: f.id });
  await post({ description: 'Feira', amount: 49.5, date: '2026-12-01', categoryId: f.id });

  const { status, body } = await call('GET', '/transactions/summary', { token: fresh.token });
  assert.equal(status, 200);
  assert.equal(body.totalIncome, 2000);
  assert.equal(body.totalExpense, 200);
  assert.equal(body.balance, 1800);
  assert.deepEqual(body.months, ['2026-12', '2026-11']);
  assert.deepEqual(body.dailyData, [
    { date: '2026-11-05', balance: 1849.5, income: 2000, expense: 150.5 },
    { date: '2026-12-01', balance: 1800, income: 0, expense: 49.5 },
  ]);
});

test('importação é tudo ou nada', async () => {
  const fresh = await signUp();
  const f = await categoryByName(fresh.token, 'Alimentação');
  const bad = await call('POST', '/transactions/import', {
    token: fresh.token,
    body: {
      transactions: [
        { description: 'Ok', amount: 10, date: '2026-12-01', categoryId: f.id },
        { description: 'Data ruim', amount: 10, date: '2026-02-31', categoryId: f.id },
      ],
    },
  });
  assert.equal(bad.status, 400);
  assert.equal((await call('GET', '/transactions', { token: fresh.token })).body.length, 0);

  const good = await call('POST', '/transactions/import', {
    token: fresh.token,
    body: {
      transactions: [
        { description: 'A', amount: 10, date: '2026-12-01', categoryId: f.id },
        { description: 'B', amount: 20, date: '2026-12-02', categoryId: f.id },
      ],
    },
  });
  assert.equal(good.status, 201);
  assert.equal(good.body.imported, 2);
});

test('não dá para lançar em categoria de outra pessoa nem mexer no lançamento dela', async () => {
  const other = await signUp();
  const theirs = await categoryByName(other.token, 'Lazer');
  const attempt = await add({ description: 'Intruso', amount: 5, date: '2026-12-01', categoryId: theirs.id });
  assert.equal(attempt.status, 404);

  const mine = await add({ description: 'Meu', amount: 5, date: '2026-12-01', categoryId: food.id });
  const edit = await call('PUT', `/transactions/${mine.body.id}`, { token: other.token, body: { amount: 1 } });
  assert.equal(edit.status, 404);
  assert.equal((await call('DELETE', `/transactions/${mine.body.id}`, { token: other.token })).status, 404);
});
