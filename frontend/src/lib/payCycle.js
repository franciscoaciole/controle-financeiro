// Ciclo do pagamento: o "pode gastar hoje" conta até o próximo salário,
// não só até o fim do mês. Funções puras, com datas em texto AAAA-MM-DD
// (sem fuso: o dia é o do calendário de quem usa).
//
// Formas de receber (pay.mode):
//   MONTH    sem dia fixo (autônomo, bolsa que varia): mês do calendário, como antes
//   FIXED    todo mês no mesmo dia (day1)
//   TWICE    duas vezes no mês (day1 e day2, ex.: adiantamento no 20 e salário no 5)
//   BUSINESS no N-ésimo dia útil (day1 = N, ex.: 5º dia útil da CLT)
// shiftWeekend: pagamento que cai em sábado, domingo ou feriado vem no dia útil antes.

import { t, locale, getLang } from '../i18n/idioma.js';

export const PAY_MODES = ['MONTH', 'FIXED', 'TWICE', 'BUSINESS'];

// Receita que entra até 3 dias antes do pagamento já é do ciclo seguinte:
// salário que cai adiantado não infla o fim do ciclo que está acabando
export const EARLY_INCOME_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

// Feriados nacionais de data fixa (Lei 662/49, 6.802/80 e 14.759/23).
// Carnaval e Corpus Christi são ponto facultativo, então contam como dia útil.
const FIXED_HOLIDAYS = new Set(['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25']);

const toDate = (key) => new Date(`${key}T00:00:00Z`);
const toKey = (d) => d.toISOString().slice(0, 10);
const addDays = (key, n) => toKey(new Date(toDate(key).getTime() + n * DAY_MS));
const daysBetween = (from, to) => Math.round((toDate(to) - toDate(from)) / DAY_MS);
const lastDayOf = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
const keyOf = (year, month, day) =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

// Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher); a Sexta-feira Santa é 2 dias antes
function easter(year) {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return keyOf(year, month, day);
}

export function isBusinessDay(key) {
  const weekday = toDate(key).getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  if (FIXED_HOLIDAYS.has(key.slice(5))) return false;
  return key !== addDays(easter(Number(key.slice(0, 4))), -2);
}

// N-ésimo dia útil do mês (month de 1 a 12)
export function nthBusinessDay(year, month, n) {
  let count = 0;
  for (let day = 1; day <= lastDayOf(year, month); day += 1) {
    const key = keyOf(year, month, day);
    if (isBusinessDay(key) && ++count === n) return key;
  }
  return keyOf(year, month, lastDayOf(year, month));
}

// Dia que cai em fim de semana ou feriado volta para o dia útil anterior
function previousBusinessDay(key) {
  let k = key;
  while (!isBusinessDay(k)) k = addDays(k, -1);
  return k;
}

const validDay = (d) => Number.isInteger(d) && d >= 1 && d <= 31;

// Configuração completa? Sem o dia, o app volta a contar pelo mês
export function normalizePay(pay) {
  const mode = pay?.mode;
  if (mode === 'FIXED' && validDay(pay.day1)) return { mode, day1: pay.day1, shiftWeekend: pay.shiftWeekend !== false };
  if (mode === 'TWICE' && validDay(pay.day1) && validDay(pay.day2) && pay.day1 !== pay.day2) {
    return { mode, day1: pay.day1, day2: pay.day2, shiftWeekend: pay.shiftWeekend !== false };
  }
  if (mode === 'BUSINESS' && Number.isInteger(pay.day1) && pay.day1 >= 1 && pay.day1 <= 10) {
    return { mode, day1: pay.day1 };
  }
  return { mode: 'MONTH' };
}

// Datas de pagamento de um mês (month de 1 a 12), já ajustadas e em ordem
export function paydaysOf(payIn, year, month) {
  const pay = normalizePay(payIn);
  if (pay.mode === 'MONTH') return [keyOf(year, month, 1)];
  if (pay.mode === 'BUSINESS') return [nthBusinessDay(year, month, pay.day1)];
  const days = pay.mode === 'TWICE' ? [pay.day1, pay.day2] : [pay.day1];
  return days
    .map((d) => keyOf(year, month, Math.min(d, lastDayOf(year, month))))
    .map((k) => (pay.shiftWeekend ? previousBusinessDay(k) : k))
    .sort();
}

// O ciclo de hoje: começa no último pagamento (contando hoje) e vai até a
// véspera do próximo. end é o dia do próximo pagamento (fora do ciclo).
export function payCycle(payIn, today) {
  const pay = normalizePay(payIn);
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));

  // Mês anterior, este e o próximo cobrem qualquer ciclo (um pagamento ajustado
  // pode cair no mês de antes, ex.: dia 1º no domingo vira sexta, dia 30)
  const candidates = [];
  // Até 2 meses à frente: o pagamento do mês seguinte pode ser antecipado para
  // dentro deste (dia 1 no fim de semana); aí o próximo de verdade é o do outro mês.
  for (let delta = -1; delta <= 2; delta += 1) {
    const ref = new Date(Date.UTC(year, month - 1 + delta, 1));
    candidates.push(...paydaysOf(pay, ref.getUTCFullYear(), ref.getUTCMonth() + 1));
  }
  candidates.sort();
  const start = candidates.filter((k) => k <= today).pop();
  const end = candidates.find((k) => k > today);

  const shift = pay.mode === 'MONTH' ? 0 : EARLY_INCOME_DAYS;
  return {
    mode: pay.mode,
    start,
    end,
    daysLeft: daysBetween(today, end),
    isPayday: start === today && pay.mode !== 'MONTH',
    incomeFrom: addDays(start, -shift),
    incomeUntil: addDays(end, -shift),
    // última data que a tela busca: o fim do ciclo (gasto lançado pra frente também conta)
    lastDay: addDays(end, -1),
  };
}

// "amanhã" ou "ter, 5 de jan" (em inglês "Tue, Jan 5", em espanhol "mar, 5 ene")
export function nextPaydayLabel(cycle, today) {
  if (daysBetween(today, cycle.end) === 1) return t('amanhã');
  const d = toDate(cycle.end);
  if (getLang() !== 'pt') {
    return d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  }
  return `${WEEKDAYS[d.getUTCDay()]}, ${d.getUTCDate()} de ${MONTHS[d.getUTCMonth()]}`;
}

// "dia 5", "dias 5 e 20", "5º dia útil": como a pessoa recebe, em poucas palavras
export function payModeLabel(payIn) {
  const pay = normalizePay(payIn);
  if (pay.mode === 'FIXED') return t('Todo dia {dia}', { dia: pay.day1 });
  if (pay.mode === 'TWICE') {
    const [a, b] = [pay.day1, pay.day2].sort((x, y) => x - y);
    return t('Dias {a} e {b}', { a, b });
  }
  if (pay.mode === 'BUSINESS') return t('{n}º dia útil', { n: pay.day1 });
  return t('Varia (conta pelo mês)');
}

export { addDays as addDaysToKey };
