// Consultas que montam os relatórios de orçamento e de contas fixas.
// Ficam fora dos controllers porque duas partes usam: as rotas da API
// e o resumo semanal por e-mail (que roda sem uma requisição de usuário).
const prisma = require('../lib/prisma');
const { buildBudgetReport } = require('../lib/budgets');
const { buildBillsOverview, monthKey, shiftMonth } = require('../lib/bills');
const { monthKeyOf } = require('../lib/dates');

const BILL_SELECT = {
  id: true,
  description: true,
  amount: true,
  dueDay: true,
  active: true,
  createdAt: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
};

// Mês atual e o seguinte: é o que importa para saber o próximo vencimento
function relevantMonths(today) {
  const year = today.getUTCFullYear();
  const monthIndex = today.getUTCMonth();
  const next = shiftMonth(year, monthIndex, 1);
  return [monthKey(year, monthIndex), monthKey(next.year, next.monthIndex)];
}

// range: { start, end } do mês pedido. today: dia de hoje no fuso do app.
async function loadBudgetReport(userId, month, range, today) {
  const [budgets, sums] = await Promise.all([
    prisma.budget.findMany({
      where: { userId },
      select: {
        categoryId: true,
        amount: true,
        category: { select: { name: true, type: true } },
      },
    }),
    // A soma é feita pelo banco (GROUP BY), não no JavaScript:
    // só volta uma linha por categoria, não importa quantas transações existam.
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: {
        userId,
        date: { gte: range.start, lt: range.end },
        category: { type: 'EXPENSE' },
      },
      _sum: { amount: true },
    }),
  ]);

  const spentByCategory = {};
  for (const row of sums) {
    spentByCategory[row.categoryId] = Number(row._sum.amount || 0);
  }

  // No mês em andamento dá para projetar o fechamento pelo ritmo de gasto
  const ongoing = month === monthKeyOf(today);
  const progress = ongoing
    ? {
        year: today.getUTCFullYear(),
        monthIndex: today.getUTCMonth(),
        dayOfMonth: today.getUTCDate(),
      }
    : null;

  return { month, ongoing, ...buildBudgetReport(budgets, spentByCategory, progress) };
}

async function loadBillsOverview(userId, today) {
  const [bills, payments] = await Promise.all([
    prisma.bill.findMany({ where: { userId }, select: BILL_SELECT }),
    prisma.billPayment.findMany({
      where: { bill: { userId }, month: { in: relevantMonths(today) } },
      select: { billId: true, month: true },
    }),
  ]);
  return buildBillsOverview(bills, payments, today);
}

module.exports = { BILL_SELECT, relevantMonths, loadBudgetReport, loadBillsOverview };
