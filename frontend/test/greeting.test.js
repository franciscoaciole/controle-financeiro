import { test } from 'node:test';
import assert from 'node:assert/strict';
import { greetingFor, displayName, initialsOf, nicknameSuggestions } from '../src/lib/greeting.js';

test('saudação pela hora do dia', () => {
  assert.equal(greetingFor(5), 'Bom dia');
  assert.equal(greetingFor(11), 'Bom dia');
  assert.equal(greetingFor(12), 'Boa tarde');
  assert.equal(greetingFor(17), 'Boa tarde');
  assert.equal(greetingFor(18), 'Boa noite');
  assert.equal(greetingFor(2), 'Boa noite');
});

test('nome na tela: apelido primeiro, senão o primeiro nome', () => {
  assert.equal(displayName({ nickname: 'Chico' }, { name: 'Francisco Aciole' }), 'Chico');
  assert.equal(displayName({ nickname: null }, { name: '  francisco aciole ' }), 'Francisco');
  assert.equal(displayName(null, { name: 'Ana' }), 'Ana');
  assert.equal(displayName(null, null), '');
});

test('iniciais do avatar', () => {
  assert.equal(initialsOf('Francisco Aciole dos Santos'), 'FS');
  assert.equal(initialsOf('Chico'), 'C');
  assert.equal(initialsOf('élio'), 'É');
  assert.equal(initialsOf(''), '?');
});

test('sugestões de apelido a partir do nome', () => {
  assert.deepEqual(nicknameSuggestions('Francisco Aciole dos Santos'), ['Francisco', 'Francisco A.']);
  assert.deepEqual(nicknameSuggestions('Ana'), ['Ana']);
  assert.deepEqual(nicknameSuggestions(''), []);
});
