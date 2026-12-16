const test = require('node:test');
const assert = require('node:assert/strict');
const { dueDateFor, statusFor, nextOccurrence, buildBillsOverview } = require('../src/lib/bills');

const day = (s) => new Date(`${s}T00:00:00.000Z`);
// cadastrada bem antes, ao meio-dia de Brasília
const OLD = new Date('2026-01-10T15:00:00Z');

const bill = (id, dueDay, amount, extra = {}) => ({
  id,
  description: id,
  amount,
  dueDay,
  active: true,
  createdAt: OLD,
  category: { id: 'moradia', name: 'Moradia' },
  ...extra,
});

test('dia 31 vira o último dia do mês', () => {
  assert.equal(dueDateFor(31, 2027, 1).toISOString().slice(0, 10), '2027-02-28');
  assert.equal(dueDateFor(31, 2028, 1).toISOString().slice(0, 10), '2028-02-29');
  assert.equal(dueDateFor(31, 2026, 3).toISOString().slice(0, 10), '2026-04-30');
  assert.equal(dueDateFor(10, 2026, 11).toISOString().slice(0, 10), '2026-12-10');
});

test('status pelo número de dias até o vencimento', () => {
  assert.equal(statusFor(-1), 'overdue');
  assert.equal(statusFor(0), 'due_today');
  assert.equal(statusFor(7), 'due_soon');
  assert.equal(statusFor(8), 'upcoming');
});

test('conta não paga do mês fica atrasada depois do vencimento', () => {
  const next = nextOccurrence(bill('aluguel', 5, 1200), new Set(), day('2026-12-16'));
  assert.equal(next.month, '2026-12');
  assert.equal(next.status, 'overdue');
  assert.equal(next.daysUntil, -11);
});

test('conta paga no mês passa para o vencimento do mês seguinte', () => {
  const next = nextOccurrence(bill('aluguel', 5, 1200), new Set(['2026-12']), day('2026-12-16'));
  assert.equal(next.month, '2027-01');
  assert.equal(next.dueDate, '2027-01-05');
  assert.equal(next.paidThisMonth, true);
  assert.equal(next.status, 'upcoming');
});

test('no fim do mês, a conta do começo do mês seguinte já entra em "vence esta semana"', () => {
  const next = nextOccurrence(bill('internet', 2, 100), new Set(['2026-12']), day('2026-12-28'));
  assert.equal(next.dueDate, '2027-01-02');
  assert.equal(next.daysUntil, 5);
  assert.equal(next.status, 'due_soon');
});

test('cadastrada depois do vencimento deste mês, começa no mês que vem', () => {
  const created = new Date('2026-12-16T13:00:00Z');
  const next = nextOccurrence(bill('aluguel', 5, 1200, { createdAt: created }), new Set(), day('2026-12-16'));
  assert.equal(next.month, '2027-01');
  assert.equal(next.countsThisMonth, false);
  assert.equal(next.status, 'upcoming');
});

test('resumo: ordem por urgência, totais do mês e contas pausadas fora dos avisos', () => {
  const overview = buildBillsOverview(
    [
      bill('streaming', 20, 45),
      bill('aluguel', 5, 1200),
      bill('internet', 18, 100),
      bill('academia', 17, 90, { active: false }),
      bill('luz', 16, 150.5),
    ],
    [{ billId: 'aluguel', month: '2026-12' }],
    day('2026-12-16'),
  );

  assert.deepEqual(
    overview.items.map((i) => [i.id, i.status]),
    [
      ['luz', 'due_today'],
      ['internet', 'due_soon'],
      ['streaming', 'due_soon'],
      ['aluguel', 'upcoming'],
      ['academia', 'paused'],
    ],
  );
  assert.deepEqual(overview.totals, {
    monthTotal: 1495.5,
    paidTotal: 1200,
    pendingTotal: 295.5,
    paidCount: 1,
    monthCount: 4,
    attentionCount: 3,
    attentionTotal: 295.5,
    overdueCount: 0,
  });
});
