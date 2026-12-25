// Voz em inglês e espanhol: a frase vira o formato português que o app entende
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPortugueseSpeech } from '../src/lib/speechLanguages.js';
import { entryFromSpeech } from '../src/lib/quickAdd.js';

const now = new Date(2026, 11, 20); // 20/12/2026
const categories = [
  { id: 'food', name: 'Food', type: 'EXPENSE' },
  { id: 'transport', name: 'Transporte', type: 'EXPENSE' },
  { id: 'salary', name: 'Salario', type: 'INCOME' },
  { id: 'rent', name: 'Housing', type: 'EXPENSE' },
];

test('inglês: números por extenso, dinheiro e datas', () => {
  assert.equal(toPortugueseSpeech('Spent twenty-five dollars at the market yesterday', 'en'), 'gastei 25 reais at the market ontem');
  assert.equal(toPortugueseSpeech('one hundred twenty five bucks', 'en'), '125 reais');
  assert.equal(toPortugueseSpeech('lunch 25 dollars and 90 cents', 'en'), 'lunch 25,90 reais');
  assert.equal(toPortugueseSpeech('coffee $4.50 on the 3rd', 'en'), 'coffee r$ 4,50 dia 3');
  assert.equal(toPortugueseSpeech('rent 1,250.50', 'en'), 'rent 1250,50');
  assert.equal(toPortugueseSpeech('a pizza 30', 'en'), 'a pizza 30');
  assert.equal(toPortugueseSpeech('two thousand five hundred', 'en'), '2500');
});

test('espanhol: números por extenso, dinheiro e datas', () => {
  assert.equal(toPortugueseSpeech('Gasté veinticinco reales en el súper ayer', 'es'), 'gastei 25 reais en el súper ontem');
  assert.equal(toPortugueseSpeech('treinta y cinco con noventa', 'es'), '35,90 reais');
  assert.equal(toPortugueseSpeech('ciento veinte pesos el día 10', 'es'), '120 reais dia 10');
  assert.equal(toPortugueseSpeech('una pizza 30', 'es'), 'una pizza 30');
  assert.equal(toPortugueseSpeech('dos mil quinientos', 'es'), '2500');
  assert.equal(toPortugueseSpeech('recibí sueldo tres mil', 'es'), 'recebi sueldo 3000');
});

test('inglês: registro completo com categoria', () => {
  const r = entryFromSpeech('spent twenty five at the supermarket yesterday', categories, now, [], 'en');
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 25);
  assert.equal(r.entry.description, 'Supermarket');
  assert.equal(r.entry.date, '2026-12-19');
  assert.equal(r.entry.categoryId, 'food');
  assert.equal(r.entry.type, 'EXPENSE');
});

test('inglês: receita e só o valor', () => {
  const r = entryFromSpeech('received salary 3000', categories, now, [], 'en');
  assert.equal(r.ok, true);
  assert.equal(r.entry.type, 'INCOME');
  assert.equal(r.entry.categoryId, 'salary');
  const v = entryFromSpeech('spent 30', categories, now, [], 'en');
  assert.equal(v.ok, true);
  assert.equal(v.entry.amount, 30);
  assert.equal(v.entry.description, '');
});

test('espanhol: registro completo e falta do valor', () => {
  const r = entryFromSpeech('pagué el alquiler mil doscientos el día 5', categories, now, [], 'es');
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 1200);
  assert.equal(r.entry.description, 'Alquiler');
  assert.equal(r.entry.date, '2026-12-05');
  assert.equal(r.entry.categoryId, 'rent');
  const p = entryFromSpeech('almuerzo en el restaurante', categories, now, [], 'es');
  assert.equal(p.ok, false);
  assert.equal(p.missing, 'amount');
  assert.equal(p.partial.description, 'Almuerzo en el restaurante');
  assert.equal(p.partial.categoryId, 'food');
});

test('português continua igual', () => {
  const r = entryFromSpeech('gastei vinte e cinco no mercado ontem', [{ id: 'm', name: 'Alimentação', type: 'EXPENSE' }], now, [], 'pt');
  assert.equal(r.entry.amount, 25);
  assert.equal(r.entry.description, 'Mercado');
});
