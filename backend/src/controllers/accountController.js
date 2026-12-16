const prisma = require('../lib/prisma');
const bcrypt = require('bcryptjs');
const { MAX_PASSWORD } = require('../lib/validators');

const MIN_PASSWORD = 8;

// Senha errada responde 403, não 401: 401 faria o app achar que a sessão expirou
// Confere a senha atual antes de qualquer mudança sensível na conta:
// um token roubado sozinho não basta para trocar a senha ou apagar a conta
async function checkPassword(userId, password) {
  if (typeof password !== 'string' || !password || password.length > MAX_PASSWORD) return null;
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return null;
  const ok = await bcrypt.compare(password, user.passwordHash);
  return ok ? user : null;
}

async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};

  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD || newPassword.length > MAX_PASSWORD) {
    return res.status(400).json({ error: `A nova senha deve ter entre ${MIN_PASSWORD} e ${MAX_PASSWORD} caracteres.` });
  }

  try {
    const user = await checkPassword(req.userId, currentPassword);
    if (!user) {
      return res.status(403).json({ error: 'Senha atual incorreta.' });
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      return res.status(400).json({ error: 'A nova senha precisa ser diferente da atual.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    return res.status(200).json({ message: 'Senha trocada.' });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao trocar a senha.' });
  }
}

// Excluir conta (LGPD, direito de eliminação): apaga tudo da pessoa de uma vez.
// A ordem importa: transações e contas fixas antes das categorias que elas usam.
async function deleteAccount(req, res) {
  const { password } = req.body || {};

  try {
    const user = await checkPassword(req.userId, password);
    if (!user) {
      return res.status(403).json({ error: 'Senha incorreta.' });
    }

    await prisma.$transaction([
      prisma.transaction.deleteMany({ where: { userId: user.id } }),
      prisma.bill.deleteMany({ where: { userId: user.id } }),
      prisma.budget.deleteMany({ where: { userId: user.id } }),
      prisma.category.deleteMany({ where: { userId: user.id } }),
      prisma.digestLog.deleteMany({ where: { userId: user.id } }),
      prisma.user.delete({ where: { id: user.id } }),
    ]);

    return res.status(204).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao excluir a conta.' });
  }
}

module.exports = { changePassword, deleteAccount };
