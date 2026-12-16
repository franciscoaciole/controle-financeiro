const test = require('node:test');
const assert = require('node:assert/strict');

// Prisma falso em memória: só o que o serviço usa
let users = [];
let resets = [];
let claimCountOverride = null;
const userUpdates = [];

const tx = {
  passwordReset: {
    updateMany: async ({ where, data }) => {
      if (claimCountOverride !== null) return { count: claimCountOverride };
      const row = resets.find((r) => r.id === where.id && r.usedAt === null && r.expiresAt > where.expiresAt.gt);
      if (!row) return { count: 0 };
      Object.assign(row, data);
      return { count: 1 };
    },
    deleteMany: async ({ where }) => {
      resets = resets.filter((r) => !(r.userId === where.userId && r.id !== where.id.not));
    },
  },
  user: {
    update: async (args) => {
      userUpdates.push(args);
    },
  },
};

const fakePrisma = {
  user: {
    findFirst: async ({ where }) =>
      users.find((u) => u.email.toLowerCase() === where.email.equals.toLowerCase()) || null,
  },
  passwordReset: {
    deleteMany: ({ where }) => ({ op: 'deleteMany', where }),
    create: ({ data }) => ({ op: 'create', data }),
    findUnique: async ({ where }) => resets.find((r) => r.tokenHash === where.tokenHash) || null,
  },
  $transaction: async (arg) => {
    if (typeof arg === 'function') return arg(tx);
    for (const op of arg) {
      if (op.op === 'deleteMany') resets = resets.filter((r) => r.userId !== op.where.userId);
      if (op.op === 'create') resets.push({ id: `r${resets.length + 1}`, usedAt: null, ...op.data });
    }
    return arg;
  },
};

const prismaPath = require.resolve('../src/lib/prisma');
require.cache[prismaPath] = { id: prismaPath, filename: prismaPath, loaded: true, exports: fakePrisma };

const service = require('../src/services/passwordReset');
const { buildPasswordResetEmail } = require('../src/lib/passwordResetEmail');

const ENV = { RESEND_API_KEY: 're_x', MAIL_FROM: 'Finan+ <a@b.dev>', APP_URL: 'https://app.dev/' };

function reset() {
  users = [{ id: 'u1', name: 'Ana Lima', email: 'ana@teste.dev' }];
  resets = [];
  claimCountOverride = null;
  userUpdates.length = 0;
}

test('só liga com chave do Resend e remetente próprio', () => {
  assert.equal(service.isPasswordResetEnabled({}), false);
  assert.equal(service.isPasswordResetEnabled({ RESEND_API_KEY: 'x' }), false);
  assert.equal(service.isPasswordResetEnabled({ MAIL_FROM: 'x' }), false);
  assert.equal(service.isPasswordResetEnabled(ENV), true);
  assert.equal(service.isPasswordResetEnabled({ RESEND_API_KEY: 'x', DIGEST_FROM: 'y' }), true);
});

test('e-mail sem conta: nada é gravado nem enviado', async () => {
  reset();
  const sent = [];
  await service.requestPasswordReset('ninguem@teste.dev', { env: ENV, send: async (m) => sent.push(m) });
  assert.equal(sent.length, 0);
  assert.equal(resets.length, 0);
});

test('pedido grava só o hash, vale 30 minutos e substitui o link anterior', async () => {
  reset();
  const sent = [];
  const now = new Date('2026-12-16T12:00:00Z');
  const send = async (m) => sent.push(m);
  await service.requestPasswordReset('ANA@teste.dev', { env: ENV, now, send });
  await service.requestPasswordReset('ana@teste.dev', { env: ENV, now, send });

  assert.equal(sent.length, 2);
  assert.equal(sent[1].to, 'ana@teste.dev');
  const token = sent[1].text.match(/https:\/\/app\.dev\/redefinir-senha#token=([A-Za-z0-9_-]{43})/)[1];
  assert.equal(resets.length, 1);
  assert.equal(resets[0].tokenHash, service.hashToken(token));
  assert.notEqual(resets[0].tokenHash, token);
  assert.equal(resets[0].expiresAt.getTime() - now.getTime(), 30 * 60 * 1000);
});

test('troca a senha, aumenta a versão da sessão e marca o link como usado', async () => {
  reset();
  const now = new Date('2026-12-16T12:00:00Z');
  resets.push({ id: 'r1', userId: 'u1', tokenHash: service.hashToken('t'.repeat(43)), usedAt: null, expiresAt: new Date(now.getTime() + 60000) });
  const ok = await service.resetPassword('t'.repeat(43), 'Senha-Nova-Forte-1', { now });
  assert.equal(ok, true);
  assert.equal(userUpdates.length, 1);
  assert.deepEqual(userUpdates[0].data.tokenVersion, { increment: 1 });
  assert.match(userUpdates[0].data.passwordHash, /^\$2[aby]\$10\$/);
  assert.ok(resets[0].usedAt);

  const again = await service.resetPassword('t'.repeat(43), 'Outra-Senha-Forte-2', { now });
  assert.equal(again, false);
  assert.equal(userUpdates.length, 1);
});

test('link vencido, inexistente ou disputado não troca a senha', async () => {
  reset();
  const now = new Date('2026-12-16T12:00:00Z');
  resets.push({ id: 'r1', userId: 'u1', tokenHash: service.hashToken('v'.repeat(43)), usedAt: null, expiresAt: now });
  assert.equal(await service.resetPassword('v'.repeat(43), 'Senha-Nova-Forte-1', { now }), false);
  assert.equal(await service.resetPassword('z'.repeat(43), 'Senha-Nova-Forte-1', { now }), false);

  resets.push({ id: 'r2', userId: 'u1', tokenHash: service.hashToken('w'.repeat(43)), usedAt: null, expiresAt: new Date(now.getTime() + 60000) });
  claimCountOverride = 0; // outro pedido usou o link entre a leitura e a gravação
  assert.equal(await service.resetPassword('w'.repeat(43), 'Senha-Nova-Forte-1', { now }), false);
  assert.equal(userUpdates.length, 0);
});

test('e-mail escapa o nome e traz o link em texto e HTML', () => {
  const link = 'https://app.dev/redefinir-senha#token=abc';
  const mail = buildPasswordResetEmail({ name: '<b>Zé</b> Silva', link, minutes: 30 });
  assert.equal(mail.subject, 'Crie uma senha nova no Finan+');
  assert.ok(mail.text.includes(link));
  assert.ok(mail.text.includes('30 minutos'));
  assert.ok(!mail.html.includes('<b>Zé</b>'));
  assert.ok(mail.html.includes('&lt;b&gt;Zé&lt;/b&gt;'));
  assert.ok(mail.html.includes(`href="${link}"`));
});
