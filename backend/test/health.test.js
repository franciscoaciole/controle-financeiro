const test = require('node:test');
const assert = require('node:assert/strict');
const { checkDatabase } = require('../src/lib/health');

test('banco respondendo: ok', async () => {
  const prisma = { $queryRaw: async () => [{ ok: 1 }] };
  assert.deepEqual(await checkDatabase(prisma, 200), { ok: true });
});

test('banco com erro: não ok, sem detalhes do erro', async () => {
  const prisma = { $queryRaw: async () => { throw new Error('senha errada em postgres://x'); } };
  const result = await checkDatabase(prisma, 200);
  assert.deepEqual(result, { ok: false });
});

test('banco travado: não ok depois do tempo limite', async () => {
  const prisma = { $queryRaw: () => new Promise(() => {}) };
  const started = Date.now();
  const result = await checkDatabase(prisma, 50);
  assert.deepEqual(result, { ok: false });
  assert.ok(Date.now() - started < 1000);
});
