const prisma = require('../lib/prisma');
const { parseAmount, AMOUNT_RANGE_TEXT } = require('../lib/validators');
const { parseMonth } = require('../lib/monthSummary');
const { buildBudgetReport } = require('../lib/budgets');
const { todayInAppZone, monthKeyOf } = require('../lib/dates');

// GET /budgets?month=2026-12  (sem month = mês atual)
async function list(req, res) {
  const userId = req.userId;
  const today = todayInAppZone();
  const currentKey = monthKeyOf(today);
  const monthKey = req.query?.month ?? currentKey;
  const range = parseMonth(monthKey);

  if (!range) {
    return res.status(400).json({ error: 'Mês inválido. Use o formato AAAA-MM.' });
  }

  try {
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
    const ongoing = monthKey === currentKey;
    const progress = ongoing
      ? {
          year: today.getUTCFullYear(),
          monthIndex: today.getUTCMonth(),
          dayOfMonth: today.getUTCDate(),
        }
      : null;

    return res.status(200).json({
      month: monthKey,
      ongoing,
      ...buildBudgetReport(budgets, spentByCategory, progress),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar o orçamento.' });
  }
}

// PUT /budgets/:categoryId  { "amount": 800 }
// PUT e não POST: mandar o mesmo pedido duas vezes dá o mesmo resultado
// (cria se não existe, atualiza se já existe).
async function upsert(req, res) {
  const userId = req.userId;
  const { categoryId } = req.params;
  const amount = parseAmount(req.body?.amount);

  if (amount === null) {
    return res.status(400).json({ error: `O limite deve estar entre ${AMOUNT_RANGE_TEXT}.` });
  }

  try {
    const category = await prisma.category.findFirst({
      where: { id: categoryId, userId },
      select: { id: true, type: true },
    });

    if (!category) {
      return res.status(404).json({ error: 'Categoria não encontrada.' });
    }
    if (category.type !== 'EXPENSE') {
      return res.status(400).json({ error: 'O orçamento vale só para categorias de despesa.' });
    }

    const budget = await prisma.budget.upsert({
      where: { categoryId },
      create: { categoryId, userId, amount },
      update: { amount },
    });

    return res.status(200).json(budget);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao salvar o orçamento.' });
  }
}

// DELETE /budgets/:categoryId
async function remove(req, res) {
  const userId = req.userId;
  const { categoryId } = req.params;

  try {
    // deleteMany com userId no filtro: só apaga se o orçamento for dessa pessoa
    const result = await prisma.budget.deleteMany({ where: { categoryId, userId } });
    if (result.count === 0) {
      return res.status(404).json({ error: 'Orçamento não encontrado.' });
    }
    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao remover o orçamento.' });
  }
}

module.exports = { list, upsert, remove };
