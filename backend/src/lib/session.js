const jwt = require('jsonwebtoken');

// Sessão que só cai quando a pessoa sai, troca a senha ou some por muito tempo.
// - Cada token vale SESSION_DAYS dias.
// - Quem usa o app recebe um token novo (renovação), no máximo uma vez por
//   RENEW_AFTER_HOURS: assim, abrindo o app ao menos uma vez a cada 30 dias,
//   a pessoa nunca é deslogada.
// - Teto de MAX_SESSION_DAYS desde o login (st = início da sessão): um token
//   roubado não vira acesso eterno; depois de um ano, entra de novo.
// - "Sair de todos os aparelhos" e a troca de senha continuam derrubando tudo
//   na hora (versão da sessão, tv, conferida no authMiddleware).
const SESSION_DAYS = 30;
const RENEW_AFTER_HOURS = 24;
const MAX_SESSION_DAYS = 365;

const DAY = 24 * 60 * 60;

function nowSeconds(now = Date.now()) {
  return Math.floor(now / 1000);
}

// startedAt (segundos): início da sessão, mantido nas renovações
function signSession(user, startedAt = nowSeconds()) {
  return jwt.sign(
    { userId: user.id, tv: user.tokenVersion ?? 0, st: startedAt },
    process.env.JWT_SECRET,
    { expiresIn: `${SESSION_DAYS}d`, algorithm: 'HS256' }
  );
}

// Início da sessão de um token já conferido. Tokens antigos não têm st: vale o iat.
function sessionStart(decoded) {
  return Number.isInteger(decoded.st) ? decoded.st : decoded.iat;
}

// Renova se o token tem mais de um dia e a sessão ainda está dentro do teto
function shouldRenew(decoded, now = Date.now()) {
  if (!decoded || !Number.isInteger(decoded.iat)) return false;
  const current = nowSeconds(now);
  const start = sessionStart(decoded);
  if (!Number.isInteger(start) || start > current) return false;
  const oldEnough = current - decoded.iat >= RENEW_AFTER_HOURS * 60 * 60;
  const withinCap = current - start < MAX_SESSION_DAYS * DAY;
  return oldEnough && withinCap;
}

// O token novo vai neste cabeçalho; o app troca o salvo sem a pessoa perceber
const RENEW_HEADER = 'X-Session-Token';

module.exports = {
  signSession,
  shouldRenew,
  sessionStart,
  RENEW_HEADER,
  SESSION_DAYS,
  RENEW_AFTER_HOURS,
  MAX_SESSION_DAYS,
};
