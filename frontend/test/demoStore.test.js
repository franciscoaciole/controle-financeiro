import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDemoData } from '../src/lib/demo/seed.js';
import { handleDemoRequest } from '../src/lib/demo/store.js';

const NOW = new Date(2026, 11, 16, 12); // 16/12/2026

test('seed: mesma data gera os mesmos dados, só fictícios e até hoje', () => {
  const a = buildDemoData(NOW);
  const b = buildDemoData(NOW);
  assert.deepEqual(a, b);
  assert.ok(a.transactions.length > 60);
  assert.ok(a.transactions.every((t) => t.date <= '2026-12-16T00:00:00.000Z'));
  assert.ok(a.transactions.every((t) => t.date >= '2026-09-01T00:00:00.000Z'));
  assert.ok(a.categories.some((c) => c.type === 'INCOME'));
});

test('GET /transactions traz a categoria junto e em ordem de data', () => {
  const { status, data } = handleDemoRequest(null, { method: 'get', url: '/transactions' }, NOW);
  assert.equal(status, 200);
  assert.ok(data[0].category.name);
  assert.ok(data[0].date >= data[data.length - 1].date);
});

test('summary bate com a soma das transações', () => {
  const db = buildDemoData(NOW);
  const { data } = handleDemoRequest(db, { method: 'get', url: '/transactions/summary' }, NOW);
  assert.equal(Math.round((data.totalIncome - data.totalExpense) * 100), Math.round(data.balance * 100));
  assert.equal(
    Math.round(data.dailyData[data.dailyData.length - 1].balance * 100),
    Math.round(data.balance * 100),
  );
});

test('criar, editar e apagar transação', () => {
  let db = buildDemoData(NOW);
  const cat = db.categories.find((c) => c.name === 'Alimentação');
  let res = handleDemoRequest(
    db,
    { method: 'post', url: '/transactions', data: JSON.stringify({ description: 'Feira', amount: 42.5, date: '2026-12-15', categoryId: cat.id }) },
    NOW,
  );
  assert.equal(res.status, 201);
  assert.equal(res.data.amount, '42.50');
  assert.equal(res.data.date, '2026-12-15T00:00:00.000Z');
  const id = res.data.id;
  db = res.db;

  res = handleDemoRequest(db, { method: 'put', url: `/transactions/${id}`, data: { amount: '50' } }, NOW);
  assert.equal(res.data.amount, '50.00');
  db = res.db;

  res = handleDemoRequest(db, { method: 'delete', url: `/transactions/${id}` }, NOW);
  assert.equal(res.status, 204);
  assert.ok(!res.db.transactions.some((t) => t.id === id));
});

test('validação igual à do servidor', () => {
  const db = buildDemoData(NOW);
  const cat = db.categories[0];
  const bad = (data) => handleDemoRequest(db, { method: 'post', url: '/transactions', data }, NOW).status;
  assert.equal(bad({ description: '', amount: 10, date: '2026-12-01', categoryId: cat.id }), 400);
  assert.equal(bad({ description: 'x', amount: 0, date: '2026-12-01', categoryId: cat.id }), 400);
  assert.equal(bad({ description: 'x', amount: 10, date: '2026-02-31', categoryId: cat.id }), 400);
  assert.equal(bad({ description: 'x', amount: 10, date: '2026-12-01', categoryId: 'nao-existe' }), 404);
});

test('importação é tudo ou nada', () => {
  const db = buildDemoData(NOW);
  const cat = db.categories[2];
  const before = db.transactions.length;
  const res = handleDemoRequest(
    db,
    {
      method: 'post',
      url: '/transactions/import',
      data: { transactions: [
        { description: 'A', amount: 1, date: '2026-12-01', categoryId: cat.id },
        { description: '', amount: 1, date: '2026-12-01', categoryId: cat.id },
      ] },
    },
    NOW,
  );
  assert.equal(res.status, 400);
  assert.equal(res.db.transactions.length, before);
});

test('categoria em uso não pode ser apagada', () => {
  const db = buildDemoData(NOW);
  const used = db.transactions[0].categoryId;
  const res = handleDemoRequest(db, { method: 'delete', url: `/categories/${used}` }, NOW);
  assert.equal(res.status, 409);
});

test('resumo do mês usa o mesmo texto local do servidor', () => {
  const db = buildDemoData(NOW);
  const res = handleDemoRequest(db, { method: 'post', url: '/insights/month', data: { month: '2026-11' } }, NOW);
  assert.equal(res.status, 200);
  assert.equal(res.data.ongoing, false);
  assert.match(res.data.summary, /novembro/);
  const empty = handleDemoRequest(db, { method: 'post', url: '/insights/month', data: { month: '2020-01' } }, NOW);
  assert.equal(empty.status, 422);
});

test('rota desconhecida devolve 404', () => {
  const res = handleDemoRequest(null, { method: 'get', url: '/auth/me' }, NOW);
  assert.equal(res.status, 404);
});

test('orçamento da demo: limites, status e categoria de receita recusada', () => {
  let db = buildDemoData(NOW);
  let res = handleDemoRequest(db, { method: 'get', url: '/budgets' }, NOW);
  assert.equal(res.status, 200);
  assert.equal(res.data.month, '2026-12');
  assert.equal(res.data.ongoing, true);
  assert.equal(res.data.items.length, 4);
  assert.ok(res.data.items.every((i) => ['ok', 'warning', 'over'].includes(i.status)));

  const lazer = db.categories.find((c) => c.name === 'Saúde');
  res = handleDemoRequest(db, { method: 'put', url: `/budgets/${lazer.id}`, data: '{"amount":300}' }, NOW);
  assert.equal(res.status, 200);
  db = res.db;
  res = handleDemoRequest(db, { method: 'get', url: '/budgets', params: { month: '2026-11' } }, NOW);
  assert.equal(res.data.items.length, 5);
  assert.equal(res.data.ongoing, false);

  const salario = db.categories.find((c) => c.type === 'INCOME');
  res = handleDemoRequest(db, { method: 'put', url: `/budgets/${salario.id}`, data: '{"amount":300}' }, NOW);
  assert.equal(res.status, 400);

  res = handleDemoRequest(db, { method: 'delete', url: `/budgets/${lazer.id}` }, NOW);
  assert.equal(res.status, 204);
  assert.equal(res.db.budgets.length, 4);
});

