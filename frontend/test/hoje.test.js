import test from 'node:test';
import assert from 'node:assert/strict';
import { nextBill } from '../src/lib/bills.js';
import { openQuickAdd, onOpenQuickAdd, notifyDataChanged, onDataChanged } from '../src/lib/quickAddEvents.js';

test('próxima conta: a que vence primeiro, ignorando pagas e pausadas', () => {
  const items = [
    { id: 1, active: true, status: 'upcoming', daysUntil: 12 },
    { id: 2, active: true, status: 'paid', daysUntil: -3 },
    { id: 3, active: true, status: 'due_soon', daysUntil: 2 },
    { id: 4, active: false, status: 'due_today', daysUntil: 0 },
    { id: 5, active: true, status: 'paused', daysUntil: 1 },
  ];
  assert.equal(nextBill(items).id, 3);
});

test('próxima conta: atrasada vem antes', () => {
  const items = [
    { id: 1, active: true, status: 'due_soon', daysUntil: 1 },
    { id: 2, active: true, status: 'overdue', daysUntil: -2 },
  ];
  assert.equal(nextBill(items).id, 2);
});

test('próxima conta: nada em aberto devolve null', () => {
  assert.equal(nextBill([{ id: 1, active: true, status: 'paid', daysUntil: 0 }]), null);
  assert.equal(nextBill(), null);
});

test('o + avisa quem escuta e o salvar avisa as telas', () => {
  const opened = [];
  const off = onOpenQuickAdd((d) => opened.push(d));
  openQuickAdd('INCOME', true);
  off();
  openQuickAdd();
  assert.deepEqual(opened, [{ type: 'INCOME', voice: true, receipt: null }]);

  let changes = 0;
  const offChanged = onDataChanged(() => changes++);
  notifyDataChanged();
  offChanged();
  notifyDataChanged();
  assert.equal(changes, 1);
});
