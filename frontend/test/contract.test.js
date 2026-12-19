import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contracts } from '../src/services/contracts.js';
import { firstError } from '../../shared/contracts.mjs';
import { buildDemoData } from '../src/lib/demo/seed.js';
import { handleDemoRequest } from '../src/lib/demo/store.js';

// O modo demonstração responde no lugar da API. Se ele sair do contrato,
// a demo mostra uma coisa e o app de verdade outra. Estes testes travam isso.
const NOW = new Date(2026, 11, 16, 12);
const { input, response } = contracts;

function demo(db, method, url, data, params) {
  return handleDemoRequest(db, { method, url, data: data && JSON.stringify(data), params }, NOW);
}

function assertFits(schema, data, label) {
  const result = schema.safeParse(data);
  assert.ok(result.success, `${label} fora do contrato: ${result.success ? '' : firstError(result)}`);
}

test('demo: listas e resumo seguem o contrato da API', () => {
  const db = buildDemoData(NOW);
  assertFits(response.transactionList, demo(db, 'get', '/transactions').data, 'GET /transactions');
  assertFits(
    response.transactionList,
    demo(db, 'get', '/transactions', null, { month: '2026-11' }).data,
    'GET /transactions?month',
  );
  assertFits(response.summary, demo(db, 'get', '/transactions/summary').data, 'GET /summary');
  assertFits(response.categoryList, demo(db, 'get', '/categories').data, 'GET /categories');
});

test('demo: criar e editar seguem o contrato', () => {
  let db = buildDemoData(NOW);
  const cat = db.categories.find((c) => c.type === 'EXPENSE');
  let res = demo(db, 'post', '/transactions', { description: 'Feira', amount: 42.5, date: '2026-12-15', categoryId: cat.id });
  assert.equal(res.status, 201);
  assertFits(response.transaction, res.data, 'POST /transactions');
  db = res.db;
  res = demo(db, 'put', `/transactions/${res.data.id}`, { amount: 50 });
  assertFits(response.transaction, res.data, 'PUT /transactions');

  res = demo(db, 'post', '/categories', { name: 'Pets', type: 'EXPENSE' });
  assert.equal(res.status, 201);
  assertFits(response.category, res.data, 'POST /categories');
});

test('demo: erro de entrada usa a mesma frase do servidor', () => {
  const db = buildDemoData(NOW);
  const cat = db.categories.find((c) => c.type === 'EXPENSE');
  const bad = { description: 'X', amount: 0, date: '2026-12-15', categoryId: cat.id };
  const res = demo(db, 'post', '/transactions', bad);
  assert.equal(res.status, 400);
  assert.equal(res.data.error, firstError(input.transactionCreate.safeParse(bad)));
});

// QA dez/2026: o bcrypt só usa 72 bytes; acento conta 2
test('cadastro recusa senha com mais de 72 bytes, mesmo com menos de 72 letras', () => {
  const ok = input.register.safeParse({ name: 'Ana', email: 'a@b.co', password: 'Senha-Forte-123' });
  assert.equal(ok.success, true);
  const longa = input.register.safeParse({ name: 'Ana', email: 'a@b.co', password: 'ç'.repeat(40) });
  assert.equal(longa.success, false);
  assert.match(firstError(longa), /longa demais/);
});
