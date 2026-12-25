const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { isEmailConfigured } = require('../lib/mailer');
const { todayInAppZone } = require('../lib/dates');
const { LANGS } = require('../lib/i18n');
const { composeDigest, runWeeklyDigest, verifyUnsubscribeToken } = require('../services/weeklyDigest');

// GET /digest/settings
async function getSettings(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { email: true, weeklyDigest: true },
    });
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
    return res.status(200).json({ ...user, sending: isEmailConfigured() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar a configuração do resumo.' });
  }
}

// PUT /digest/settings  { "weeklyDigest": true }
async function updateSettings(req, res) {
  const value = req.body?.weeklyDigest;
  if (typeof value !== 'boolean') {
    return res.status(400).json({ error: 'O campo weeklyDigest deve ser verdadeiro ou falso.' });
  }
  try {
    const user = await prisma.user.update({
      where: { id: req.userId },
      data: { weeklyDigest: value },
      select: { email: true, weeklyDigest: true },
    });
    return res.status(200).json({ ...user, sending: isEmailConfigured() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao salvar a configuração do resumo.' });
  }
}

// GET /digest/preview?lang=en  o e-mail desta semana, sem enviar
// (lang: idioma do app na hora; sem ele, vale o idioma guardado na conta)
async function preview(req, res) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.userId },
      select: { id: true, name: true, language: true },
    });
    if (!user) return res.status(404).json({ error: 'Usuário não encontrado.' });
    if (LANGS.includes(req.query?.lang)) user.language = req.query.lang;
    // sections: a tela desenha a prévia com os próprios componentes (sem injetar HTML)
    const { subject, html, text, sections } = await composeDigest(user, todayInAppZone());
    return res.status(200).json({ subject, html, text, sections, greeting: text.split('\n')[0] });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao montar a prévia do resumo.' });
  }
}

// POST /digest/unsubscribe  { "token": "..." }
// POST e não GET: leitores de e-mail abrem links sozinhos para checar
// segurança, e um GET descadastraria a pessoa sem ela clicar.
async function unsubscribe(req, res) {
  const userId = verifyUnsubscribeToken(req.body?.token);
  if (!userId) return res.status(400).json({ error: 'Link inválido ou expirado.' });
  try {
    await prisma.user.updateMany({ where: { id: userId }, data: { weeklyDigest: false } });
    return res.status(200).json({ weeklyDigest: false });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao cancelar o resumo.' });
  }
}

// Compara em tempo constante: quem tenta adivinhar o segredo não
// descobre letra por letra pelo tempo de resposta
function sameSecret(given, expected) {
  const a = crypto.createHash('sha256').update(String(given)).digest();
  const b = crypto.createHash('sha256').update(String(expected)).digest();
  return crypto.timingSafeEqual(a, b);
}

// POST /jobs/weekly-digest  (Authorization: Bearer <CRON_SECRET>)
async function runJob(req, res) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return res.status(503).json({ error: 'Job desligado: CRON_SECRET não configurada.' });

  const header = req.headers.authorization || '';
  const given = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!given || !sameSecret(given, secret)) {
    return res.status(401).json({ error: 'Não autorizado.' });
  }

  try {
    const result = await runWeeklyDigest();
    console.log('Resumo semanal:', JSON.stringify(result));
    return res.status(200).json(result);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao rodar o resumo semanal.' });
  }
}

module.exports = { getSettings, updateSettings, preview, unsubscribe, runJob };
