const test = require('node:test');
const assert = require('node:assert/strict');

let bill = null;
let category = { type: 'EXPENSE' };
let created = [];
let paymentError = null;
let deletedTx = null;
let foundPayment = null;

const fakePrisma = {
  bill: {
    findFirst: async ({ where }) => (bill && where.userId === 'user-1' ? bill : null),
    findMany: async () => (bill ? [bill] : []),
    count: async () => 0,
    create: async ({ data }) => ({ id: 'b-new', ...data }),
  },
  billPayment: {
    findMany: async () => [],
    findFirst: async () => foundPayment,
  },
  category: { findFirst: async ({ where }) => (where.userId === 'user-1' ? category : null) },
  transaction: {
    count: async () => 0,
    delete: async ({ where }) => {
      deletedTx = where.id;
    },
  },
  $transaction: async (callback) =>
    callback({
      transaction: {
        create: async ({ data }) => {
          created.push(['transaction', data]);
          return { id: 'tx-1', ...data };
        },
      },
      billPayment: {
        create: async ({ data }) => {
          if (paymentError) throw paymentError;
          created.push(['payment', data]);
          return { id: 'p-1', ...data };
        },
      },
    }),
};

const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const { create, pay, unpay } = require('../src/controllers/billController');

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    send() { return this; },
  };
}

const validBill = { description: 'Aluguel', amount: 1200, dueDay: 5, categoryId: 'moradia' };

test('criar conta fixa valida o dia de vencimento', async () => {
  const res = fakeRes();
  await create({ userId: 'user-1', body: { ...validBill, dueDay: 32 } }, res);
  assert.equal(res.statusCode, 400);
});

test('criar conta fixa exige categoria de despesa', async () => {
  category = { type: 'INCOME' };
  const res = fakeRes();
  await create({ userId: 'user-1', body: validBill }, res);
  assert.equal(res.statusCode, 400);
  category = { type: 'EXPENSE' };
});

test('criar conta fixa válida', async () => {
  const res = fakeRes();
  await create({ userId: 'user-1', body: { ...validBill, dueDay: '10' } }, res);
  assert.equal(res.statusCode, 201);
  assert.equal(res.body.dueDay, 10);
  assert.equal(res.body.userId, 'user-1');
});

test('pagar cria a transação e o pagamento juntos, no mês do próximo vencimento', async () => {
  bill = {
    id: 'b1',
    description: 'Internet',
    amount: '99.90',
    dueDay: 12,
    active: true,
    createdAt: new Date('2026-01-01T12:00:00Z'),
    categoryId: 'moradia',
    category: { id: 'moradia', name: 'Moradia' },
  };
  created = [];
  const res = fakeRes();
  await pay({ userId: 'user-1', params: { id: 'b1' }, body: { date: '2026-12-11', amount: 105 } }, res);

  assert.equal(res.statusCode, 201);
  assert.deepEqual(created.map(([kind]) => kind), ['transaction', 'payment']);
  assert.equal(created[0][1].amount, 105);
  assert.equal(created[0][1].categoryId, 'moradia');
  assert.equal(created[1][1].transactionId, 'tx-1');
  assert.match(created[1][1].month, /^\d{4}-\d{2}$/);
});

test('pagar duas vezes o mesmo mês responde 409', async () => {
  paymentError = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
  const res = fakeRes();
  await pay({ userId: 'user-1', params: { id: 'b1' }, body: { month: '2026-12' } }, res);
  assert.equal(res.statusCode, 409);
  paymentError = null;
});

test('pagar conta de outra pessoa responde 404', async () => {
  const res = fakeRes();
  await pay({ userId: 'intruso', params: { id: 'b1' }, body: {} }, res);
  assert.equal(res.statusCode, 404);
});

test('pagar recusa mês e valor inválidos antes de ir ao banco', async () => {
  const a = fakeRes();
  await pay({ userId: 'user-1', params: { id: 'b1' }, body: { month: '2026-13' } }, a);
  assert.equal(a.statusCode, 400);
  const b = fakeRes();
  await pay({ userId: 'user-1', params: { id: 'b1' }, body: { amount: 0 } }, b);
  assert.equal(b.statusCode, 400);
});

test('desfazer pagamento apaga a transação criada', async () => {
  foundPayment = { transactionId: 'tx-9' };
  const res = fakeRes();
  await unpay({ userId: 'user-1', params: { id: 'b1', month: '2026-12' } }, res);
  assert.equal(res.statusCode, 204);
  assert.equal(deletedTx, 'tx-9');

  foundPayment = null;
  const missing = fakeRes();
  await unpay({ userId: 'user-1', params: { id: 'b1', month: '2026-12' } }, missing);
  assert.equal(missing.statusCode, 404);
});
