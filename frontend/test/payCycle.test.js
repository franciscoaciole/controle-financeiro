import { test } from 'node:test';
import assert from 'node:assert/strict';
import { payCycle, isBusinessDay, nthBusinessDay, paydaysOf, nextPaydayLabel } from '../src/lib/payCycle.js';

// 16/12/2026 é quarta. 05/12 cai no sábado, 20/12 no domingo.
const TODAY = '2026-12-16';

test('sem dia fixo: conta o mês do calendário, como sempre foi', () => {
  const c = payCycle({ mode: 'MONTH' }, TODAY);
  assert.equal(c.start, '2026-12-01');
  assert.equal(c.end, '2027-01-01');
  assert.equal(c.daysLeft, 16);
  assert.equal(c.incomeFrom, '2026-12-01');
  assert.equal(c.incomeUntil, '2027-01-01');
});

test('sem configuração nenhuma também cai no mês', () => {
  assert.equal(payCycle(null, TODAY).start, '2026-12-01');
  assert.equal(payCycle({ mode: 'FIXED' }, TODAY).mode, 'MONTH'); // dia faltando
});

test('dia fixo: do último pagamento até a véspera do próximo', () => {
  const c = payCycle({ mode: 'FIXED', day1: 5, shiftWeekend: false }, TODAY);
  assert.equal(c.start, '2026-12-05');
  assert.equal(c.end, '2027-01-05');
  assert.equal(c.daysLeft, 20);
  assert.equal(c.isPayday, false);
});

test('pagamento no sábado cai na sexta antes', () => {
  const c = payCycle({ mode: 'FIXED', day1: 5, shiftWeekend: true }, TODAY);
  assert.equal(c.start, '2026-12-04');
  assert.equal(c.end, '2027-01-05');
});

test('pagamento no feriado cai no dia útil antes (20/11 de 2026 é sexta e feriado)', () => {
  const c = payCycle({ mode: 'FIXED', day1: 20, shiftWeekend: true }, '2026-11-19');
  assert.equal(c.start, '2026-11-19');
  assert.equal(c.isPayday, true);
});

test('dia 31 em fevereiro vira o último dia do mês', () => {
  const c = payCycle({ mode: 'FIXED', day1: 31, shiftWeekend: false }, '2027-02-15');
  assert.equal(c.start, '2027-01-31');
  assert.equal(c.end, '2027-02-28');
  assert.equal(c.daysLeft, 13);
});

test('duas vezes no mês: conta até a próxima das duas datas', () => {
  const c = payCycle({ mode: 'TWICE', day1: 20, day2: 5, shiftWeekend: true }, TODAY);
  assert.equal(c.start, '2026-12-04');
  assert.equal(c.end, '2026-12-18'); // 20/12 é domingo
  assert.equal(c.daysLeft, 2);
});

test('5º dia útil: pula fim de semana e feriado', () => {
  assert.equal(nthBusinessDay(2026, 12, 5), '2026-12-07');
  assert.equal(nthBusinessDay(2027, 1, 5), '2027-01-08'); // 01/01 é feriado
  const c = payCycle({ mode: 'BUSINESS', day1: 5 }, TODAY);
  assert.equal(c.start, '2026-12-07');
  assert.equal(c.end, '2027-01-08');
  assert.equal(c.daysLeft, 23);
});

test('feriados nacionais e Sexta-feira Santa não são dia útil', () => {
  assert.equal(isBusinessDay('2027-03-26'), false); // Sexta-feira Santa
  assert.equal(isBusinessDay('2027-04-21'), false); // Tiradentes
  assert.equal(isBusinessDay('2026-12-16'), true);
  assert.equal(isBusinessDay('2026-12-19'), false); // sábado
});

test('na véspera do pagamento sobra só hoje', () => {
  const c = payCycle({ mode: 'FIXED', day1: 5, shiftWeekend: false }, '2027-01-04');
  assert.equal(c.daysLeft, 1);
  assert.equal(c.end, '2027-01-05');
});

test('receita lançada até 3 dias antes do pagamento conta no ciclo seguinte', () => {
  const c = payCycle({ mode: 'FIXED', day1: 5, shiftWeekend: false }, TODAY);
  assert.equal(c.incomeFrom, '2026-12-02');
  assert.equal(c.incomeUntil, '2027-01-02');
});

test('paydaysOf devolve as datas do mês já ajustadas e em ordem', () => {
  assert.deepEqual(paydaysOf({ mode: 'TWICE', day1: 20, day2: 5, shiftWeekend: true }, 2026, 12), ['2026-12-04', '2026-12-18']);
});

test('frase do próximo pagamento', () => {
  const c = payCycle({ mode: 'FIXED', day1: 5, shiftWeekend: false }, TODAY);
  assert.equal(nextPaydayLabel(c, TODAY), 'ter, 5 de jan');
  const eve = payCycle({ mode: 'FIXED', day1: 5, shiftWeekend: false }, '2027-01-04');
  assert.equal(nextPaydayLabel(eve, '2027-01-04'), 'amanhã');
});
