const test = require('node:test');
const assert = require('node:assert/strict');

let budgets = [];
let sums = [];
let category = null;
let lastGroupBy = null;
let lastUpsert = null;
let deleteCount = 1;

const fakePrisma = {
  budget: {
    findMany: async () => budgets,
    upsert: async (args) => {
      lastUpsert = args;
      return { id: 'b1', ...args.create, amount: args.update.amount };
    },
    deleteMany: async () => ({ count: deleteCount }),
  },
  transaction: {
    groupBy: async (args) => {
      lastGroupBy = args;
      return sums;
    },
  },
  category: {
    findFirst: async ({ where }) => (category && where.userId === 'user-1' ? category : null),
  },
};

const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const { list, upsert, remove } = require('../src/controllers/budgetController');

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    send() { return this; },
  };
}

test('GET /budgets recusa mês inválido', async () => {
  const res = fakeRes();
  await list({ userId: 'user-1', query: { month: '2026-13' } }, res);
  assert.equal(res.statusCode, 400);
});

test('GET /budgets soma no banco só as despesas do mês e do usuário', async () => {
  budgets = [{ categoryId: 'c1', amount: '500.00', category: { name: 'Mercado', type: 'EXPENSE' } }];
  sums = [{ categoryId: 'c1', _sum: { amount: '450.00' } }];
  const res = fakeRes();
  await list({ userId: 'user-1', query: { month: '2026-11' } }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(lastGroupBy.where.userId, 'user-1');
  assert.equal(lastGroupBy.where.category.type, 'EXPENSE');
  assert.equal(lastGroupBy.where.date.gte.toISOString(), '2026-11-01T00:00:00.000Z');
  assert.equal(lastGroupBy.where.date.lt.toISOString(), '2026-12-01T00:00:00.000Z');
  assert.equal(res.body.ongoing, false);
  assert.equal(res.body.items[0].remaining, 50);
  assert.equal(res.body.items[0].status, 'warning');
  assert.equal(res.body.items[0].projected, null);
});

test('PUT /budgets valida o valor antes de ir ao banco', async () => {
  const res = fakeRes();
  await upsert({ userId: 'user-1', params: { categoryId: 'c1' }, body: { amount: -5 } }, res);
  assert.equal(res.statusCode, 400);
});

test('PUT /budgets recusa categoria de outra pessoa', async () => {
  category = { id: 'c1', type: 'EXPENSE' };
  const res = fakeRes();
  await upsert({ userId: 'intruso', params: { categoryId: 'c1' }, body: { amount: 100 } }, res);
  assert.equal(res.statusCode, 404);
});

test('PUT /budgets recusa categoria de receita', async () => {
  category = { id: 'c2', type: 'INCOME' };
  const res = fakeRes();
  await upsert({ userId: 'user-1', params: { categoryId: 'c2' }, body: { amount: 100 } }, res);
  assert.equal(res.statusCode, 400);
});

test('PUT /budgets cria ou atualiza pelo id da categoria', async () => {
  category = { id: 'c1', type: 'EXPENSE' };
  const res = fakeRes();
  await upsert({ userId: 'user-1', params: { categoryId: 'c1' }, body: { amount: '750.5' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(lastUpsert.where, { categoryId: 'c1' });
  assert.equal(lastUpsert.create.userId, 'user-1');
  assert.equal(lastUpsert.update.amount, 750.5);
});

test('DELETE /budgets responde 404 quando não há o que apagar', async () => {
  deleteCount = 0;
  const res = fakeRes();
  await remove({ userId: 'user-1', params: { categoryId: 'c9' } }, res);
  assert.equal(res.statusCode, 404);
  deleteCount = 1;
  const ok = fakeRes();
  await remove({ userId: 'user-1', params: { categoryId: 'c1' } }, ok);
  assert.equal(ok.statusCode, 204);
});
