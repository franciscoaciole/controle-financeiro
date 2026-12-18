// Medição de uso do Finan+, feita no próprio servidor (sem ferramenta de terceiros).
//
// O que é guardado: para cada pessoa, os dias em que ela usou o app e quantos
// lançamentos fez à mão em cada dia. Nada do gasto em si (valor, descrição,
// categoria) entra aqui. Isso basta para responder "os testadores voltam?":
// dias ativos, retenção D1/D7/D30 e registros por dia.
//
// Gravar uso nunca pode atrapalhar o app: tudo aqui engole o próprio erro.
const prisma = require('./prisma');
const { todayInAppZone, dayKey, addDays, daysBetween } = require('./dates');

// Uma gravação por pessoa por dia por processo: o resto das requisições do
// dia não toca no banco. O conjunto zera quando o dia vira.
let seenDay = null;
const seen = new Set();

function today(now = new Date()) {
  return dayKey(todayInAppZone(now));
}

function logFailure(what, error) {
  console.error(`Medição de uso (${what}) falhou:`, error && error.message);
}

// Marca que a pessoa usou o app hoje. Chamado pelo authMiddleware sem await.
async function recordActive(userId, now = new Date()) {
  const day = today(now);
  if (seenDay !== day) {
    seenDay = day;
    seen.clear();
  }
  const key = `${userId}:${day}`;
  if (seen.has(key)) return;
  seen.add(key);
  try {
    await prisma.usageDay.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day },
      update: {},
    });
  } catch (error) {
    seen.delete(key); // tenta de novo na próxima requisição
    logFailure('dia ativo', error);
  }
}

// Soma um lançamento feito à mão hoje (registro manual ou conta fixa paga).
async function recordEntry(userId, now = new Date()) {
  const day = today(now);
  try {
    await prisma.usageDay.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, entries: 1 },
      update: { entries: { increment: 1 } },
    });
  } catch (error) {
    logFailure('lançamento', error);
  }
}

// Janelas de retenção, em dias depois do cadastro (dia 0 = dia do cadastro).
// Janela em vez de dia exato: com poucos testadores, "voltou na segunda semana"
// diz mais do que "abriu exatamente no 7º dia".
const RETENTION_WINDOWS = [
  { key: 'd1', from: 1, to: 1 },
  { key: 'd7', from: 7, to: 13 },
  { key: 'd30', from: 30, to: 36 },
];

const SERIES_DAYS = 14;

// Conta tudo a partir dos dados crus. Função pura: fácil de testar.
// users: [{ id, createdAt }], usage: [{ userId, day, entries }]
function computeMetrics({ users, usage, waitlistCount = 0, now = new Date() }) {
  const todayDate = todayInAppZone(now);
  const todayKey = dayKey(todayDate);
  const weekStart = dayKey(addDays(todayDate, -6));

  const byUser = new Map(users.map((u) => [u.id, new Map()]));
  for (const row of usage) {
    const days = byUser.get(row.userId);
    if (days) days.set(row.day, row.entries || 0);
  }

  const people = [...users]
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
    .map((u, index) => {
      const days = byUser.get(u.id);
      const signup = todayInAppZone(new Date(u.createdAt));
      const keys = [...days.keys()].sort();
      let entries = 0;
      for (const n of days.values()) entries += n;
      return {
        label: `Pessoa ${index + 1}`,
        signupDay: dayKey(signup),
        daysSinceSignup: daysBetween(signup, todayDate),
        activeDays: keys.length,
        activeLast7: keys.filter((d) => d >= weekStart && d <= todayKey).length,
        entries,
        lastActive: keys.length ? keys[keys.length - 1] : null,
        _signup: signup,
        _days: days,
      };
    });

  const retention = {};
  for (const w of RETENTION_WINDOWS) {
    let eligible = 0;
    let retained = 0;
    for (const p of people) {
      if (p.daysSinceSignup < w.from) continue;
      eligible += 1;
      for (let d = w.from; d <= w.to; d += 1) {
        if (p._days.has(dayKey(addDays(p._signup, d)))) {
          retained += 1;
          break;
        }
      }
    }
    retention[w.key] = {
      from: w.from,
      to: w.to,
      eligible,
      retained,
      rate: eligible ? retained / eligible : null,
    };
  }

  const series = [];
  for (let i = SERIES_DAYS - 1; i >= 0; i -= 1) {
    const day = dayKey(addDays(todayDate, -i));
    let active = 0;
    let entries = 0;
    for (const p of people) {
      if (p._days.has(day)) {
        active += 1;
        entries += p._days.get(day);
      }
    }
    series.push({ day, active, entries });
  }

  const activeToday = people.filter((p) => p._days.has(todayKey)).length;
  const activeLast7 = people.filter((p) => p.activeLast7 > 0).length;
  const avgDaysPerWeek = activeLast7
    ? people.reduce((sum, p) => sum + p.activeLast7, 0) / activeLast7
    : 0;

  return {
    today: todayKey,
    totals: {
      people: people.length,
      activeToday,
      activeLast7,
      avgDaysPerWeek: Math.round(avgDaysPerWeek * 10) / 10,
      waitlist: waitlistCount,
    },
    retention,
    series,
    people: people.map(({ _signup, _days, ...rest }) => rest),
  };
}

// E-mails com acesso aos números (variável ADMIN_EMAILS, separados por vírgula)
function adminEmails() {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

function isAdminEmail(email) {
  return Boolean(email) && adminEmails().includes(String(email).toLowerCase());
}

module.exports = {
  recordActive,
  recordEntry,
  computeMetrics,
  isAdminEmail,
  adminEmails,
  RETENTION_WINDOWS,
};
