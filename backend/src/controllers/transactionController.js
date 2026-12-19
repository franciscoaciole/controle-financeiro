const prisma = require('../lib/prisma');
const {
  parseDate,
  parseImportBatch,
  MAX_TRANSACTIONS_PER_USER,
} = require('../lib/validators');
const { parseMonth } = require('../lib/monthSummary');
const { input, firstError } = require('../lib/contracts');
const { recordEntry } = require('../lib/usage');

const LIMIT_ERROR = {
  error: `Limite de ${MAX_TRANSACTIONS_PER_USER.toLocaleString('pt-BR')} transações por conta atingido. Exclua lançamentos antigos para continuar.`,
};

// true se a conta ainda cabe mais `adding` transações
async function hasRoomFor(userId, adding) {
  const current = await prisma.transaction.count({ where: { userId } });
  return current + adding <= MAX_TRANSACTIONS_PER_USER;
}

async function create(req, res) {
  const userId = req.userId;

  // Contrato compartilhado com o app: mesma regra e mesma frase dos dois lados
  const parsed = input.transactionCreate.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstError(parsed) });
  }
  const { description: parsedDescription, amount: parsedAmount, date: parsedDate, categoryId } = parsed.data;

  try {
    // categoria existe E pertence ao usuário
    const category = await prisma.category.findFirst({
      where: { id: categoryId, userId },
    });

    if (!category) {
      return res.status(404).json({ error: 'Categoria não encontrada.' });
    }

    if (!(await hasRoomFor(userId, 1))) {
      return res.status(409).json(LIMIT_ERROR);
    }

    const transaction = await prisma.transaction.create({
      data: {
        description: parsedDescription,
        amount: parsedAmount,
        date: parsedDate,
        userId,
        categoryId,
      },
    });

    recordEntry(userId); // só a contagem do dia, sem await
    return res.status(201).json(transaction);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao criar transação.' });
  }
}

// Importação de extrato: tudo ou nada (se uma linha for inválida, nada é gravado)
async function importMany(req, res) {
  const userId = req.userId;

  const parsed = parseImportBatch(req.body);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  try {
    // todas as categorias usadas precisam existir E ser do usuário
    const categoryIds = [...new Set(parsed.data.map((t) => t.categoryId))];
    const owned = await prisma.category.findMany({
      where: { id: { in: categoryIds }, userId },
      select: { id: true },
    });

    if (owned.length !== categoryIds.length) {
      return res.status(404).json({ error: 'Categoria não encontrada.' });
    }

    if (!(await hasRoomFor(userId, parsed.data.length))) {
      return res.status(409).json(LIMIT_ERROR);
    }

    const result = await prisma.transaction.createMany({
      data: parsed.data.map((t) => ({ ...t, userId })),
    });

    return res.status(201).json({ imported: result.count });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao importar transações.' });
  }
}

const MAX_LIST_LIMIT = 200;

const LIST_SELECT = {
  id: true,
  description: true,
  amount: true,
  date: true,
  categoryId: true,
  category: { select: { id: true, name: true, type: true } },
};

// Lê os filtros opcionais da listagem. Sem nenhum, devolve tudo (exportação CSV).
// month=AAAA-MM: só aquele mês. from/to=AAAA-MM-DD: intervalo com as duas pontas.
// limit=N: só os N mais recentes (até 200).
function parseListQuery(query = {}) {
  const where = {};
  const { month, from, to, limit } = query;

  if (month !== undefined) {
    const range = parseMonth(month);
    if (!range) return { error: 'Mês inválido. Use o formato AAAA-MM.' };
    where.date = { gte: range.start, lt: range.end };
  }

  if (from !== undefined || to !== undefined) {
    if (where.date) return { error: 'Use mês ou intervalo, não os dois.' };
    const start = from !== undefined ? parseDate(from) : null;
    const endDay = to !== undefined ? parseDate(to) : null;
    if ((from !== undefined && !start) || (to !== undefined && !endDay)) {
      return { error: 'Data inválida. Use o formato AAAA-MM-DD.' };
    }
    if (start && endDay && start > endDay) {
      return { error: 'A data inicial vem depois da final.' };
    }
    where.date = {};
    if (start) where.date.gte = start;
    if (endDay) where.date.lt = new Date(endDay.getTime() + 24 * 60 * 60 * 1000);
  }

  let take;
  if (limit !== undefined) {
    const n = Number(limit);
    if (!Number.isInteger(n) || n < 1 || n > MAX_LIST_LIMIT) {
      return { error: `O limite deve ser um número de 1 a ${MAX_LIST_LIMIT}.` };
    }
    take = n;
  }

  return { where, take };
}

