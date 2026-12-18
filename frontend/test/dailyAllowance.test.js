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

// Ciclo do pagamento: conta até o próximo salário, não só até o fim do mês
const CYCLE = {
  start: '2026-12-05',
  end: '2027-01-05',
  incomeFrom: '2026-12-02',
  incomeUntil: '2027-01-02',
  lastDay: '2027-01-04',
};

test('com ciclo, divide pelos dias até o próximo pagamento', () => {
  const r = dailyAllowance({
    transactions: [income('2026-12-05', 4000), expense('2026-12-10', 400)],
    pendingBills: 1200,
    today: TODAY,
    cycle: CYCLE,
  });
  assert.equal(r.daysLeft, 20); // 16/12 até 4/1, contando hoje
  assert.equal(r.perDay, 120); // (4000 - 400 - 1200) / 20
  assert.equal(r.cycle, true);
});

test('com ciclo, receita do mês anterior no ciclo conta e a adiantada fica pro próximo', () => {
  const r = dailyAllowance({
    transactions: [
      income('2026-12-03', 2000), // salário que caiu 2 dias antes: é deste ciclo
      income('2026-12-01', 900), // antes da janela: ciclo passado
      expense('2026-12-04', 100), // gasto antes do começo do ciclo: não conta
      income('2027-01-03', 5000), // próximo salário adiantado: fica pro próximo
      expense('2027-01-03', 200), // gasto lançado pra frente: conta
    ],
    today: TODAY,
    cycle: CYCLE,
  });
  assert.equal(r.income, 2000);
  assert.equal(r.perDay, 90); // (2000 - 200) / 20
});

test('dinheiro guardado na meta sai do que pode gastar', () => {
  const r = dailyAllowance({
    transactions: [income('2026-12-05', 2000)],
    today: TODAY,
    cycle: CYCLE,
    saved: 400,
  });
  assert.equal(r.saved, 400);
  assert.equal(r.perDay, 80); // (2000 - 400) / 20
});

test('dia do pagamento sem receita lançada avisa que o salário cai hoje', () => {
  const r = dailyAllowance({
    transactions: [],
    today: '2026-12-05',
    cycle: { ...CYCLE, isPayday: true },
  });
  assert.equal(r.status, 'payday');
});

test('sem ciclo, guardar na meta também desconta do mês', () => {
  const r = dailyAllowance({ transactions: [income('2026-12-01', 1800)], today: TODAY, saved: 200 });
  assert.equal(r.perDay, 100);
});
