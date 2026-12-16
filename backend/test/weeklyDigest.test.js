const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'segredo-de-teste-com-mais-de-32-caracteres!!';

let users = [];
let logs = [];
let logError = null;
const updated = [];

const fakePrisma = {
  user: {
    findMany: async () => users,
    findUnique: async ({ where }) => users.find((u) => u.id === where.id) || null,
    update: async ({ where, data }) => ({ email: 'a@b.com', weeklyDigest: data.weeklyDigest, id: where.id }),
    updateMany: async ({ where, data }) => {
      updated.push([where.id, data]);
      return { count: 1 };
    },
  },
  digestLog: {
    create: async ({ data }) => {
      if (logError) throw logError;
      const log = { id: `log-${logs.length + 1}`, status: 'pending', ...data };
      logs.push(log);
      return log;
    },
    update: async ({ where, data }) => Object.assign(logs.find((l) => l.id === where.id), data),
    delete: async ({ where }) => {
      logs = logs.filter((l) => l.id !== where.id);
    },
  },
  category: { findMany: async () => [{ id: 'c1', name: 'Mercado', type: 'EXPENSE' }] },
  transaction: {
    groupBy: async () => [{ categoryId: 'c1', _sum: { amount: '120.00' }, _count: { _all: 3 } }],
    aggregate: async () => ({ _sum: { amount: '100.00' } }),
  },
  budget: { findMany: async () => [] },
  bill: { findMany: async () => [] },
  billPayment: { findMany: async () => [] },
};

const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const {
  weekKeyOf,
  runWeeklyDigest,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
} = require('../src/services/weeklyDigest');
const { runJob, unsubscribe, updateSettings } = require('../src/controllers/digestController');
const authMiddleware = require('../src/middlewares/authMiddleware');

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  };
}

const MONDAY_8H_BRT = new Date('2026-12-14T11:00:00Z');
const quiet = (fn) => async () => {
  const original = console.error;
  console.error = () => {};
  try {
    await fn();
  } finally {
    console.error = original;
  }
};

test('chave da semana é a segunda-feira', () => {
  assert.equal(weekKeyOf(new Date('2026-12-14T00:00:00Z')), '2026-12-14'); // segunda
  assert.equal(weekKeyOf(new Date('2026-12-20T00:00:00Z')), '2026-12-14'); // domingo
  assert.equal(weekKeyOf(new Date('2027-01-01T00:00:00Z')), '2026-12-28'); // virada de ano
});

test('job manda um e-mail por pessoa e marca como enviado', async () => {
  users = [{ id: 'u1', name: 'Ana', email: 'ana@x.com' }];
  logs = [];
  logError = null;
  const sent = [];
  const result = await runWeeklyDigest({ now: MONDAY_8H_BRT, send: async (mail) => sent.push(mail) });
  assert.equal(result.week, '2026-12-14');
  assert.equal(result.sent, 1);
  assert.equal(sent[0].to, 'ana@x.com');
  assert.match(sent[0].subject.replace(/ /g, ' '), /R\$ 120,00 em gastos/);
  assert.match(sent[0].text, /20,00 a mais que na semana anterior/);
  assert.equal(logs[0].status, 'sent');
});

test('job pula quem já tem registro na semana (P2002): não manda duas vezes', async () => {
  users = [{ id: 'u1', name: 'Ana', email: 'ana@x.com' }];
  logError = Object.assign(new Error('unique'), { code: 'P2002' });
  let calls = 0;
  const result = await runWeeklyDigest({ now: MONDAY_8H_BRT, send: async () => { calls += 1; } });
  logError = null;
  assert.equal(result.skipped, 1);
  assert.equal(calls, 0);
});

test('falha no envio libera o registro para tentar de novo', quiet(async () => {
  users = [{ id: 'u1', name: 'Ana', email: 'ana@x.com' }];
  logs = [];
  const result = await runWeeklyDigest({
    now: MONDAY_8H_BRT,
    send: async () => { throw new Error('provedor fora'); },
  });
  assert.equal(result.failed, 1);
  assert.equal(logs.length, 0);
}));

test('token de descadastro funciona só para descadastro, nunca como login', () => {
  const token = createUnsubscribeToken('u1');
  assert.equal(verifyUnsubscribeToken(token), 'u1');
  assert.equal(verifyUnsubscribeToken('lixo'), null);

  // O token de sessão não serve para descadastrar...
  const session = jwt.sign({ userId: 'u1' }, process.env.JWT_SECRET, { algorithm: 'HS256' });
  assert.equal(verifyUnsubscribeToken(session), null);

  // ...e o de descadastro não passa no middleware de login
  const res = fakeRes();
  let next = false;
  authMiddleware({ headers: { authorization: `Bearer ${token}` } }, res, () => { next = true; });
  assert.equal(next, false);
  assert.equal(res.statusCode, 401);
});

test('POST /digest/unsubscribe desliga o resumo; token inválido dá 400', async () => {
  let res = fakeRes();
  await unsubscribe({ body: { token: createUnsubscribeToken('u9') } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(updated.at(-1), ['u9', { weeklyDigest: false }]);

  res = fakeRes();
  await unsubscribe({ body: { token: 'x' } }, res);
  assert.equal(res.statusCode, 400);
});

test('PUT /digest/settings só aceita verdadeiro ou falso', async () => {
  let res = fakeRes();
  await updateSettings({ userId: 'u1', body: { weeklyDigest: 'sim' } }, res);
  assert.equal(res.statusCode, 400);
  res = fakeRes();
  await updateSettings({ userId: 'u1', body: { weeklyDigest: true } }, res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.weeklyDigest, true);
});

test('job exige CRON_SECRET: sem ela 503, segredo errado 401', async () => {
  delete process.env.CRON_SECRET;
  let res = fakeRes();
  await runJob({ headers: { authorization: 'Bearer x' } }, res);
  assert.equal(res.statusCode, 503);

  process.env.CRON_SECRET = 'segredo-do-cron';
  res = fakeRes();
  await runJob({ headers: { authorization: 'Bearer outro' } }, res);
  assert.equal(res.statusCode, 401);
  res = fakeRes();
  await runJob({ headers: {} }, res);
  assert.equal(res.statusCode, 401);
});
