const prisma = require('../lib/prisma');
const { computeMetrics, isAdminEmail, adminEmails } = require('../lib/usage');

// GET /admin/metrics: números de uso dos testadores, só para os e-mails em
// ADMIN_EMAILS. Para qualquer outra conta a rota "não existe" (404), assim
// ninguém descobre que ela está aqui.
async function metrics(req, res) {
  try {
    const me = await prisma.user.findUnique({ where: { id: req.userId }, select: { email: true } });
    if (!me || !isAdminEmail(me.email)) {
      return res.status(404).json({ error: 'Rota não encontrada.' });
    }

    // A conta de quem olha os números fica de fora: não é testador
    const excluded = adminEmails();
    const users = await prisma.user.findMany({
      where: { email: { notIn: excluded, mode: 'insensitive' } },
      select: { id: true, createdAt: true },
    });
    const ids = users.map((u) => u.id);
    const [usage, waitlistCount] = await Promise.all([
      prisma.usageDay.findMany({
        where: { userId: { in: ids } },
        select: { userId: true, day: true, entries: true },
      }),
      prisma.premiumWaitlist.count({ where: { userId: { in: ids } } }),
    ]);

    return res.json(computeMetrics({ users, usage, waitlistCount }));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao calcular os números.' });
  }
}

module.exports = { metrics };
