import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dailyAllowance } from '../src/lib/dailyAllowance.js';

const income = (date, amount) => ({ date: `${date}T00:00:00.000Z`, amount, category: { type: 'INCOME' } });
const expense = (date, amount) => ({ date: `${date}T00:00:00.000Z`, amount, category: { type: 'EXPENSE' } });

// Dezembro tem 31 dias: no dia 16 faltam 16 dias contando hoje
const TODAY = '2026-12-16';

test('divide a sobra do mês pelos dias que faltam, contando hoje', () => {
  const r = dailyAllowance({
    transactions: [income('2026-12-05', 4000), expense('2026-12-10', 800)],
    pendingBills: 1600,
    today: TODAY,
  });
  assert.equal(r.daysLeft, 16);
  assert.equal(r.perDay, 100); // (4000 - 800 - 1600) / 16
  assert.equal(r.leftToday, 100);
  assert.equal(r.status, 'ok');
});

test('o que saiu hoje desconta só do dia, não da conta por dia', () => {
  const r = dailyAllowance({
    transactions: [income('2026-12-05', 3200), expense('2026-12-16', 30)],
    today: TODAY,
  });
  assert.equal(r.perDay, 200);
  assert.equal(r.spentToday, 30);
  assert.equal(r.leftToday, 170);
  assert.equal(r.monthLeft, 3170);
});

test('ignora outros meses', () => {
  const r = dailyAllowance({
    transactions: [income('2026-11-05', 9000), expense('2026-11-20', 500), income('2026-12-01', 1600)],
    today: TODAY,
  });
  assert.equal(r.income, 1600);
  assert.equal(r.perDay, 100);
});

test('sem receita no mês pede para lançar', () => {
  const r = dailyAllowance({ transactions: [expense('2026-12-02', 50)], today: TODAY });
  assert.equal(r.status, 'no-income');
});

test('perto do fim do valor do dia fica amarelo; passou, vermelho', () => {
  const base = [income('2026-12-01', 1600)];
  const warn = dailyAllowance({ transactions: [...base, expense('2026-12-16', 85)], today: TODAY });
  assert.equal(warn.status, 'warning');
  const over = dailyAllowance({ transactions: [...base, expense('2026-12-16', 120)], today: TODAY });
  assert.equal(over.status, 'over');
  assert.equal(over.leftToday, -20);
});

test('mês já no vermelho: valor por dia negativo', () => {
  const r = dailyAllowance({
    transactions: [income('2026-12-01', 1000), expense('2026-12-03', 1200)],
    today: TODAY,
  });
  assert.equal(r.status, 'over');
  assert.ok(r.perDay < 0);
});

test('último dia do mês: um dia só', () => {
  const r = dailyAllowance({ transactions: [income('2026-12-01', 500)], today: '2026-12-31' });
  assert.equal(r.daysLeft, 1);
  assert.equal(r.perDay, 500);
});
