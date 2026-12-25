const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');

process.env.JWT_SECRET = process.env.JWT_SECRET || 'segredo-de-teste-com-mais-de-32-caracteres!!';
const HASH = bcrypt.hashSync('senha-atual-123', 4);
let storedUser;
let updated;
let ops;

const fakePrisma = {
  user: {
    findUnique: async ({ where }) => (storedUser && storedUser.id === where.id ? storedUser : null),
    update: async ({ data }) => {
      updated = data;
      return { ...storedUser, ...data, tokenVersion: 1 };
    },
    delete: async () => 'user.delete',
  },
  transaction: { deleteMany: async () => 'transaction.deleteMany' },
  bill: { deleteMany: async () => 'bill.deleteMany' },
  budget: { deleteMany: async () => 'budget.deleteMany' },
  category: { deleteMany: async () => 'category.deleteMany' },
  digestLog: { deleteMany: async () => 'digestLog.deleteMany' },
  passwordReset: { deleteMany: async () => 'passwordReset.deleteMany' },
  $transaction: async (list) => {
    ops = await Promise.all(list);
    return ops;
  },
};

const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

// Checagem de senha vazada falsa: os testes não saem para a internet
let pwned = false;
const pwnedPath = require.resolve('../src/lib/pwned');
require.cache[pwnedPath] = {
  id: pwnedPath,
  filename: pwnedPath,
  loaded: true,
  exports: { isPwnedPassword: async () => pwned, PWNED_MESSAGE: 'senha vazada' },
};

const { changePassword, deleteAccount, logoutAll, updateLanguage } = require('../src/controllers/accountController');

function fakeRes() {
  return {
    statusCode: null,
    body: null,
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
    end() { return this; },
  };
}

function reset() {
  storedUser = { id: 'u1', passwordHash: HASH };
  updated = null;
  ops = null;
}

test('changePassword refuses a wrong current password', async () => {
  reset();
  const res = fakeRes();
  await changePassword({ userId: 'u1', body: { currentPassword: 'errada-123', newPassword: 'nova-senha-456' } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(updated, null);
});

test('changePassword refuses a short new password', async () => {
  reset();
  const res = fakeRes();
  await changePassword({ userId: 'u1', body: { currentPassword: 'senha-atual-123', newPassword: 'curta' } }, res);
  assert.equal(res.statusCode, 400);
  assert.equal(updated, null);
});

test('changePassword stores a new hash when the current password matches', async () => {
  reset();
  const res = fakeRes();
  await changePassword({ userId: 'u1', body: { currentPassword: 'senha-atual-123', newPassword: 'nova-senha-456' } }, res);
  assert.equal(res.statusCode, 200);
  assert.ok(updated.passwordHash);
  assert.ok(await bcrypt.compare('nova-senha-456', updated.passwordHash));
  // derruba as outras sessões e devolve um token novo para este aparelho
  assert.deepEqual(updated.tokenVersion, { increment: 1 });
  assert.equal(typeof res.body.token, 'string');
});

test('changePassword refuses a leaked new password', async () => {
  reset();
  pwned = true;
  const res = fakeRes();
  await changePassword({ userId: 'u1', body: { currentPassword: 'senha-atual-123', newPassword: 'nova-senha-456' } }, res);
  pwned = false;
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: 'senha vazada' });
  assert.equal(updated, null);
});

test('logoutAll bumps the session version', async () => {
  reset();
  const res = fakeRes();
  await logoutAll({ userId: 'u1' }, res);
  assert.equal(res.statusCode, 204);
  assert.deepEqual(updated.tokenVersion, { increment: 1 });
});

test('deleteAccount needs the password', async () => {
  reset();
  const res = fakeRes();
  await deleteAccount({ userId: 'u1', body: { password: 'errada-123' } }, res);
  assert.equal(res.statusCode, 403);
  assert.equal(ops, null);
});

test('deleteAccount removes data before categories and the user last', async () => {
  reset();
  const res = fakeRes();
  await deleteAccount({ userId: 'u1', body: { password: 'senha-atual-123' } }, res);
  assert.equal(res.statusCode, 204);
  assert.ok(ops.indexOf('transaction.deleteMany') < ops.indexOf('category.deleteMany'));
  assert.ok(ops.indexOf('bill.deleteMany') < ops.indexOf('category.deleteMany'));
  assert.equal(ops.at(-1), 'user.delete');
});

test('updateLanguage guarda pt, en ou es e recusa o resto', async () => {
  reset();
  const ok = fakeRes();
  await updateLanguage({ userId: 'u1', body: { language: 'es' } }, ok);
  assert.equal(ok.statusCode, 200);
  assert.deepEqual(updated, { language: 'es' });

  reset();
  const bad = fakeRes();
  await updateLanguage({ userId: 'u1', body: { language: 'fr' } }, bad);
  assert.equal(bad.statusCode, 400);
  assert.equal(updated, null);
});
