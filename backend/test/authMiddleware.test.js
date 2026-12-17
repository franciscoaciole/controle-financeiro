const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');

// Banco falso: só o que o middleware consulta (tokenVersion do usuário)
let users = {};
const fakePrisma = {
  user: {
    findUnique: async ({ where }) => (users[where.id] ? { tokenVersion: users[where.id].tokenVersion } : null),
  },
};
const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const authMiddleware = require('../src/middlewares/authMiddleware');

const secret = 'test-secret-that-is-long-enough-for-hmac';

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value;
    },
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

async function run(payload, options = { algorithm: 'HS256' }) {
  process.env.JWT_SECRET = secret;
  const req = { headers: { authorization: `Bearer ${jwt.sign(payload, secret, options)}` } };
  const res = fakeRes();
  let nextCalled = false;
  await authMiddleware(req, res, () => {
    nextCalled = true;
  });
  return { req, res, nextCalled };
}

test('authMiddleware accepts a valid HS256 token with the current session version', async () => {
  users = { 'user-1': { tokenVersion: 2 } };
  const { req, nextCalled } = await run({ userId: 'user-1', tv: 2 });
  assert.equal(nextCalled, true);
  assert.equal(req.userId, 'user-1');
});

test('authMiddleware accepts an older token without version while the account is on version 0', async () => {
  users = { 'user-1': { tokenVersion: 0 } };
  const { nextCalled } = await run({ userId: 'user-1' });
  assert.equal(nextCalled, true);
});

test('authMiddleware rejects a token from before a password change or logout-all', async () => {
  users = { 'user-1': { tokenVersion: 1 } };
  const { res, nextCalled } = await run({ userId: 'user-1', tv: 0 });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('authMiddleware rejects a token of a deleted account', async () => {
  users = {};
  const { res, nextCalled } = await run({ userId: 'user-1', tv: 0 });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
});

test('authMiddleware rejects a token signed with a different algorithm', async () => {
  users = { 'user-1': { tokenVersion: 0 } };
  const { res, nextCalled } = await run({ userId: 'user-1' }, { algorithm: 'HS384' });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.deepEqual(res.body, { error: 'Token inválido ou expirado.' });
});

// Sessão longa: token renovado no cabeçalho enquanto a pessoa usa o app
const { shouldRenew, RENEW_HEADER, MAX_SESSION_DAYS } = require('../src/lib/session');
const DAY = 24 * 60 * 60;
const nowSec = () => Math.floor(Date.now() / 1000);

test('authMiddleware does not renew a token issued less than a day ago', async () => {
  users = { 'user-1': { tokenVersion: 0 } };
  const { res, nextCalled } = await run({ userId: 'user-1', tv: 0, st: nowSec() });
  assert.equal(nextCalled, true);
  assert.equal(res.headers[RENEW_HEADER], undefined);
});

test('authMiddleware renews a token older than a day, keeping the session start and version', async () => {
  users = { 'user-1': { tokenVersion: 3 } };
  const start = nowSec() - 10 * DAY;
  const iat = nowSec() - 2 * DAY;
  const { res, nextCalled } = await run({ userId: 'user-1', tv: 3, st: start, iat });
  assert.equal(nextCalled, true);
  const fresh = jwt.verify(res.headers[RENEW_HEADER], secret, { algorithms: ['HS256'] });
  assert.equal(fresh.userId, 'user-1');
  assert.equal(fresh.tv, 3);
  assert.equal(fresh.st, start);
  assert.ok(fresh.exp - fresh.iat >= 30 * DAY);
});

test('authMiddleware renews an old token without st using iat as the start', async () => {
  users = { 'user-1': { tokenVersion: 0 } };
  const iat = nowSec() - 3 * DAY;
  const { res } = await run({ userId: 'user-1', iat });
  const fresh = jwt.decode(res.headers[RENEW_HEADER]);
  assert.equal(fresh.st, iat);
});

test('authMiddleware stops renewing after the session cap', async () => {
  users = { 'user-1': { tokenVersion: 0 } };
  const start = nowSec() - (MAX_SESSION_DAYS + 1) * DAY;
  const iat = nowSec() - 5 * DAY;
  const { res, nextCalled } = await run({ userId: 'user-1', tv: 0, st: start, iat });
  assert.equal(nextCalled, true);
  assert.equal(res.headers[RENEW_HEADER], undefined);
});

test('authMiddleware never renews a token from before a password change', async () => {
  users = { 'user-1': { tokenVersion: 1 } };
  const { res } = await run({ userId: 'user-1', tv: 0, iat: nowSec() - 2 * DAY });
  assert.equal(res.statusCode, 401);
  assert.equal(res.headers[RENEW_HEADER], undefined);
});

test('shouldRenew rejects a session start in the future', () => {
  assert.equal(shouldRenew({ iat: nowSec() - 2 * DAY, st: nowSec() + DAY }), false);
});
