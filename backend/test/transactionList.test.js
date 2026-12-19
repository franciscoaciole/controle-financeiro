const test = require('node:test');
const assert = require('node:assert/strict');

// Prisma falso: guarda o que o controller pediu
const calls = {};
const prismaPath = require.resolve('../src/lib/prisma');
const fakePrisma = {
  transaction: {
    findMany: async (args) => {
      calls.findMany = args;
      return [];
    },
    groupBy: async (args) => {
      calls.groupBy = args;
      return calls.groups || [];
    },
  },
  category: { findMany: async () => calls.categories || [] },
  $queryRaw: async (strings, ...values) => {
    calls.queryRaw = { sql: strings.join('?'), values };
    return calls.dayRows || [];
  },
};
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };
const { list, summary, parseListQuery, buildSummary } = require('../src/controllers/transactionController');

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('parseListQuery sem filtros devolve tudo', () => {
  assert.deepEqual(parseListQuery({}), { where: {}, take: undefined });
});

test('parseListQuery com mês filtra do dia 1 ao dia 1 do mês seguinte', () => {
  const r = parseListQuery({ month: '2026-12' });
  assert.equal(r.where.date.gte.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(r.where.date.lt.toISOString(), '2027-01-01T00:00:00.000Z');
});

test('parseListQuery com intervalo inclui o último dia', () => {
  const r = parseListQuery({ from: '2026-11-03', to: '2026-11-10' });
  assert.equal(r.where.date.gte.toISOString(), '2026-11-03T00:00:00.000Z');
  assert.equal(r.where.date.lt.toISOString(), '2026-11-11T00:00:00.000Z');
});

test('parseListQuery recusa entradas ruins', () => {
  assert.ok(parseListQuery({ month: '2026-13' }).error);
  assert.ok(parseListQuery({ month: ['2026-12'] }).error);
  assert.ok(parseListQuery({ from: '2026-02-30' }).error);
  assert.ok(parseListQuery({ from: '2026-11-10', to: '2026-11-01' }).error);
  assert.ok(parseListQuery({ month: '2026-11', from: '2026-11-01' }).error);
  assert.ok(parseListQuery({ limit: '0' }).error);
  assert.ok(parseListQuery({ limit: '201' }).error);
  assert.ok(parseListQuery({ limit: '2.5' }).error);
  assert.equal(parseListQuery({ limit: '200' }).take, 200);
});

test('list filtra sempre pelo usuário e aplica o limite', async () => {
  const res = fakeRes();
  await list({ userId: 'u1', query: { month: '2026-12', limit: '3' } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(calls.findMany.where.userId, 'u1');
  assert.ok(calls.findMany.where.date.gte);
  assert.equal(calls.findMany.take, 3);
});

test('list responde 400 com filtro inválido, sem tocar no banco', async () => {
  calls.findMany = null;
  const res = fakeRes();
  await list({ userId: 'u1', query: { month: 'dezembro' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(calls.findMany, null);
});

test('buildSummary soma por tipo, acumula o saldo por dia e lista os meses', () => {
  const categories = [
    { id: 'sal', type: 'INCOME' },
    { id: 'mer', type: 'EXPENSE' },
  ];
  const groups = [
    { date: new Date('2026-11-30T00:00:00Z'), categoryId: 'mer', _sum: { amount: '40.10' } },
    { date: new Date('2026-11-05T00:00:00Z'), categoryId: 'sal', _sum: { amount: '1000' } },
    { date: new Date('2026-12-01T00:00:00Z'), categoryId: 'mer', _sum: { amount: '9.9' } },
    { date: new Date('2026-12-01T00:00:00Z'), categoryId: 'sal', _sum: { amount: '50' } },
  ];
  const s = buildSummary(groups, categories);
  assert.equal(s.totalIncome, 1050);
  assert.equal(s.totalExpense, 50);
  assert.equal(s.balance, 1000);
  assert.deepEqual(s.dailyData, [
    { date: '2026-11-05', balance: 1000, income: 1000, expense: 0 },
    { date: '2026-11-30', balance: 959.9, income: 0, expense: 40.1 },
    { date: '2026-12-01', balance: 1000, income: 50, expense: 9.9 },
  ]);
  assert.deepEqual(s.months, ['2026-12', '2026-11']);
});

test('buildSummary sem lançamentos devolve zeros', () => {
  assert.deepEqual(buildSummary([], []), {
    totalIncome: 0,
    totalExpense: 0,
    balance: 0,
    dailyData: [],
    months: [],
  });
});

test('summary soma por dia no banco, só os lançamentos do usuário (valor como parâmetro)', async () => {
  calls.dayRows = [
    { day: '2026-11-05', income: '3000.00', expense: '140.30' },
    { day: '2026-12-01', income: '0', expense: '9.70' },
  ];
  const res = fakeRes();
  await summary({ userId: 'u9' }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(calls.queryRaw.values, ['u9']);
  assert.match(calls.queryRaw.sql, /GROUP BY 1/);
  assert.equal(res.body.totalIncome, 3000);
  assert.equal(res.body.totalExpense, 150);
  assert.deepEqual(res.body.dailyData[0], { date: '2026-11-05', balance: 2859.7, income: 3000, expense: 140.3 });
});
