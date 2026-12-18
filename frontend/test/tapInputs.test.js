import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  spokenText,
  descriptionSuggestions,
  categoryPresets,
  billPresets,
  limitSuggestions,
  displayAmount,
  MONTH_DAYS,
} from '../src/lib/tapInputs.js';

test('frase falada vira texto de campo limpo', () => {
  assert.equal(spokenText('  netflix   da família. '), 'Netflix da família');
  assert.equal(spokenText('academia!'), 'Academia');
  assert.equal(spokenText('iFood'), 'iFood');
  assert.equal(spokenText('uber eats'), 'Uber eats');
  assert.equal(spokenText('   '), '');
  assert.equal(spokenText(null), '');
  assert.equal(spokenText('abcdefghij', 5), 'Abcde');
});

test('sugere as descrições mais usadas da categoria, sem repetir nem o nome dela', () => {
  const transactions = [
    { description: 'Padaria', categoryId: 'a' },
    { description: 'mercado do mês', categoryId: 'a' },
    { description: 'Mercado do mês', categoryId: 'a' },
    { description: 'Alimentação', categoryId: 'a' },
    { description: 'Uber', category: { id: 'b' } },
  ];
  assert.deepEqual(descriptionSuggestions(transactions, { categoryId: 'a', exclude: ['Alimentação'] }), [
    'Mercado do mês',
    'Padaria',
  ]);
  assert.deepEqual(descriptionSuggestions(transactions, { categoryId: 'b' }), ['Uber']);
  assert.equal(descriptionSuggestions(transactions, { limit: 2 }).length, 2);
});

test('nomes prontos de categoria escondem os que a pessoa já tem', () => {
  const mine = [{ name: 'Educacao' }, { name: 'pets' }];
  const presets = categoryPresets('EXPENSE', mine);
  assert.ok(!presets.includes('Educação'));
  assert.ok(!presets.includes('Pets'));
  assert.ok(presets.includes('Viagem'));
  assert.ok(categoryPresets('INCOME').includes('Freelance'));
});

test('contas prontas escondem as já cadastradas', () => {
  const presets = billPresets([{ description: 'aluguel' }]);
  assert.ok(!presets.includes('Aluguel'));
  assert.equal(presets[0], 'Condomínio');
});

test('limites prontos: redondos, o gasto arredondado e sem o limite atual', () => {
  assert.deepEqual(limitSuggestions(null), [100, 200, 300, 500, 800, 1000, 1500, 2000]);
  const values = limitSuggestions({ spent: 612.4, limit: 500 });
  assert.ok(values.includes(650));
  assert.ok(!values.includes(500));
  assert.deepEqual([...values].sort((a, b) => a - b), values);
});

test('valor do teclado com separador de milhar e os 31 dias', () => {
  assert.equal(displayAmount(''), '0');
  assert.equal(displayAmount('1234,5'), '1.234,5');
  assert.equal(MONTH_DAYS.length, 31);
  assert.equal(MONTH_DAYS[30], 31);
});
