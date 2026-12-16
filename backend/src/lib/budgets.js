// Regras do orçamento por categoria. Funções puras: recebem os números já
// somados pelo banco e devolvem o que a tela precisa mostrar.

const { daysInMonth } = require('./dates');

// A partir de 80% do limite a barra fica amarela; acima de 100%, vermelha.
const WARNING_RATIO = 0.8;

const round2 = (n) => Math.round(n * 100) / 100;

function budgetStatus(limit, spent) {
  if (spent > limit) return 'over';
  if (spent >= limit * WARNING_RATIO) return 'warning';
  return 'ok';
}

// Quanto o mês fecha se o ritmo de gasto continuar igual.
// Só faz sentido no mês em andamento e depois de alguns dias:
// no dia 1, um mercado de R$ 300 projetaria R$ 9.000 no mês.
const MIN_DAYS_FOR_PROJECTION = 5;

function projectSpending(spent, { year, monthIndex, dayOfMonth }) {
  if (dayOfMonth < MIN_DAYS_FOR_PROJECTION) return null;
  const total = daysInMonth(year, monthIndex);
  return round2((spent / dayOfMonth) * total);
}

// budgets: [{ categoryId, amount, category: { name, type } }]
// spentByCategory: { [categoryId]: número }
// progress: null para mês fechado; { year, monthIndex, dayOfMonth } no mês atual
function buildBudgetReport(budgets, spentByCategory, progress = null) {
  const items = budgets
    // se a categoria virou receita depois, o limite deixa de valer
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
        // ainda está dentro, mas no ritmo atual vai estourar
        projectedOver: projected !== null && spent <= limit && projected > limit,
      };
    })
    // o que está mais perto de estourar aparece primeiro
    .sort((a, b) => b.percent - a.percent || a.categoryName.localeCompare(b.categoryName, 'pt-BR'));

  const totalLimit = round2(items.reduce((sum, i) => sum + i.limit, 0));
  const totalSpent = round2(items.reduce((sum, i) => sum + i.spent, 0));

  return {
    items,
    totals: {
      limit: totalLimit,
      spent: totalSpent,
      remaining: round2(totalLimit - totalSpent),
      percent: totalLimit > 0 ? round2((totalSpent / totalLimit) * 100) : 0,
      status: budgetStatus(totalLimit, totalSpent),
      overCount: items.filter((i) => i.status === 'over').length,
      warningCount: items.filter((i) => i.status === 'warning').length,
    },
  };
}

module.exports = {
  WARNING_RATIO,
  MIN_DAYS_FOR_PROJECTION,
  budgetStatus,
  projectSpending,
  buildBudgetReport,
};
