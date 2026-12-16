// Esqueci a senha.
// - O link leva um código aleatório de 32 bytes. No banco fica só o hash
//   SHA-256 dele: quem ler o banco (backup, vazamento) não consegue usar.
//   SHA-256 basta aqui, sem bcrypt: o código é longo e aleatório, não dá
//   para adivinhar por força bruta como uma senha.
// - Vale 30 minutos e funciona uma vez. Pedir de novo apaga o link anterior.
// - Trocar a senha aumenta o tokenVersion: todas as sessões abertas caem.
// - O código vai no fragmento (#token=...), que o navegador não manda ao
//   servidor nem no Referer: não aparece em log de hospedagem.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const prisma = require('../lib/prisma');
const { sendEmail, isEmailConfigured, hasOwnSender } = require('../lib/mailer');
const { appUrl } = require('../lib/appUrl');
const { buildPasswordResetEmail } = require('../lib/passwordResetEmail');

const RESET_MINUTES = 30;

// Desligado até existir domínio próprio no Resend (ver docs/play-store.md)
function isPasswordResetEnabled(env = process.env) {
  return isEmailConfigured(env) && hasOwnSender(env);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function newToken() {
  return crypto.randomBytes(32).toString('base64url');
}

// Não devolve nada de propósito: quem chama responde igual existindo ou não a conta
async function requestPasswordReset(email, { env = process.env, now = new Date(), send = sendEmail } = {}) {
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, name: true, email: true },
  });
  if (!user) return;

  const token = newToken();
  await prisma.$transaction([
    prisma.passwordReset.deleteMany({ where: { userId: user.id } }),
    prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + RESET_MINUTES * 60 * 1000),
      },
    }),
  ]);

  const link = `${appUrl(env)}/redefinir-senha#token=${token}`;
  const message = buildPasswordResetEmail({ name: user.name, link, minutes: RESET_MINUTES });
  await send({ to: user.email, ...message }, { env });
}

// Devolve true se trocou a senha; false se o link não vale (inexistente,
// vencido ou já usado). Todos os casos de link ruim dão a mesma resposta.
async function resetPassword(token, newPassword, { now = new Date() } = {}) {
  const reset = await prisma.passwordReset.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, usedAt: true, expiresAt: true },
  });
  if (!reset || reset.usedAt || reset.expiresAt <= now) return false;

  const passwordHash = await bcrypt.hash(newPassword, 10);

  return prisma.$transaction(async (tx) => {
    // "Reserva" o link: dois pedidos ao mesmo tempo, só um passa
    const claimed = await tx.passwordReset.updateMany({
      where: { id: reset.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return false;

    await tx.user.update({
      where: { id: reset.userId },
      data: { passwordHash, tokenVersion: { increment: 1 } },
    });
    await tx.passwordReset.deleteMany({ where: { userId: reset.userId, id: { not: reset.id } } });
    return true;
  });
}

module.exports = {
  RESET_MINUTES,
  isPasswordResetEnabled,
  hashToken,
  requestPasswordReset,
  resetPassword,
};
