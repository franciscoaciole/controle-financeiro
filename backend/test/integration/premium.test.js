const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, categoryByName, prisma } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

// A gravação de uso não espera (fire-and-forget): aguarda o banco refletir
async function waitFor(check, tries = 40) {
  for (let i = 0; i < tries; i += 1) {
    const value = await check();
    if (value) return value;
    await new Promise((r) => setTimeout(r, 50));
  }
  return check();
}

test('lista do Premium: entrar, entrar de novo sem duplicar e sair', async () => {
  const { token } = await signUp('Ana');

  const first = await call('GET', '/premium', { token });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, { onWaitlist: false, joinedAt: null, canSeeNumbers: false });

  const joined = await call('POST', '/premium/waitlist', { token });
  assert.equal(joined.status, 200);
  assert.equal(joined.body.onWaitlist, true);

  const again = await call('POST', '/premium/waitlist', { token });
  assert.equal(again.body.joinedAt, joined.body.joinedAt);
  assert.equal(await prisma.premiumWaitlist.count(), 1);

  const left = await call('DELETE', '/premium/waitlist', { token });
  assert.deepEqual(left.body, { onWaitlist: false, joinedAt: null });
  assert.equal(await prisma.premiumWaitlist.count(), 0);

  assert.equal((await call('GET', '/premium')).status, 401);
});

test('usar o app marca o dia como ativo e lançar soma a contagem do dia', async () => {
  const { token, user } = await signUp('Bia');
  const category = await categoryByName(token, 'Alimentação');

  const created = await call('POST', '/transactions', {
    token,
    body: { description: 'Almoço', amount: 25, date: new Date().toISOString().slice(0, 10), categoryId: category.id },
  });
  assert.equal(created.status, 201);

  const row = await waitFor(async () => {
    const r = await prisma.usageDay.findFirst({ where: { userId: user.id } });
    return r && r.entries === 1 ? r : null;
  });
  assert.ok(row, 'o dia de uso deveria existir com 1 lançamento');
  assert.match(row.day, /^\d{4}-\d{2}-\d{2}$/);
  // Só a contagem: nada do gasto fica na medição
  assert.deepEqual(Object.keys(row).sort(), ['day', 'entries', 'id', 'userId']);
  assert.equal(await prisma.usageDay.count({ where: { userId: user.id } }), 1);
});

test('números dos testadores: só o admin vê, a própria conta fica de fora', async () => {
  const admin = await signUp('Dono');
  const tester = await signUp('Testadora');
  process.env.ADMIN_EMAILS = admin.email.toUpperCase();
  try {
    assert.equal((await call('GET', '/admin/metrics', { token: tester.token })).status, 404);

    const status = await call('GET', '/premium', { token: admin.token });
    assert.equal(status.body.canSeeNumbers, true);

    await call('POST', '/premium/waitlist', { token: tester.token });
    const res = await call('GET', '/admin/metrics', { token: admin.token });
    assert.equal(res.status, 200);
    const labels = res.body.people.map((p) => p.label);
    // Ana e Bia (testes anteriores) + Testadora; o Dono não entra
    assert.equal(res.body.totals.people, 3);
    assert.deepEqual(labels, ['Pessoa 1', 'Pessoa 2', 'Pessoa 3']);
    assert.equal(res.body.totals.waitlist, 1);
    assert.equal(res.body.series.length, 14);
    assert.ok(res.body.retention.d1);
    assert.equal(JSON.stringify(res.body).includes(tester.email), false);
  } finally {
    process.env.ADMIN_EMAILS = '';
  }
});

test('excluir a conta apaga o uso e a lista junto', async () => {
  const { token, password, user } = await signUp('Cris');
  await call('POST', '/premium/waitlist', { token });
  await waitFor(() => prisma.usageDay.findFirst({ where: { userId: user.id } }));

  const del = await call('DELETE', '/account', { token, body: { password } });
  assert.equal(del.status, 204);
  assert.equal(await prisma.usageDay.count({ where: { userId: user.id } }), 0);
  assert.equal(await prisma.premiumWaitlist.count({ where: { userId: user.id } }), 0);
});
