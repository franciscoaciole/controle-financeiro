import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalProgress, deadlineFrom, presetOf, colorOf } from '../src/lib/goals.js';

test('progresso da meta e quanto falta', () => {
  const p = goalProgress({ target: 3000, saved: 640 }, '2026-12-18');
  assert.equal(p.left, 2360);
  assert.equal(p.percent, 21);
  assert.equal(p.done, false);
  assert.equal(p.perMonth, null);
  assert.equal(goalProgress({ target: 100, saved: 120 }, '2026-12-18').done, true);
  assert.equal(goalProgress({ target: 100, saved: 120 }, '2026-12-18').percent, 100);
});

test('quanto guardar por mês até o prazo', () => {
  assert.equal(goalProgress({ target: 3000, saved: 0, deadline: '2027-06-18' }, '2026-12-18').perMonth, 500);
  // prazo menos de um mês: tudo neste mês
  assert.equal(goalProgress({ target: 300, saved: 100, deadline: '2026-12-30' }, '2026-12-18').perMonth, 200);
});

test('prazo em meses a partir de hoje, sem passar do fim do mês', () => {
  assert.equal(deadlineFrom('2026-12-18', 6), '2027-06-18');
  assert.equal(deadlineFrom('2026-11-30', 3), '2027-02-28');
  assert.equal(deadlineFrom('2026-12-18', 0), null);
});

test('ícone e cor desconhecidos caem no padrão', () => {
  assert.equal(presetOf('foguete').icon, 'outra');
  assert.equal(colorOf('roxo').key, 'lime');
});