async function list(req, res) {
  const userId = req.userId;
  const parsed = parseListQuery(req.query);
  if (parsed.error) {
    return res.status(400).json({ error: parsed.error });
  }

  try {
    const transactions = await prisma.transaction.findMany({
      where: { userId, ...parsed.where },
      // Só o que o app usa: sem userId e datas internas. Com anos de lançamentos
      // a lista completa (Ver todos, exportar) caía de ~9 MB para menos da metade.
      select: LIST_SELECT,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      ...(parsed.take ? { take: parsed.take } : {}),
    });
    return res.status(200).json(transactions);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao listar transações.' });
  }
}

// Monta o resumo a partir de somas por dia e categoria, já feitas no banco.
// Assim a conta não precisa trazer todos os lançamentos para a memória.
function buildSummary(groups, categories) {
  const typeOf = new Map(categories.map((c) => [c.id, c.type]));
  let totalIncome = 0;
  let totalExpense = 0;
  const days = new Map();

  for (const g of groups) {
    const type = typeOf.get(g.categoryId);
    const amount = Number(g._sum?.amount ?? 0);
    const date = new Date(g.date).toISOString().slice(0, 10);
    if (!days.has(date)) days.set(date, { income: 0, expense: 0 });
    const day = days.get(date);
    if (type === 'INCOME') {
      totalIncome += amount;
      day.income += amount;
    } else if (type === 'EXPENSE') {
      totalExpense += amount;
      day.expense += amount;
    }
  }

  const round2 = (n) => Math.round(n * 100) / 100;
  let running = 0;
  const dailyData = [...days.keys()].sort().map((date) => {
    const { income, expense } = days.get(date);
    running += income - expense;
    return { date, balance: round2(running), income: round2(income), expense: round2(expense) };
  });
  const months = [...new Set(dailyData.map((d) => d.date.slice(0, 7)))].sort().reverse();

  return {
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    balance: round2(totalIncome - totalExpense),
    dailyData,
    months,
  };
}

// Linhas { day, income, expense } do banco no formato que buildSummary entende
const TYPE_CATEGORIES = [
  { id: 'INCOME', type: 'INCOME' },
  { id: 'EXPENSE', type: 'EXPENSE' },
];
function dayRowsToGroups(rows) {
  const groups = [];
  for (const row of rows) {
    const date = `${row.day}T00:00:00.000Z`;
    groups.push({ date, categoryId: 'INCOME', _sum: { amount: Number(row.income) } });
    groups.push({ date, categoryId: 'EXPENSE', _sum: { amount: Number(row.expense) } });
  }
  return [groups, TYPE_CATEGORIES];
}

async function summary(req, res) {
  const userId = req.userId;

  try {
    // Soma por dia e tipo no banco (no máximo uma linha por dia). Antes vinha uma
    // linha por dia e categoria em objetos Decimal: com anos de lançamentos, o
    // resumo levava ~1 s de CPU e travava o servidor para todo mundo.
    const rows = await prisma.$queryRaw`
      SELECT to_char(t."date", 'YYYY-MM-DD') AS day,
             COALESCE(SUM(t."amount") FILTER (WHERE c."type" = 'INCOME'), 0)::text AS income,
             COALESCE(SUM(t."amount") FILTER (WHERE c."type" = 'EXPENSE'), 0)::text AS expense
      FROM "Transaction" t
      JOIN "Category" c ON c."id" = t."categoryId"
      WHERE t."userId" = ${userId}
      GROUP BY 1`;
    return res.status(200).json(buildSummary(...dayRowsToGroups(rows)));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao calcular resumo.' });
  }
}

async function update(req, res) {
  const { id } = req.params;
  const userId = req.userId;

  // Valida só o que foi enviado; o que não veio fica como está
  const parsed = input.transactionUpdate.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: firstError(parsed) });
  }
  const { categoryId, ...data } = parsed.data;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId },
    });

    if (!transaction) {
      return res.status(404).json({ error: 'Transação não encontrada.' });
    }

    if (categoryId !== undefined) {
      // a nova categoria também precisa existir e ser do mesmo usuário
      const category = await prisma.category.findFirst({
        where: { id: categoryId, userId },
      });
      if (!category) {
        return res.status(404).json({ error: 'Categoria não encontrada.' });
      }
      data.categoryId = categoryId;
    }

    const updated = await prisma.transaction.update({
      where: { id },
      data,
    });

    return res.status(200).json(updated);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao atualizar transação.' });
  }
}

async function remove(req, res) {
  const { id } = req.params;
  const userId = req.userId;

  try {
    const transaction = await prisma.transaction.findFirst({
      where: { id, userId },
    });

    if (!transaction) {
      return res.status(404).json({ error: 'Transação não encontrada.' });
    }

    await prisma.transaction.delete({ where: { id } });

    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao deletar transação.' });
  }
}

module.exports = { create, importMany, list, update, remove, summary, parseListQuery, buildSummary, dayRowsToGroups };
