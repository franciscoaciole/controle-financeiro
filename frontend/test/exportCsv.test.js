import test from 'node:test';
import assert from 'node:assert/strict';
import { transactionsToCsv } from '../src/lib/exportCsv.js';

test('CSV com BOM, ";" e mais recente primeiro', () => {
  const csv = transactionsToCsv([
    { date: '2026-12-01T00:00:00.000Z', description: 'Salário', amount: '3000', category: { name: 'Salário', type: 'INCOME' } },
    { date: '2026-12-10T00:00:00.000Z', description: 'Mercado; feira', amount: '120.5', category: { name: 'Mercado', type: 'EXPENSE' } },
  ]);
  assert.ok(csv.startsWith('﻿'));
  const lines = csv.slice(1).split('\r\n');
  assert.equal(lines[0], 'Data;Descrição;Categoria;Tipo;Valor');
  assert.equal(lines[1], '2026-12-10;"Mercado; feira";Mercado;Saída;-120,50');
  assert.equal(lines[2], '2026-12-01;Salário;Salário;Entrada;3000,00');
});
