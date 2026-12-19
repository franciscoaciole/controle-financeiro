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

// QA dez/2026: pagamento do mês seguinte antecipado para o mês atual (dia 1 caindo
// no fim de semana) fazia o ciclo ficar sem fim no último dia útil e a tela Hoje quebrava.
test('dia 1 antecipado para o mês atual: o ciclo continua até o pagamento seguinte', () => {
  // 1/2/2026 é domingo: o pagamento vem na sexta 30/1
  const c = payCycle({ mode: 'FIXED', day1: 1, shiftWeekend: true }, '2026-01-30');
  assert.equal(c.start, '2026-01-30');
  assert.equal(c.isPayday, true);
  assert.equal(c.end, '2026-02-27'); // 1/3/2026 é domingo: vem na sexta 27/2
});

test('nenhum dia de 2026 a 2030 fica sem ciclo, em todos os jeitos de receber', () => {
  const pays = [{ mode: 'MONTH' }];
  for (let d = 1; d <= 31; d += 1) {
    pays.push({ mode: 'FIXED', day1: d, shiftWeekend: true }, { mode: 'FIXED', day1: d, shiftWeekend: false });
    for (let e = d + 1; e <= 31; e += 5) pays.push({ mode: 'TWICE', day1: d, day2: e, shiftWeekend: true });
  }
  for (let n = 1; n <= 10; n += 1) pays.push({ mode: 'BUSINESS', day1: n });
  for (let t = Date.UTC(2026, 0, 1); t < Date.UTC(2031, 0, 1); t += 86400000) {
    const today = new Date(t).toISOString().slice(0, 10);
    for (const pay of pays) {
      const c = payCycle(pay, today);
      assert.ok(c.start <= today && c.end > today && c.daysLeft >= 1, `${JSON.stringify(pay)} em ${today}`);
    }
  }
});
