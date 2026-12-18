const test = require('node:test');
const assert = require('node:assert/strict');
const { computeMetrics, isAdminEmail } = require('../src/lib/usage');

// "Agora" fixo: 20/12/2026 às 15h em São Paulo (18h UTC)
const now = new Date('2026-12-20T18:00:00.000Z');
const at = (day) => new Date(`${day}T15:00:00.000Z`); // meio-dia em São Paulo

test('retenção: conta só quem já chegou na janela e quem voltou dentro dela', () => {
  const users = [
    { id: 'a', createdAt: at('2026-12-01') }, // 19 dias: entra no D1 e no D7
    { id: 'b', createdAt: at('2026-12-10') }, // 10 dias: entra no D1 e no D7
    { id: 'c', createdAt: at('2026-12-19') }, // 1 dia: só no D1
    { id: 'd', createdAt: at('2026-12-20') }, // cadastrou hoje: em nenhuma
  ];
  const usage = [
    { userId: 'a', day: '2026-12-01', entries: 3 },
    { userId: 'a', day: '2026-12-02', entries: 1 }, // voltou no dia 1
    { userId: 'a', day: '2026-12-12', entries: 2 }, // dia 11: dentro de 7 a 13
    { userId: 'b', day: '2026-12-10', entries: 1 },
    { userId: 'b', day: '2026-12-20', entries: 4 }, // dia 10: dentro de 7 a 13
    { userId: 'c', day: '2026-12-19', entries: 0 },
    { userId: 'd', day: '2026-12-20', entries: 2 },
  ];

  const m = computeMetrics({ users, usage, waitlistCount: 2, now });

  assert.deepEqual(m.retention.d1, { from: 1, to: 1, eligible: 3, retained: 1, rate: 1 / 3 });
  assert.deepEqual(m.retention.d7, { from: 7, to: 13, eligible: 2, retained: 2, rate: 1 });
  assert.equal(m.retention.d30.eligible, 0);
  assert.equal(m.retention.d30.rate, null);

  assert.equal(m.today, '2026-12-20');
  assert.equal(m.totals.people, 4);
  assert.equal(m.totals.activeToday, 2);
  assert.equal(m.totals.activeLast7, 3); // b, c e d usaram nos últimos 7 dias
  assert.equal(m.totals.waitlist, 2);
});

test('série dos 14 dias soma pessoas ativas e lançamentos por dia', () => {
  const users = [
    { id: 'a', createdAt: at('2026-12-01') },
    { id: 'b', createdAt: at('2026-12-01') },
  ];
  const usage = [
    { userId: 'a', day: '2026-12-20', entries: 2 },
    { userId: 'b', day: '2026-12-20', entries: 5 },
    { userId: 'a', day: '2026-12-01', entries: 9 }, // fora dos 14 dias
  ];
  const m = computeMetrics({ users, usage, now });
  assert.equal(m.series.length, 14);
  assert.equal(m.series[0].day, '2026-12-07');
  assert.deepEqual(m.series[13], { day: '2026-12-20', active: 2, entries: 7 });
  assert.ok(m.series.slice(0, 13).every((d) => d.active === 0 && d.entries === 0));
});

test('pessoas saem anônimas, na ordem do cadastro, sem id', () => {
  const users = [
    { id: 'x', createdAt: at('2026-12-15') },
    { id: 'y', createdAt: at('2026-12-10') },
  ];
  const usage = [{ userId: 'x', day: '2026-12-18', entries: 1 }];
  const m = computeMetrics({ users, usage, now });
  assert.deepEqual(m.people.map((p) => p.label), ['Pessoa 1', 'Pessoa 2']);
  assert.equal(m.people[0].signupDay, '2026-12-10');
  assert.equal(m.people[1].lastActive, '2026-12-18');
  assert.equal(m.people[1].activeDays, 1);
  for (const p of m.people) {
    assert.equal(p.id, undefined);
    assert.equal(p.userId, undefined);
  }
});

test('uso de quem não está na lista (ex.: conta de admin) é ignorado', () => {
  const m = computeMetrics({
    users: [{ id: 'a', createdAt: at('2026-12-01') }],
    usage: [{ userId: 'admin', day: '2026-12-20', entries: 10 }],
    now,
  });
  assert.equal(m.totals.activeToday, 0);
  assert.equal(m.series[13].entries, 0);
});

test('admin vem da variável ADMIN_EMAILS, sem diferenciar maiúsculas', () => {
  const before = process.env.ADMIN_EMAILS;
  process.env.ADMIN_EMAILS = ' Dono@Exemplo.dev , outro@exemplo.dev';
  assert.equal(isAdminEmail('dono@exemplo.dev'), true);
  assert.equal(isAdminEmail('OUTRO@exemplo.dev'), true);
  assert.equal(isAdminEmail('alguem@exemplo.dev'), false);
  assert.equal(isAdminEmail(''), false);
  process.env.ADMIN_EMAILS = '';
  assert.equal(isAdminEmail('dono@exemplo.dev'), false);
  process.env.ADMIN_EMAILS = before;
});
