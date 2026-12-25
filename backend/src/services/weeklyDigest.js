// Resumo semanal por e-mail: junta os números da semana de cada pessoa
// que ligou o resumo e manda um e-mail. Chamado toda segunda pelo agendador.
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const prisma = require('../lib/prisma');
const { buildDigest } = require('../lib/digest');
const { normalizeLang } = require('../lib/i18n');
const { sendEmail, isEmailConfigured } = require('../lib/mailer');
const { parseMonth } = require('../lib/monthSummary');
const { todayInAppZone, addDays, dayKey, monthKeyOf } = require('../lib/dates');
const { loadBudgetReport, loadBillsOverview } = require('./reports');
const { appUrl } = require('../lib/appUrl');

// Teto por chamada: o plano grátis do Resend manda 100 e-mails por dia.
// Quem ficar de fora entra na próxima chamada (a consulta pula quem já recebeu).
const BATCH_SIZE = 50;

// Semana = segunda a domingo. A chave é a data da segunda-feira.
function weekKeyOf(today) {
  const sinceMonday = (today.getUTCDay() + 6) % 7;
  return dayKey(addDays(today, -sinceMonday));
}

// O link de descadastro não pode virar um login: se fosse assinado com a mesma
// chave do JWT de sessão, o middleware de autenticação aceitaria esse token
// (válido por meses e enviado por e-mail). Por isso a chave é derivada e diferente.
function unsubscribeKey() {
  return crypto.createHmac('sha256', process.env.JWT_SECRET).update('digest-unsubscribe').digest();
}

function createUnsubscribeToken(userId) {
  return jwt.sign({ userId, purpose: 'digest-unsub' }, unsubscribeKey(), {
    expiresIn: '180d',
    algorithm: 'HS256',
  });
}

// Devolve o userId ou null
function verifyUnsubscribeToken(token) {
  try {
    const payload = jwt.verify(String(token || ''), unsubscribeKey(), { algorithms: ['HS256'] });
    return payload.purpose === 'digest-unsub' ? payload.userId : null;
  } catch {
    return null;
  }
}

// Números dos últimos 7 dias (antes de hoje) e da semana anterior
async function loadWeek(userId, today) {
  const start = addDays(today, -7);
  const previousStart = addDays(today, -14);

  const [categories, sums, previous] = await Promise.all([
    prisma.category.findMany({ where: { userId }, select: { id: true, name: true, type: true } }),
    prisma.transaction.groupBy({
      by: ['categoryId'],
      where: { userId, date: { gte: start, lt: today } },
      _sum: { amount: true },
      _count: { _all: true },
    }),
    prisma.transaction.aggregate({
      where: { userId, date: { gte: previousStart, lt: start }, category: { type: 'EXPENSE' } },
      _sum: { amount: true },
    }),
  ]);

  const byId = new Map(categories.map((c) => [c.id, c]));
  const week = { expense: 0, income: 0, count: 0, topCategories: [] };
  for (const row of sums) {
    const category = byId.get(row.categoryId);
    const amount = Number(row._sum.amount || 0);
    week.count += row._count._all;
    if (category?.type === 'INCOME') week.income += amount;
    else if (category?.type === 'EXPENSE') {
      week.expense += amount;
      week.topCategories.push({ name: category.name, amount });
    }
  }
  week.topCategories.sort((a, b) => b.amount - a.amount);
  week.expense = Math.round(week.expense * 100) / 100;
  week.income = Math.round(week.income * 100) / 100;
  week.previousExpense = Number(previous._sum.amount || 0);

  return { week, weekStart: dayKey(start), weekEnd: dayKey(addDays(today, -1)) };
}

async function composeDigest(user, today) {
  const month = monthKeyOf(today);
  const [{ week, weekStart, weekEnd }, budget, bills] = await Promise.all([
    loadWeek(user.id, today),
    loadBudgetReport(user.id, month, parseMonth(month), today),
    loadBillsOverview(user.id, today),
  ]);
  const base = appUrl();
  return buildDigest({
    name: user.name,
    lang: user.language,
    weekStart,
    weekEnd,
    week,
    budget,
    bills,
    // ?lang=: o link abre o app no idioma do e-mail, mesmo num navegador sem a escolha guardada
    appUrl: `${base}/dashboard?lang=${normalizeLang(user.language)}`,
    unsubscribeUrl: `${base}/digest/unsubscribe?token=${encodeURIComponent(createUnsubscribeToken(user.id))}&lang=${normalizeLang(user.language)}`,
  });
}

// Roda o envio da semana. Idempotente: (userId, weekKey) é único no banco,
// então chamar duas vezes não manda dois e-mails para ninguém.
async function runWeeklyDigest({ now = new Date(), send = sendEmail } = {}) {
  const today = todayInAppZone(now);
  const weekKey = weekKeyOf(today);

  const users = await prisma.user.findMany({
    where: { weeklyDigest: true, digestLogs: { none: { weekKey } } },
    select: { id: true, name: true, email: true, language: true },
    orderBy: { createdAt: 'asc' },
    take: BATCH_SIZE,
  });

  const result = { week: weekKey, dryRun: !isEmailConfigured(), sent: 0, skipped: 0, failed: 0 };

  for (const user of users) {
    // Reserva a vaga antes de enviar. Se outra chamada já reservou, o banco recusa (P2002).
    let log;
    try {
      log = await prisma.digestLog.create({ data: { userId: user.id, weekKey } });
    } catch (error) {
      if (error.code === 'P2002') {
        result.skipped += 1;
        continue;
      }
      throw error;
    }

    try {
      const digest = await composeDigest(user, today);
      const delivery = await send({ to: user.email, subject: digest.subject, html: digest.html, text: digest.text });
      // "simulated" quando não há provedor configurado: o registro não finge que saiu e-mail
      const status = delivery?.dryRun ? 'simulated' : 'sent';
      await prisma.digestLog.update({ where: { id: log.id }, data: { status } });
      result.sent += 1;
    } catch (error) {
      // Falhou: libera a vaga para a próxima chamada tentar de novo
      console.error(`Resumo semanal falhou para ${user.id}: ${error.message}`);
      await prisma.digestLog.delete({ where: { id: log.id } }).catch(() => {});
      result.failed += 1;
    }
  }

  result.hasMore = users.length === BATCH_SIZE;
  return result;
}

module.exports = {
  BATCH_SIZE,
  weekKeyOf,
  createUnsubscribeToken,
  verifyUnsubscribeToken,
  composeDigest,
  runWeeklyDigest,
};
