// Cópia, para a demo, das regras de orçamento do servidor
// (backend/src/lib/budgets.js). Se mudar lá, mude aqui também.

import { locale } from '../../i18n/idioma.js';

const WARNING_RATIO = 0.8;
const MIN_DAYS_FOR_PROJECTION = 5;
const round2 = (n) => Math.round(n * 100) / 100;

export function budgetStatus(limit, spent) {
  if (spent > limit) return 'over';
  if (spent >= limit * WARNING_RATIO) return 'warning';
  return 'ok';
}

function projectSpending(spent, { year, monthIndex, dayOfMonth }) {
  if (dayOfMonth < MIN_DAYS_FOR_PROJECTION) return null;
  const total = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return round2((spent / dayOfMonth) * total);
}

export function buildBudgetReport(budgets, spentByCategory, progress = null) {
  const items = budgets
    .filter((b) => b.category && b.category.type === 'EXPENSE')
    .map((b) => {
      const limit = round2(Number(b.amount));
      const spent = round2(Number(spentByCategory[b.categoryId] || 0));
      const projected = progress ? projectSpending(spent, progress) : null;
      return {
        categoryId: b.categoryId,
        categoryName: b.category.name,
        limit,
        spent,
        remaining: round2(limit - spent),
        percent: limit > 0 ? round2((spent / limit) * 100) : 0,
        status: budgetStatus(limit, spent),
        projected,
        projectedOver: projected !== null && spent <= limit && projected > limit,
      };
    })
    .sort((a, b) => b.percent - a.percent || a.categoryName.localeCompare(b.categoryName, locale()));

  const limit = round2(items.reduce((sum, i) => sum + i.limit, 0));
  const spent = round2(items.reduce((sum, i) => sum + i.spent, 0));
  return {
    items,
    totals: {
      limit,
      spent,
      remaining: round2(limit - spent),
      percent: limit > 0 ? round2((spent / limit) * 100) : 0,
      status: budgetStatus(limit, spent),
      overCount: items.filter((i) => i.status === 'over').length,
      warningCount: items.filter((i) => i.status === 'warning').length,
    },
  };
}
