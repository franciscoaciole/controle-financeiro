// Cópia, para a demo, das regras de contas fixas do servidor
// (backend/src/lib/bills.js). Se mudar lá, mude aqui também.

import { locale } from '../../i18n/idioma.js';

const DUE_SOON_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;
const round2 = (n) => Math.round(n * 100) / 100;

const dayKey = (date) => date.toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((b.getTime() - a.getTime()) / DAY_MS);
const daysInMonth = (year, monthIndex) => new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();

// "Hoje" da demo como dia de calendário em UTC, igual ao servidor
export function demoToday(now = new Date()) {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

function monthKey(year, monthIndex) {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}`;
}

function shiftMonth(year, monthIndex, delta) {
  const d = new Date(Date.UTC(year, monthIndex + delta, 1));
  return { year: d.getUTCFullYear(), monthIndex: d.getUTCMonth() };
}

function dueDateFor(dueDay, year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex, Math.min(dueDay, daysInMonth(year, monthIndex))));
}

function statusFor(daysUntil) {
  if (daysUntil < 0) return 'overdue';
  if (daysUntil === 0) return 'due_today';
  if (daysUntil <= DUE_SOON_DAYS) return 'due_soon';
  return 'upcoming';
}

export function nextOccurrence(bill, paidMonths, today) {
  const year = today.getUTCFullYear();
  const monthIndex = today.getUTCMonth();
  const startDay = new Date(`${bill.createdAt.slice(0, 10)}T00:00:00.000Z`);

  let ref = { year, monthIndex };
  let due = dueDateFor(bill.dueDay, ref.year, ref.monthIndex);
  const startsLater = due < startDay;
  const paidThisMonth = paidMonths.has(monthKey(year, monthIndex));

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
    countsThisMonth: !startsLater,
  };
}

const STATUS_ORDER = { overdue: 0, due_today: 1, due_soon: 2, upcoming: 3, paused: 4 };

export function buildBillsOverview(bills, payments, today) {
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
    return bill.active ? { ...base, ...next } : { ...base, ...next, status: 'paused' };
  });

  items.sort(
    (a, b) =>
      STATUS_ORDER[a.status] - STATUS_ORDER[b.status] ||
      a.dueDate.localeCompare(b.dueDate) ||
      a.description.localeCompare(b.description, locale()),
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
