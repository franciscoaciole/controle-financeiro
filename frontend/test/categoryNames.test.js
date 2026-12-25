// Categorias padrão: a tela traduz, a conta guarda o nome em português
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CATEGORY_NAMES,
  categoryLabel,
  storedCategoryName,
  translateCategoryNames,
} from '../src/lib/categoryNames.js';

test('as categorias padrão são as mesmas que o servidor cria para conta nova', async () => {
  const { default: server } = await import('../../backend/src/lib/defaultCategories.js');
  assert.deepEqual([...DEFAULT_CATEGORY_NAMES].sort(), server.map((c) => c.name).sort());
});

test('em português, nada muda; nome criado pela pessoa fica como está', () => {
  assert.equal(categoryLabel('Alimentação'), 'Alimentação');
  assert.equal(categoryLabel('Pet'), 'Pet');
  assert.equal(storedCategoryName('Alimentação'), 'Alimentação');
  assert.equal(storedCategoryName('Pet'), 'Pet');
});

test('só mexe em nome de categoria, nunca no nome da pessoa ou de uma meta', () => {
  const data = {
    user: { name: 'Lazer' },
    goals: [{ name: 'Saúde' }],
    categoryList: [{ id: '1', name: 'Pet', type: 'EXPENSE' }],
    items: [{ categoryName: 'Pet' }],
  };
  const before = JSON.stringify(data);
  translateCategoryNames(data);
  assert.equal(JSON.stringify(data), before);
  assert.equal(translateCategoryNames(null), null);
  assert.equal(translateCategoryNames('texto'), 'texto');
});
