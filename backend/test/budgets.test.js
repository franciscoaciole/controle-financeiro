const test = require('node:test');
const assert = require('node:assert/strict');
const { budgetStatus, projectSpending, buildBudgetReport } = require('../src/lib/budgets');
const { todayInAppZone, daysBetween, monthKeyOf } = require('../src/lib/dates');

const budget = (categoryId, amount, name, type = 'EXPENSE') => ({
  categoryId,
  amount,
  category: { name, type },
});

test('status muda em 80% e acima de 100% do limite', () => {
  assert.equal(budgetStatus(500, 0), 'ok');
  assert.equal(budgetStatus(500, 399.99), 'ok');
  assert.equal(budgetStatus(500, 400), 'warning');
  assert.equal(budgetStatus(500, 500), 'warning');
  assert.equal(budgetStatus(500, 500.01), 'over');
});

test('projeção só aparece a partir do 5º dia do mês', () => {
  assert.equal(projectSpending(300, { year: 2026, monthIndex: 11, dayOfMonth: 1 }), null);
  // dezembro tem 31 dias: R$ 100 em 10 dias -> R$ 310 no mês
  assert.equal(projectSpending(100, { year: 2026, monthIndex: 11, dayOfMonth: 10 }), 310);
});

test('relatório calcula quanto falta e ordena pelo mais perto de estourar', () => {
  const report = buildBudgetReport(
    [budget('a', '800.00', 'Alimentação'), budget('t', 200, 'Transporte'), budget('l', 150, 'Lazer')],
    { a: 680, t: 250.5 },
  );

  assert.deepEqual(
    report.items.map((i) => [i.categoryName, i.status]),
    [
      ['Transporte', 'over'],
      ['Alimentação', 'warning'],
      ['Lazer', 'ok'],
    ],
  );
  const food = report.items.find((i) => i.categoryId === 'a');
  assert.equal(food.remaining, 120);
  assert.equal(food.percent, 85);
  assert.equal(report.items.find((i) => i.categoryId === 't').remaining, -50.5);
  assert.deepEqual(report.totals, {
    limit: 1150,
    spent: 930.5,
    remaining: 219.5,
    percent: 80.91,
    status: 'warning',
    overCount: 1,
    warningCount: 1,
  });
});

test('orçamento de categoria que virou receita é ignorado', () => {
  const report = buildBudgetReport([budget('s', 100, 'Salário', 'INCOME')], { s: 50 });
  assert.equal(report.items.length, 0);
  assert.equal(report.totals.percent, 0);
});

test('avisa quando o ritmo atual vai estourar o limite', () => {
  const report = buildBudgetReport([budget('a', 600, 'Alimentação')], { a: 300 }, {
    year: 2026,
    monthIndex: 11,
    dayOfMonth: 10,
  });
  assert.equal(report.items[0].status, 'ok');
  assert.equal(report.items[0].projected, 930);
  assert.equal(report.items[0].projectedOver, true);
});

test('"hoje" segue o fuso do Brasil, não o relógio UTC', () => {
  // 16/12 às 23h30 em Brasília = 17/12 02:30 UTC
  const now = new Date('2026-12-17T02:30:00Z');
  assert.equal(todayInAppZone(now, 'America/Sao_Paulo').toISOString(), '2026-12-16T00:00:00.000Z');
  assert.equal(todayInAppZone(now, 'UTC').toISOString(), '2026-12-17T00:00:00.000Z');
  assert.equal(monthKeyOf(new Date('2026-12-01T00:00:00Z')), '2026-12');
  assert.equal(daysBetween(new Date('2026-12-30T00:00:00Z'), new Date('2027-01-02T00:00:00Z')), 3);
});
