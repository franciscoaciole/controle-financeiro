const test = require('node:test');
const assert = require('node:assert/strict');
const { parseProfile, avatarProblem, parseGoal, parseDeposit } = require('../src/lib/profile');

test('apelido: limpa espaços, aceita acento e recusa símbolo', () => {
  assert.deepEqual(parseProfile({ nickname: '  Zé   Maria ' }).data, { nickname: 'Zé Maria' });
  assert.deepEqual(parseProfile({ nickname: '' }).data, { nickname: null });
  assert.ok(parseProfile({ nickname: 'a<b' }).error);
  assert.ok(parseProfile({ nickname: 42 }).error);
  assert.ok(parseProfile({}).error);
});

test('pagamento: cada forma guarda só os dias que usa', () => {
  assert.deepEqual(parseProfile({ pay: { mode: 'FIXED', day1: 5 } }).data, {
    payMode: 'FIXED', payDay1: 5, payDay2: null, payShiftWeekend: true,
  });
  assert.deepEqual(parseProfile({ pay: { mode: 'BUSINESS', day1: 5, day2: 9, shiftWeekend: false } }).data, {
    payMode: 'BUSINESS', payDay1: 5, payDay2: null, payShiftWeekend: true,
  });
  assert.deepEqual(parseProfile({ pay: { mode: 'MONTH', day1: 3 } }).data.payDay1, null);
  assert.ok(parseProfile({ pay: { mode: 'TWICE', day1: 5 } }).error);
  assert.ok(parseProfile({ pay: { mode: 'FIXED', day1: 5.5 } }).error);
  assert.ok(parseProfile({ pay: { mode: 'FIXED', day1: 5, shiftWeekend: 'sim' } }).error);
});

test('foto: confere os bytes do começo do arquivo', () => {
  const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP'), Buffer.alloc(8)]);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(20)]);
  assert.equal(avatarProblem(webp, 'image/webp'), null);
  assert.equal(avatarProblem(jpeg, 'image/jpeg'), null);
  assert.ok(avatarProblem(jpeg, 'image/webp'));
  assert.ok(avatarProblem(Buffer.from('<svg onload=x>aaaaaaaa'), 'image/jpeg'));
  assert.ok(avatarProblem(Buffer.concat([webp, Buffer.alloc(81 * 1024)]), 'image/webp'));
});

test('meta: nome, ícone e cor da lista, valor positivo', () => {
  const ok = parseGoal({ name: ' Viagem ', icon: 'viagem', color: 'lime', target: '1500.50', deadline: '2027-06-30' });
  assert.equal(ok.data.name, 'Viagem');
  assert.equal(ok.data.target, 1500.5);
  assert.ok(ok.data.deadline instanceof Date);
  assert.ok(parseGoal({ name: 'X', icon: 'viagem', color: 'lime', target: -5 }).error);
  assert.deepEqual(parseGoal({ deadline: null }, true).data, { deadline: null });
  assert.ok(parseGoal({}, true).error);
});

test('guardar: aceita tirar (negativo), recusa zero', () => {
  const today = new Date('2026-12-18T00:00:00Z');
  assert.deepEqual(parseDeposit({ amount: 20.005 }, today).data, { amount: 20.01, date: today });
  assert.equal(parseDeposit({ amount: -15 }, today).data.amount, -15);
  assert.ok(parseDeposit({ amount: 0 }, today).error);
  assert.ok(parseDeposit({ amount: 'abc' }, today).error);
  assert.ok(parseDeposit({ amount: 10, date: '2026-13-01' }, today).error);
});

test('guardar: valor só como número de verdade (sem 1e3, 0x10 ou true)', () => {
  const today = new Date('2026-12-18T00:00:00Z');
  for (const amount of ['1e3', '0x10', true, '', ' ', null, [], {}, 'Infinity', '-0x10', '1,5']) {
    assert.ok(parseDeposit({ amount }, today).error, JSON.stringify(amount));
  }
  assert.equal(parseDeposit({ amount: '12.5' }, today).data.amount, 12.5);
  assert.equal(parseDeposit({ amount: '-12.5' }, today).data.amount, -12.5);
});
