const jwt = require('jsonwebtoken');
const prisma = require('../lib/prisma');

// Confere o token e, depois, se ele ainda vale no banco.
// JWT sozinho não tem como ser "desligado" antes de vencer (7 dias). Por isso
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

  req.userId = decoded.userId; // injeta o userId na requisição
  return next(); // libera a passagem pra próxima função (o controller)
}

module.exports = authMiddleware;
