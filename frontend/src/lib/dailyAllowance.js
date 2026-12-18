// "Pode gastar hoje": quanto a pessoa ainda pode gastar hoje sem apertar o mês.
// Função pura: recebe as transações, o total de contas fixas que ainda vão
// vencer neste mês e o dia de hoje (AAAA-MM-DD, pelo relógio de quem usa).
//
// Conta (só com o dinheiro que entrou no mês, não com o saldo total, para
// a reserva guardada não parecer dinheiro livre):
//   sobra do mês = receitas do mês - despesas do mês (fora as de hoje) - contas a pagar
//   por dia      = sobra do mês / dias que faltam (contando hoje)
//   pode hoje    = por dia - o que já saiu hoje
//
// Com o ciclo do pagamento (lib/payCycle.js), "mês" vira "até o próximo
// pagamento": receitas da janela do ciclo, gastos desde o começo dele, e os
// dias contam até a véspera do próximo salário. Sem ciclo, conta pelo mês.
// O que a pessoa guardou na meta (saved) sai da sobra como se tivesse gasto.

// Abaixo de 20% do valor do dia, o cartão fica amarelo
export const WARNING_SHARE = 0.2;

const round2 = (n) => Math.round(n * 100) / 100;

// Transações são gravadas como dia de calendário em UTC
function dayOf(dateValue) {
  const d = new Date(dateValue);
  return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10);
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function monthWindow(today) {
  const [year, month, day] = today.split('-').map(Number);
  const monthKey = today.slice(0, 7);
  const last = `${monthKey}-${String(daysInMonth(year, month)).padStart(2, '0')}`;
  return {
    daysLeft: daysInMonth(year, month) - day + 1,
    isIncome: (key) => key.slice(0, 7) === monthKey,
    isSpend: (key) => key.slice(0, 7) === monthKey && key <= last,
  };
}

function cycleWindow(cycle, today) {
  const daysLeft = Math.round((Date.parse(cycle.end) - Date.parse(today)) / 86400000);
  return {
    daysLeft: Math.max(1, daysLeft),
    isIncome: (key) => key >= cycle.incomeFrom && key < cycle.incomeUntil,
    isSpend: (key) => key >= cycle.start && key < cycle.end,
  };
}

export function dailyAllowance({ transactions = [], pendingBills = 0, today, cycle = null, saved = 0 }) {
  const win = cycle?.start && cycle?.end ? cycleWindow(cycle, today) : monthWindow(today);
  const { daysLeft } = win;

  let income = 0;
  let spentBeforeToday = 0;
  let spentToday = 0;
  for (const t of transactions) {
    const key = dayOf(t.date);
    if (!key) continue;
    const amount = Number(t.amount) || 0;
    if (t.category?.type === 'INCOME') {
      if (win.isIncome(key)) income += amount;
      continue;
    }
    if (!win.isSpend(key)) continue;
    if (key === today) spentToday += amount;
    // despesa já lançada para um dia mais à frente do mês também já está comprometida
    else spentBeforeToday += amount;
  }

  const bills = Math.max(0, Number(pendingBills) || 0);
  const kept = Number(saved) || 0;
  const monthLeft = round2(income - spentBeforeToday - bills - kept);
  const perDay = round2(monthLeft / daysLeft);
  const leftToday = round2(perDay - spentToday);

  let status;
  if (income <= 0) status = cycle?.isPayday ? 'payday' : 'no-income';
  else if (perDay <= 0 || leftToday < 0) status = 'over';
  else if (leftToday < perDay * WARNING_SHARE) status = 'warning';
  else status = 'ok';

  return {
    status,
    income: round2(income),
    spentToday: round2(spentToday),
    pendingBills: round2(bills),
    saved: round2(kept),
    cycle: Boolean(cycle?.start && cycle?.end),
    daysLeft,
    perDay,
    leftToday,
    // o que sobra no mês depois do que já saiu hoje
    monthLeft: round2(monthLeft - spentToday),
  };
}