test('contas fixas da demo: pagar cria a transação, desfazer apaga, pagar de novo dá 409', () => {
  let db = buildDemoData(NOW);
  let res = handleDemoRequest(db, { method: 'get', url: '/bills' }, NOW);
  assert.equal(res.status, 200);
  assert.equal(res.data.items.length, 6);
  const plano = res.data.items.find((i) => i.description === 'Plano de saúde');
  assert.equal(plano.paidThisMonth, false);
  assert.equal(plano.status, 'due_soon');

  const before = db.transactions.length;
  res = handleDemoRequest(db, { method: 'post', url: `/bills/${plano.id}/pay`, data: {} }, NOW);
  assert.equal(res.status, 201);
  assert.equal(res.data.payment.month, '2026-12');
  db = res.db;
  assert.equal(db.transactions.length, before + 1);

  res = handleDemoRequest(db, { method: 'post', url: `/bills/${plano.id}/pay`, data: { month: '2026-12' } }, NOW);
  assert.equal(res.status, 409);

  res = handleDemoRequest(db, { method: 'delete', url: `/bills/${plano.id}/pay/2026-12` }, NOW);
  assert.equal(res.status, 204);
  assert.equal(res.db.transactions.length, before);

  const moradia = db.categories.find((c) => c.name === 'Moradia');
  res = handleDemoRequest(db, { method: 'delete', url: `/categories/${moradia.id}` }, NOW);
  assert.equal(res.status, 409);
  assert.match(res.data.error, /conta fixa/);
});

test('resumo semanal da demo: liga, desliga e monta a prévia sem enviar nada', () => {
  let db = buildDemoData(NOW);
  let res = handleDemoRequest(db, { method: 'get', url: '/digest/settings' }, NOW);
  assert.equal(res.data.weeklyDigest, false);
  res = handleDemoRequest(db, { method: 'put', url: '/digest/settings', data: '{"weeklyDigest":true}' }, NOW);
  assert.equal(res.data.weeklyDigest, true);
  db = res.db;
  res = handleDemoRequest(db, { method: 'put', url: '/digest/settings', data: '{"weeklyDigest":"sim"}' }, NOW);
  assert.equal(res.status, 400);

  res = handleDemoRequest(db, { method: 'get', url: '/digest/preview' }, NOW);
  assert.equal(res.status, 200);
  assert.match(res.data.subject, /^Sua semana no Finan\+/);
  assert.match(res.data.sections[0].title, /Últimos 7 dias \(09\/12 a 15\/12\)/);
  assert.ok(res.data.sections.some((s) => s.title === 'Contas desta semana'));
  assert.ok(res.data.sections.some((s) => s.title === 'Orçamento do mês'));
});

test('lista filtra por mês, intervalo e limite, como o back', () => {
  const db = handleDemoRequest(null, { method: 'get', url: '/transactions' }, NOW).db;
  const get = (params) => handleDemoRequest(db, { method: 'get', url: '/transactions', params }, NOW);

  const all = get().data;
  const month = all[0].date.slice(0, 7);
  const byMonth = get({ month }).data;
  assert.ok(byMonth.length > 0);
  assert.ok(byMonth.every((t) => t.date.slice(0, 7) === month));

  const day = all[0].date.slice(0, 10);
  assert.ok(get({ from: day, to: day }).data.every((t) => t.date.slice(0, 10) === day));

  assert.deepEqual(get({ limit: 3 }).data.map((t) => t.id), all.slice(0, 3).map((t) => t.id));
  assert.equal(get({ month: '2026-13' }).status, 400);
  assert.equal(get({ limit: 500 }).status, 400);
});

test('resumo traz entradas e saídas do dia e os meses com lançamento', () => {
  const { data } = handleDemoRequest(null, { method: 'get', url: '/transactions/summary' }, NOW);
  assert.ok(data.months.length > 0);
  assert.deepEqual([...data.months].sort().reverse(), data.months);
  const last = data.dailyData[data.dailyData.length - 1];
  assert.equal(typeof last.income, 'number');
  assert.equal(typeof last.expense, 'number');
});

test('lista do Premium na demo: entra, não duplica a data e sai; números nunca aparecem', () => {
  let res = handleDemoRequest(null, { method: 'get', url: '/premium' }, NOW);
  assert.deepEqual(res.data, { onWaitlist: false, joinedAt: null, canSeeNumbers: false });
  res = handleDemoRequest(res.db, { method: 'post', url: '/premium/waitlist' }, NOW);
  assert.equal(res.data.onWaitlist, true);
  const joinedAt = res.data.joinedAt;
  res = handleDemoRequest(res.db, { method: 'post', url: '/premium/waitlist' }, new Date(2026, 11, 17));
  assert.equal(res.data.joinedAt, joinedAt);
  res = handleDemoRequest(res.db, { method: 'delete', url: '/premium/waitlist' }, NOW);
  assert.equal(res.data.onWaitlist, false);
  assert.equal(handleDemoRequest(res.db, { method: 'get', url: '/admin/metrics' }, NOW).status, 404);
});
