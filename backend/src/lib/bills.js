// Regras das contas fixas. Funções puras: recebem as contas, os pagamentos
// e o dia de hoje, e devolvem quando cada conta vence e em que situação está.

const { daysInMonth, daysBetween, dayKey, todayInAppZone } = require('./dates');

// "Vence esta semana": hoje e os próximos 7 dias
const DUE_SOON_DAYS = 7;

const round2 = (n) => Math.round(n * 100) / 100;

function monthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function shiftMonth(year, monthIndex, delta) {
  const d = new Date(Date.UTC(year, monthIndex + delta, 1));
  return { year: d.getUTCFullYear(), monthIndex: d.getUTCMonth() };
}

// Dia 31 em fevereiro vira 28 (ou 29): a conta vence no último dia do mês
function dueDateFor(dueDay, year, monthIndex) {
  const day = Math.min(dueDay, daysInMonth(year, monthIndex));
  return new Date(Date.UTC(year, monthIndex, day));
}

function statusFor(daysUntil) {
  if (daysUntil < 0) return 'overdue';
  if (daysUntil === 0) return 'due_today';
  if (daysUntil <= DUE_SOON_DAYS) return 'due_soon';
  return 'upcoming';
}

// Próximo vencimento que ainda falta pagar.
// - Uma conta cadastrada depois do vencimento deste mês começa no mês que vem
//   (quem cadastra o aluguel no dia 16 provavelmente já pagou o do dia 5).
// - Se a deste mês já foi paga, o próximo vencimento é o do mês seguinte.
// - Meses anteriores não pagos não viram "atrasada": o app olha para a frente.
function nextOccurrence(bill, paidMonths, today) {
  const year = today.getUTCFullYear();
  const monthIndex = today.getUTCMonth();
  const startDay = todayInAppZone(new Date(bill.createdAt));

  let ref = { year, monthIndex };
  let due = dueDateFor(bill.dueDay, ref.year, ref.monthIndex);
  const currentKey = monthKey(year, monthIndex);
  const startsLater = due < startDay;
  const paidThisMonth = paidMonths.has(currentKey);

  if (startsLater || paidThisMonth) {
    ref = shiftMonth(year, monthIndex, 1);
    due = dueDateFor(bill.dueDay, ref.year, ref.monthIndex);
  }

  const daysUntil = daysBetween(today, due);
  return {
    month: monthKey(ref.year, ref.monthIndex),
    dueDate: dayKey(due),
    daysUntil,
    status: statusFor(daysUntil),
    paidThisMonth,
    // a conta deste mês "existe" para quem cadastrou antes do vencimento
    countsThisMonth: !startsLater,
  };
}

const STATUS_ORDER = { overdue: 0, due_today: 1, due_soon: 2, upcoming: 3, paused: 4 };

// bills: [{ id, description, amount, dueDay, active, createdAt, category: { id, name } }]
// payments: [{ billId, month }] (do mês atual e do próximo)
function buildBillsOverview(bills, payments, today) {
  const paidByBill = new Map();
  for (const p of payments) {
    if (!paidByBill.has(p.billId)) paidByBill.set(p.billId, new Set());
    paidByBill.get(p.billId).add(p.month);
  }

  const items = bills.map((bill) => {
    const base = {
      id: bill.id,
      description: bill.description,
      amount: round2(Number(bill.amount)),
      dueDay: bill.dueDay,
      active: bill.active,
      category: bill.category ? { id: bill.category.id, name: bill.category.name } : null,
    };
    const next = nextOccurrence(bill, paidByBill.get(bill.id) || new Set(), today);
    if (!bill.active) {
      return { ...base, ...next, status: 'paused' };
    }
    return { ...base, ...next };
  });

  items.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      a.dueDate.localeCompare(b.dueDate) ||
      a.description.localeCompare(b.description, 'pt-BR'),
  );

  const active = items.filter((i) => i.active);
  const thisMonth = active.filter((i) => i.countsThisMonth);
  const paid = thisMonth.filter((i) => i.paidThisMonth);
  const attention = active.filter((i) => ['overdue', 'due_today', 'due_soon'].includes(i.status));
  const sum = (list) => round2(list.reduce((total, i) => total + i.amount, 0));

  return {
    today: dayKey(today),
    items,
    totals: {
      monthTotal: sum(thisMonth),
      paidTotal: sum(paid),
      pendingTotal: round2(sum(thisMonth) - sum(paid)),
      paidCount: paid.length,
      monthCount: thisMonth.length,
      attentionCount: attention.length,
      attentionTotal: sum(attention),
      overdueCount: active.filter((i) => i.status === 'overdue').length,
    },
  };
}

module.exports = {
  DUE_SOON_DAYS,
  dueDateFor,
  statusFor,
  nextOccurrence,
  buildBillsOverview,
  monthKey,
  shiftMonth,
};
