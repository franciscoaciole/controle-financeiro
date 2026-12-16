// Esqueci a senha, de ponta a ponta: pedido, e-mail (capturado, nada sai
// para a internet), troca da senha, sessões antigas derrubadas, link de uso único.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, prisma } = require('./helpers');

const sent = [];
const previousFetch = globalThis.fetch;
globalThis.fetch = async (url, options) => {
  if (String(url) === 'https://api.resend.com/emails') {
    sent.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ id: `email-${sent.length}` }), { status: 200 });
  }
  return previousFetch(url, options);
};

function enableEmail() {
  process.env.RESEND_API_KEY = 're_teste';
  process.env.MAIL_FROM = 'Finan+ <nao-responda@exemplo.dev>';
  process.env.APP_URL = 'https://app.exemplo.dev';
}
function disableEmail() {
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_FROM;
  delete process.env.APP_URL;
}

// O e-mail sai depois da resposta: espera ele chegar
async function waitForEmails(count) {
  for (let i = 0; i < 50 && sent.length < count; i += 1) {
    await new Promise((r) => setTimeout(r, 20));
  }
}

function tokenFrom(email) {
  const match = email.text.match(/#token=([A-Za-z0-9_-]+)/);
  return match && match[1];
}

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(async () => {
  disableEmail();
  await stop();
});

test('sem provedor de e-mail configurado, o recurso fica desligado', async () => {
  disableEmail();
  const status = await call('GET', '/auth/password-reset');
  assert.deepEqual(status.body, { enabled: false });
  const forgot = await call('POST', '/auth/forgot-password', { body: { email: 'a@b.dev' } });
  assert.equal(forgot.status, 503);
});

test('a resposta é a mesma exista ou não a conta, e só a conta real recebe e-mail', async () => {
  enableEmail();
  const { email } = await signUp('Bia Souza');
  sent.length = 0;

  const unknown = await call('POST', '/auth/forgot-password', { body: { email: 'ninguem@teste.dev' } });
  const known = await call('POST', '/auth/forgot-password', { body: { email: email.toUpperCase() } });
  assert.equal(unknown.status, 200);
  assert.deepEqual(known, unknown);

  await waitForEmails(1);
  await new Promise((r) => setTimeout(r, 100));
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [email]);
  assert.equal(sent[0].from, 'Finan+ <nao-responda@exemplo.dev>');
  assert.match(sent[0].text, /^Oi, Bia\./);
  assert.match(sent[0].text, /https:\/\/app\.exemplo\.dev\/redefinir-senha#token=/);

  // No banco só o hash, nunca o código do link
  const token = tokenFrom(sent[0]);
  const rows = await prisma.passwordReset.findMany();
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].tokenHash, token);
  assert.equal(rows[0].tokenHash.length, 64);
});

test('o link troca a senha, derruba as sessões abertas e só funciona uma vez', async () => {
  enableEmail();
  const { email, password, token: oldSession } = await signUp();
  sent.length = 0;
  await call('POST', '/auth/forgot-password', { body: { email } });
  await waitForEmails(1);
  const token = tokenFrom(sent[0]);

  const newPassword = 'Outra-Senha-Forte-7713';
  const reset = await call('POST', '/auth/reset-password', { body: { token, password: newPassword } });
  assert.equal(reset.status, 200);

  assert.equal((await call('GET', '/categories', { token: oldSession })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { email, password } })).status, 401);
  assert.equal((await call('POST', '/auth/login', { body: { email, password: newPassword } })).status, 200);

  const again = await call('POST', '/auth/reset-password', { body: { token, password: 'Mais-Uma-Senha-5521' } });
  assert.equal(again.status, 400);
  assert.equal(again.body.error, 'Este link expirou ou já foi usado. Peça um novo.');
});

test('link vencido ou inventado não troca a senha', async () => {
  enableEmail();
  const { email, password } = await signUp();
  sent.length = 0;
  await call('POST', '/auth/forgot-password', { body: { email } });
  await waitForEmails(1);
  const token = tokenFrom(sent[0]);

  await prisma.passwordReset.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
  const expired = await call('POST', '/auth/reset-password', { body: { token, password: 'Senha-Nova-Vencida-31' } });
  assert.equal(expired.status, 400);

  const invented = await call('POST', '/auth/reset-password', {
    body: { token: 'x'.repeat(43), password: 'Senha-Nova-Inventada-31' },
  });
  assert.equal(invented.status, 400);

  const malformed = await call('POST', '/auth/reset-password', { body: { token: 'curto', password: 'Senha-Nova-31' } });
  assert.equal(malformed.status, 400);

  assert.equal((await call('POST', '/auth/login', { body: { email, password } })).status, 200);
});

test('a conta excluída leva junto os links pendentes', async () => {
  const { email, password, token: session } = await signUp();
  const user = await prisma.user.findFirst({ where: { email } });
  await prisma.passwordReset.create({
    data: { userId: user.id, tokenHash: 'f'.repeat(64), expiresAt: new Date(Date.now() + 60000) },
  });

  const del = await call('DELETE', '/account', { token: session, body: { password } });
  assert.equal(del.status, 204, JSON.stringify(del.body));
  assert.equal(await prisma.passwordReset.count({ where: { userId: user.id } }), 0);
});

test('o sexto pedido na mesma hora e rede é recusado', async () => {
  enableEmail();
  const res = await call('POST', '/auth/forgot-password', { body: { email: 'mais-um@teste.dev' } });
  assert.equal(res.status, 429);
});
