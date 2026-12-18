const prisma = require('../lib/prisma');
const { parseGoal, parseDeposit, MAX_GOALS_PER_USER, MAX_DEPOSITS_PER_USER } = require('../lib/profile');
const { todayInAppZone } = require('../lib/dates');
const shared = require('../../../shared/contracts.mjs');

const round2 = (n) => Math.round(n * 100) / 100;
const RECENT_DEPOSITS = 5;

const GOAL_SELECT = {
  id: true,
  name: true,
  icon: true,
  color: true,
  target: true,
  deadline: true,
  createdAt: true,
};

const dayKey = (d) => d.toISOString().slice(0, 10);

function goalView(goal, saved, extra = {}) {
  return {
    ...goal,
    target: round2(Number(goal.target)),
    deadline: goal.deadline ? dayKey(goal.deadline) : null,
    saved: round2(saved),
    ...extra,
  };
}

async function savedOf(goalId) {
  const agg = await prisma.goalDeposit.aggregate({ where: { goalId }, _sum: { amount: true } });
  return Number(agg._sum.amount || 0);
}

async function ownGoal(userId, id) {
  return prisma.goal.findFirst({ where: { id, userId }, select: GOAL_SELECT });
}

// GET /goals?from=AAAA-MM-DD
// savedSince: o que entrou (menos o que saiu) desde "from", que o app usa
// para tirar do "pode gastar hoje" só o guardado neste ciclo.
async function list(req, res) {
  const from = req.query.from ? shared.toDate(req.query.from) : null;
  if (req.query.from && !from) return res.status(400).json({ error: 'Data inválida.' });
  try {
    const goals = await prisma.goal.findMany({
      where: { userId: req.userId },
      select: GOAL_SELECT,
      orderBy: { createdAt: 'asc' },
    });
    const result = [];
    for (const goal of goals) {
      const [saved, since, deposits] = await Promise.all([
        savedOf(goal.id),
        from
          ? prisma.goalDeposit.aggregate({ where: { goalId: goal.id, date: { gte: from } }, _sum: { amount: true } })
          : null,
        prisma.goalDeposit.findMany({
          where: { goalId: goal.id },
          select: { id: true, amount: true, date: true },
          orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
          take: RECENT_DEPOSITS,
        }),
      ]);
      result.push(
        goalView(goal, saved, {
          savedSince: since ? round2(Number(since._sum.amount || 0)) : 0,
          deposits: deposits.map((d) => ({ id: d.id, amount: round2(Number(d.amount)), date: dayKey(d.date) })),
        }),
      );
    }
    return res.json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar as metas.' });
  }
}

// POST /goals { name, icon, color, target, deadline? }
async function create(req, res) {
  const parsed = parseGoal(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    const count = await prisma.goal.count({ where: { userId: req.userId } });
    if (count >= MAX_GOALS_PER_USER) {
      return res.status(409).json({ error: 'Por enquanto é uma meta de cada vez. Termine ou apague a atual.' });
    }
    const goal = await prisma.goal.create({ data: { ...parsed.data, userId: req.userId }, select: GOAL_SELECT });
    return res.status(201).json(goalView(goal, 0, { savedSince: 0, deposits: [] }));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para criar a meta agora.' });
  }
}

// PUT /goals/:id
async function update(req, res) {
  const parsed = parseGoal(req.body, true);
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    const goal = await ownGoal(req.userId, req.params.id);
    if (!goal) return res.status(404).json({ error: 'Meta não encontrada.' });
    const updated = await prisma.goal.update({ where: { id: goal.id }, data: parsed.data, select: GOAL_SELECT });
    return res.json(goalView(updated, await savedOf(goal.id)));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para salvar a meta agora.' });
  }
}

// DELETE /goals/:id (os guardados vão junto)
async function remove(req, res) {
  try {
    const goal = await ownGoal(req.userId, req.params.id);
    if (!goal) return res.status(404).json({ error: 'Meta não encontrada.' });
    await prisma.goal.delete({ where: { id: goal.id } });
    return res.status(204).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para apagar a meta agora.' });
  }
}

// POST /goals/:id/deposits { amount, date? }: guardar (+) ou tirar (-)
async function addDeposit(req, res) {
  const parsed = parseDeposit(req.body, new Date(`${dayKey(todayInAppZone())}T00:00:00Z`));
  if (parsed.error) return res.status(400).json({ error: parsed.error });
  try {
    const goal = await ownGoal(req.userId, req.params.id);
    if (!goal) return res.status(404).json({ error: 'Meta não encontrada.' });
    const saved = await savedOf(goal.id);
    if (round2(saved + parsed.data.amount) < 0) {
      return res.status(400).json({ error: 'Não dá pra tirar mais do que tem guardado.' });
    }
    const count = await prisma.goalDeposit.count({ where: { userId: req.userId } });
    if (count >= MAX_DEPOSITS_PER_USER) return res.status(409).json({ error: 'Limite de registros da meta atingido.' });
    const dep = await prisma.goalDeposit.create({
      data: { goalId: goal.id, userId: req.userId, ...parsed.data },
      select: { id: true, amount: true, date: true },
    });
    return res.status(201).json({
      id: dep.id,
      amount: round2(Number(dep.amount)),
      date: dayKey(dep.date),
      saved: round2(saved + parsed.data.amount),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para guardar agora.' });
  }
}

// DELETE /goals/:id/deposits/:depositId (o "Desfazer")
async function removeDeposit(req, res) {
  try {
    const deleted = await prisma.goalDeposit.deleteMany({
      where: { id: req.params.depositId, goalId: req.params.id, userId: req.userId },
    });
    if (deleted.count === 0) return res.status(404).json({ error: 'Registro não encontrado.' });
    return res.status(204).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para desfazer agora.' });
  }
}

module.exports = { list, create, update, remove, addDeposit, removeDeposit };
