import test from 'node:test';
import assert from 'node:assert/strict';
import { barWidth, budgetMessage, projectionMessage, mergeBudgets } from '../src/lib/budget.js';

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
