import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleDemoRequest } from '../src/lib/demo/store.js';

const NOW = new Date('2026-12-16T15:00:00Z');
const run = (db, method, url, data, params) => handleDemoRequest(db, { method, url, data, params }, NOW);

test('demo: perfil começa recebendo dia 5 e muda só nesta aba', () => {
  let r = run(null, 'get', '/account/profile');
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.pay, { mode: 'FIXED', day1: 5, day2: null, shiftWeekend: true });
  r = run(r.db, 'put', '/account/profile', { nickname: ' Chico ', pay: { mode: 'BUSINESS', day1: 5 } });
  assert.equal(r.data.nickname, 'Chico');
  assert.equal(r.data.pay.mode, 'BUSINESS');
  assert.equal(run(r.db, 'get', '/account/avatar').status, 404);
});

test('demo: meta de exemplo, guardar, desfazer e apagar', () => {
  let r = run(null, 'get', '/goals', undefined, { from: '2026-12-04' });
  const goal = r.data[0];
  assert.equal(goal.saved, 640);
  assert.equal(goal.savedSince, 240);
  r = run(r.db, 'post', `/goals/${goal.id}/deposits`, { amount: 50 });
  assert.equal(r.status, 201);
  assert.equal(r.data.saved, 690);
  r = run(r.db, 'delete', `/goals/${goal.id}/deposits/${r.data.id}`);
  assert.equal(r.status, 204);
  assert.equal(run(r.db, 'get', '/goals').data[0].saved, 640);
  assert.equal(run(r.db, 'post', `/goals/${goal.id}/deposits`, { amount: -9999 }).status, 400);
  r = run(r.db, 'delete', `/goals/${goal.id}`);
  assert.deepEqual(run(r.db, 'get', '/goals').data, []);
});

test('demo: desfazer um guardar que já foi tirado não deixa a meta negativa', () => {
  let r = run(null, 'get', '/goals');
  const goal = r.data[0]; // 640 guardados
  r = run(r.db, 'post', `/goals/${goal.id}/deposits`, { amount: 100 });
  const dep = r.data;
  r = run(r.db, 'post', `/goals/${goal.id}/deposits`, { amount: -700 });
  assert.equal(r.data.saved, 40);
  const undo = run(r.db, 'delete', `/goals/${goal.id}/deposits/${dep.id}`);
  assert.equal(undo.status, 409);
  assert.equal(run(r.db, 'get', '/goals').data[0].saved, 40);
});
