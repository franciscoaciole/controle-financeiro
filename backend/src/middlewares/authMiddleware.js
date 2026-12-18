const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');
const { signSession, shouldRenew, sessionStart, RENEW_HEADER } = require('../lib/session');
const { recordActive } = require('../lib/usage');

// Confere o token e, depois, se ele ainda vale no banco.
// JWT sozinho não tem como ser "desligado" antes de vencer (30 dias). Por isso
// o token carrega a versão da sessão (tv) e o usuário guarda a versão atual
// (tokenVersion). Trocar a senha ou "sair de todos os aparelhos" sobe a versão
// e todos os tokens antigos param de funcionar na hora.
// Custo: uma consulta pequena por requisição (só a coluna tokenVersion).
async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    return res.status(401).json({ error: 'Token não fornecido.' });
  }

  // O header vem no formato: "Bearer eyJhbGci..."
  const parts = authHeader.split(' ');

  if (parts.length !== 2 || parts[0] !== 'Bearer') {
    return res.status(401).json({ error: 'Token mal formatado.' });
  }

  let decoded;
  try {
    decoded = jwt.verify(parts[1], process.env.JWT_SECRET, {
      algorithms: ['HS256'],
    });
  } catch {
    return res.status(401).json({ error: 'Token inválido ou expirado.' });
  }

  if (!decoded || typeof decoded.userId !== 'string') {
    return res.status(401).json({ error: 'Token inválido ou expirado.' });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { tokenVersion: true },
    });
    // Conta apagada ou sessão encerrada (versão antiga): fora.
    // Tokens emitidos antes desta mudança não têm "tv" e valem como versão 0.
    if (!user || (decoded.tv ?? 0) !== user.tokenVersion) {
      return res.status(401).json({ error: 'Sessão encerrada. Entre novamente.' });
    }
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao validar a sessão.' });
  }

  // Sessão em uso: renova o token (no máximo 1x por dia, até 1 ano do login).
  // Falha aqui não pode barrar a requisição: o token atual ainda vale.
  if (shouldRenew(decoded)) {
    try {
      const fresh = signSession(
        { id: decoded.userId, tokenVersion: decoded.tv ?? 0 },
        sessionStart(decoded)
      );
      res.setHeader(RENEW_HEADER, fresh);
    } catch (error) {
      console.error('Falha ao renovar a sessão:', error.message);
    }
  }

  req.userId = decoded.userId; // injeta o userId na requisição
  // Marca o dia como ativo (uma gravação por dia). Sem await: medir uso nunca
  // atrasa nem derruba a requisição.
  recordActive(decoded.userId);
  return next(); // libera a passagem pra próxima função (o controller)
}

module.exports = authMiddleware;
