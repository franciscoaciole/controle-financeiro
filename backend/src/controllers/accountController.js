const crypto = require('crypto');
const prisma = require('../lib/prisma');
const bcrypt = require('bcryptjs');
const { MIN_PASSWORD, MAX_PASSWORD } = require('../lib/validators');
const { passwordFitsBcrypt, PASSWORD_BYTES_MESSAGE } = require('../../../shared/contracts.mjs');
const { signSession } = require('../lib/session');
const { isPwnedPassword, PWNED_MESSAGE } = require('../lib/pwned');
const { LANGS } = require('../lib/i18n');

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
  if (!passwordFitsBcrypt(newPassword)) {
    return res.status(400).json({ error: PASSWORD_BYTES_MESSAGE });
  }

  try {
    const user = await checkPassword(req.userId, currentPassword);
    if (!user) {
      return res.status(403).json({ error: 'Senha atual incorreta.' });
    }
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      return res.status(400).json({ error: 'A nova senha precisa ser diferente da atual.' });
    }
    if (await isPwnedPassword(newPassword)) {
      return res.status(400).json({ error: PWNED_MESSAGE });
    }

    // Senha nova derruba todas as sessões abertas (quem roubou o token sai).
    // Este aparelho recebe um token novo para continuar logado.
    const passwordHash = await bcrypt.hash(newPassword, 10);
    const saved = await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash, tokenVersion: { increment: 1 } },
      select: { id: true, tokenVersion: true },
    });
    return res.status(200).json({ message: 'Senha trocada.', token: signSession(saved) });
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
      prisma.passwordReset.deleteMany({ where: { userId: user.id } }),
      prisma.user.delete({ where: { id: user.id } }),
    ]);

    return res.status(204).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao excluir a conta.' });
  }
}

// POST /account/logout-all: encerra a sessão em todos os aparelhos, este incluído
async function logoutAll(req, res) {
  try {
    await prisma.user.update({
      where: { id: req.userId },
      data: { tokenVersion: { increment: 1 } },
      select: { id: true },
    });
    return res.status(204).end();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao encerrar as sessões.' });
  }
}

// Chave do atalho do iPhone.
// O atalho abre /registrar#chave=...&texto=... e o app só salva o gasto direto
// (sem o cartão de conferir) se a chave for a desta conta. Sem ela, qualquer
// link montado por outra pessoa salvaria um gasto em quem estivesse logado.
// A chave não dá acesso a nada além disso: não lê dados nem entra na conta.
// Fica guardada em texto para a pessoa poder ver e copiar de novo em Mais.
const SHORTCUT_KEY_BYTES = 18; // 24 caracteres
const MAX_KEY_LENGTH = 64;

function newShortcutKey() {
  return crypto.randomBytes(SHORTCUT_KEY_BYTES).toString('base64url');
}

// GET /account/shortcut-key: devolve a chave, criando na primeira vez
async function getShortcutKey(req, res) {
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { shortcutKey: true } });
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (user.shortcutKey) return res.status(200).json({ key: user.shortcutKey });

    // Só grava se ainda estiver vazia: duas abas abrindo ao mesmo tempo ficam com a mesma chave
    await prisma.user.updateMany({
      where: { id: req.userId, shortcutKey: null },
      data: { shortcutKey: newShortcutKey() },
    });
    const saved = await prisma.user.findUnique({ where: { id: req.userId }, select: { shortcutKey: true } });
    return res.status(200).json({ key: saved.shortcutKey });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar a chave do atalho.' });
  }
}

// POST /account/shortcut-key: troca a chave (a antiga para de salvar direto)
async function rotateShortcutKey(req, res) {
  try {
    const saved = await prisma.user.update({
      where: { id: req.userId },
      data: { shortcutKey: newShortcutKey() },
      select: { shortcutKey: true },
    });
    return res.status(200).json({ key: saved.shortcutKey });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao trocar a chave do atalho.' });
  }
}

// Compara em tempo constante (hash dos dois lados: tamanhos iguais)
function sameKey(given, expected) {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

// POST /account/shortcut-key/check { key }: { valid: true|false }
async function checkShortcutKey(req, res) {
  const key = req.body?.key;
  if (typeof key !== 'string' || !key || key.length > MAX_KEY_LENGTH) {
    return res.status(200).json({ valid: false });
  }
  try {
    const user = await prisma.user.findUnique({ where: { id: req.userId }, select: { shortcutKey: true } });
    const valid = Boolean(user?.shortcutKey) && sameKey(key, user.shortcutKey);
    return res.status(200).json({ valid });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao conferir a chave do atalho.' });
  }
}

// PUT /account/language { language: 'pt' | 'en' | 'es' }
// O app avisa o idioma escolhido: o resumo do mês e o semanal por e-mail saem nele
async function updateLanguage(req, res) {
  const language = req.body?.language;
  if (!LANGS.includes(language)) {
    return res.status(400).json({ error: 'Idioma inválido. Use pt, en ou es.' });
  }
  try {
    await prisma.user.update({ where: { id: req.userId }, data: { language }, select: { id: true } });
    return res.status(200).json({ language });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao salvar o idioma.' });
  }
}

module.exports = {
  updateLanguage,
  changePassword,
  deleteAccount,
  logoutAll,
  getShortcutKey,
  rotateShortcutKey,
  checkShortcutKey,
  SHORTCUT_KEY_BYTES,
};
