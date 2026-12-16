import test from 'node:test';
import assert from 'node:assert/strict';
import {
  barWidth,
  budgetMessage,
  projectionMessage,
  mergeBudgets,
  budgetRisk,
  budgetNote,
  projectedWidth,
  riskCounts,
} from '../src/lib/budget.js';

const nbsp = (s) => s.replace(/\u00a0/g, ' ');

test('a barra fica entre 0% e 100%', () => {
  assert.equal(barWidth(-3), 0);
  assert.equal(barWidth(NaN), 0);
  assert.equal(barWidth(42.5), 42.5);
  assert.equal(barWidth(168), 100);
});

test('mensagem diz quanto falta ou quanto passou', () => {
  assert.equal(nbsp(budgetMessage({ remaining: 120 })), 'Faltam R$ 120,00');
  assert.equal(budgetMessage({ remaining: 0 }), 'Limite atingido');
  assert.equal(nbsp(budgetMessage({ remaining: -50.5 })), 'Passou R$ 50,50');
});

test('projeção só aparece quando o ritmo vai estourar', () => {
  assert.equal(projectionMessage({ projectedOver: false, projected: 900 }), null);
  assert.equal(
    nbsp(projectionMessage({ projectedOver: true, projected: 930 })),
    'No ritmo atual, fecha o mês em R$ 930,00',
  );
});

test('junta categorias de despesa com os limites, mais apertado primeiro', () => {
  const categories = [
    { id: 's', name: 'Salário', type: 'INCOME' },
    { id: 'l', name: 'Lazer', type: 'EXPENSE' },
    { id: 'a', name: 'Alimentação', type: 'EXPENSE' },
    { id: 't', name: 'Transporte', type: 'EXPENSE' },
    { id: 'm', name: 'Moradia', type: 'EXPENSE' },
  ];
  const report = {
    items: [
      { categoryId: 'a', percent: 40 },
      { categoryId: 't', percent: 95 },
    ],
  };
  assert.deepEqual(
    mergeBudgets(categories, report).map((r) => r.category.id),
    ['t', 'a', 'l', 'm'],
  );
  assert.equal(mergeBudgets(categories, null).length, 4);
});

test('risco: passou, vai passar, perto e tranquilo', () => {
  assert.equal(budgetRisk({ remaining: -3.6, status: 'over' }), 'over');
  assert.equal(budgetRisk({ remaining: 470, status: 'ok', projectedOver: true }), 'soon');
  assert.equal(budgetRisk({ remaining: 15, status: 'warning' }), 'tight');
  assert.equal(budgetRisk({ remaining: 0, status: 'warning' }), 'tight');
  assert.equal(budgetRisk({ remaining: 198, status: 'ok' }), 'calm');
});

test('um aviso só por categoria', () => {
  assert.deepEqual(budgetNote({ remaining: -3.6, status: 'over' }), { risk: 'over', lead: 'Passou', amount: 3.6 });
  assert.deepEqual(
    budgetNote({ remaining: 470.57, limit: 1000, projected: 1025.77, projectedOver: true, status: 'ok' }),
    { risk: 'soon', lead: 'Vai passar', amount: 25.769999999999982 },
  );
  assert.deepEqual(budgetNote({ remaining: 0, status: 'warning' }), { risk: 'tight', lead: 'Limite atingido', amount: null });
  assert.deepEqual(budgetNote({ remaining: 198.38, status: 'ok' }), { risk: 'calm', lead: 'Faltam', amount: 198.38 });
});

test('o tracejado vai até a previsão, sem passar de 100%', () => {
  assert.equal(projectedWidth({ limit: 1000, projected: 500 }), 50);
  assert.equal(projectedWidth({ limit: 1000, projected: 1300 }), 100);
  assert.equal(projectedWidth({ limit: 1000, projected: null }), null);
  assert.equal(projectedWidth({ limit: 0, projected: 10 }), null);
});

test('conta quantas passaram e quantas vão passar', () => {
  assert.deepEqual(
    riskCounts([
      { remaining: -1, status: 'over' },
      { remaining: 10, projectedOver: true },
      { remaining: 10, projectedOver: true },
      { remaining: 100, status: 'ok' },
    ]),
    { over: 1, soon: 2 },
  );
});

test('ordena pelo risco antes do percentual', () => {
  const categories = ['e', 't', 'a', 'l'].map((id) => ({ id, name: id, type: 'EXPENSE' }));
  const report = {
    items: [
      { categoryId: 'l', percent: 20, remaining: 198, status: 'ok' },
      { categoryId: 'a', percent: 52, remaining: 470, status: 'ok', projectedOver: true },
      { categoryId: 't', percent: 54, remaining: 190, status: 'ok' },
      { categoryId: 'e', percent: 103, remaining: -3.6, status: 'over' },
    ],
  };
  assert.deepEqual(mergeBudgets(categories, report).map((r) => r.category.id), ['e', 'a', 't', 'l']);
});
