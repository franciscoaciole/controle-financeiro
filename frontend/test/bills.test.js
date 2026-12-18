import test from 'node:test';
import assert from 'node:assert/strict';
import { dueLabel, billsNeedingAttention, currentMonthOf } from '../src/lib/bills.js';

test('rótulo do vencimento em palavras', () => {
  assert.equal(dueLabel({ status: 'overdue', daysUntil: -1 }), 'Venceu há 1 dia');
  assert.equal(dueLabel({ status: 'overdue', daysUntil: -3 }), 'Venceu há 3 dias');
  assert.equal(dueLabel({ status: 'due_today', daysUntil: 0 }), 'Vence hoje');
  assert.equal(dueLabel({ status: 'due_soon', daysUntil: 1 }), 'Vence amanhã');
  assert.equal(dueLabel({ status: 'due_soon', daysUntil: 6 }), 'Vence em 6 dias');
  assert.equal(dueLabel({ status: 'upcoming', daysUntil: 20, dueDate: '2027-01-05' }), 'Vence 05 de jan.');
  assert.equal(dueLabel({ status: 'paused', daysUntil: 2 }), 'Pausada');
});

test('só atrasadas, de hoje e da semana pedem atenção', () => {
  const items = [
    { id: 1, active: true, status: 'overdue' },
    { id: 2, active: true, status: 'due_soon' },
    { id: 3, active: true, status: 'upcoming' },
    { id: 4, active: false, status: 'paused' },
    { id: 5, active: true, status: 'due_today' },
  ];
  assert.deepEqual(billsNeedingAttention(items).map((i) => i.id), [1, 2, 5]);
  assert.equal(currentMonthOf('2026-12-16'), '2026-12');
});

test('contas a pagar antes do próximo pagamento', async () => {
  const { pendingBefore } = await import('../src/lib/bills.js');
  const items = [
    { active: true, status: 'upcoming', dueDate: '2026-12-20', amount: 100 },
    { active: true, status: 'upcoming', dueDate: '2027-01-03', amount: 50.5 }, // paga a de dezembro, a de janeiro cai no ciclo
    { active: true, status: 'upcoming', dueDate: '2027-01-10', amount: 999 }, // depois do pagamento
    { active: false, status: 'paused', dueDate: '2026-12-22', amount: 70 },
    { active: true, status: 'overdue', dueDate: '2026-12-02', amount: 30 },
  ];
  assert.equal(pendingBefore(items, '2027-01-05'), 180.5);
  assert.equal(pendingBefore([], '2027-01-05'), 0);
});
