const test = require('node:test');
const assert = require('node:assert/strict');

let category = null;
let counts = { transaction: 0, budget: 0, bill: 0 };
let lastUpdate = null;
let deleteError = null;

const fakePrisma = {
  category: {
    findFirst: async ({ where }) => (category && where.userId === 'user-1' ? category : null),
    update: async (args) => {
      lastUpdate = args;
      return { ...category, ...args.data };
    },
    delete: async () => {
      if (deleteError) throw deleteError;
      return category;
    },
  },
  transaction: { count: async () => counts.transaction },
  budget: { count: async () => counts.budget },
  bill: { count: async () => counts.bill },
};

const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const { update, remove } = require('../src/controllers/categoryController');

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

async function call(body) {
  const res = fakeRes();
  await update({ userId: 'user-1', params: { id: 'c1' }, body }, res);
  return res;
}

test.beforeEach(() => {
  category = { id: 'c1', name: 'Mercado', type: 'EXPENSE', userId: 'user-1' };
  counts = { transaction: 0, budget: 0, bill: 0 };
  lastUpdate = null;
  deleteError = null;
});

test('troca o tipo de uma categoria sem uso', async () => {
  const res = await call({ type: 'INCOME' });
  assert.equal(res.statusCode, 200);
  assert.equal(lastUpdate.data.type, 'INCOME');
});

for (const kind of ['transaction', 'budget', 'bill']) {
  test(`não troca o tipo quando a categoria tem ${kind}`, async () => {
    counts[kind] = 1;
    const res = await call({ type: 'INCOME' });
    assert.equal(res.statusCode, 409);
    assert.equal(lastUpdate, null);
  });
}

test('renomear categoria em uso continua liberado', async () => {
  counts.transaction = 5;
  const res = await call({ name: 'Supermercado', type: 'EXPENSE' });
  assert.equal(res.statusCode, 200);
  assert.equal(lastUpdate.data.name, 'Supermercado');
});

test('categoria que não é do usuário responde 404', async () => {
  category = null;
  const res = await call({ type: 'INCOME' });
  assert.equal(res.statusCode, 404);
});

test('apagar categoria livre responde 204', async () => {
  const res = { ...fakeRes(), send() { return this; } };
  await remove({ userId: 'user-1', params: { id: 'c1' } }, res);
  assert.equal(res.statusCode, 204);
});

test('lançamento que entra na categoria durante a exclusão vira 409, não erro 500', async () => {
  deleteError = Object.assign(new Error('Foreign key constraint violated'), { code: 'P2003' });
  const res = { ...fakeRes(), send() { return this; } };
  await remove({ userId: 'user-1', params: { id: 'c1' } }, res);
  assert.equal(res.statusCode, 409);
});
