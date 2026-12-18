const prisma = require('../lib/prisma');
const { isAdminEmail } = require('../lib/usage');

// GET /premium: se a pessoa está na lista de espera do Premium.
// canSeeNumbers diz ao app se mostra a linha "Números dos testadores".
async function status(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { email: true, premiumWaitlist: { select: { createdAt: true } } },
    });
    if (!user) return res.status(404).json({ error: 'Conta não encontrada.' });
    return res.json({
      onWaitlist: Boolean(user.premiumWaitlist),
      joinedAt: user.premiumWaitlist ? user.premiumWaitlist.createdAt : null,
      canSeeNumbers: isAdminEmail(user.email),
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar o Premium.' });
  }
}

// POST /premium/waitlist: entra na lista (consentimento dado no toque).
// Tocar de novo não duplica nem muda a data de entrada.
async function join(req, res) {
  try {
    const row = await prisma.premiumWaitlist.upsert({
      where: { userId: req.userId },
      create: { userId: req.userId },
      update: {},
    });
    return res.json({ onWaitlist: true, joinedAt: row.createdAt });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para entrar na lista agora.' });
  }
}

// DELETE /premium/waitlist: sai da lista (apaga a linha, sem rastro)
async function leave(req, res) {
  try {
    await prisma.premiumWaitlist.deleteMany({ where: { userId: req.userId } });
    return res.json({ onWaitlist: false, joinedAt: null });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Não deu para sair da lista agora.' });
  }
}

module.exports = { status, join, leave };
