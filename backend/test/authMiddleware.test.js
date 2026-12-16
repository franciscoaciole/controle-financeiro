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
