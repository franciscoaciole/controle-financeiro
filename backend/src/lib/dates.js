// "Hoje" do ponto de vista de quem usa o app.
// As transações são gravadas como dia de calendário em UTC (meia-noite UTC).
// Só que às 22h no Brasil já é o dia seguinte em UTC: se o servidor usasse
// o relógio UTC, uma conta que vence "hoje" apareceria como vencida.
// Por isso o dia de hoje é lido no fuso do app (padrão: São Paulo).

const DEFAULT_TIMEZONE = 'America/Sao_Paulo';

function appTimezone() {
  return process.env.APP_TIMEZONE || DEFAULT_TIMEZONE;
}

// Data de hoje no fuso do app, como dia de calendário em UTC (00:00Z).
function todayInAppZone(now = new Date(), timeZone = appTimezone()) {
  // en-CA formata como AAAA-MM-DD
  const key = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return new Date(`${key}T00:00:00.000Z`);
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayKey(date) {
  return date.toISOString().slice(0, 10);
}

function monthKeyOf(date) {
  return dayKey(date).slice(0, 7);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

// Diferença em dias inteiros entre dois dias de calendário (b - a)
function daysBetween(a, b) {
  return Math.round((b.getTime() - a.getTime()) / DAY_MS);
}

function daysInMonth(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

module.exports = {
  DAY_MS,
  appTimezone,
  todayInAppZone,
  dayKey,
  monthKeyOf,
  addDays,
  daysBetween,
  daysInMonth,
};
