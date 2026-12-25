// Cópia, para a demo, do texto do resumo semanal do servidor
// (backend/src/lib/digest.js), sem a parte de HTML. Se mudar lá, mude aqui também.

import { t, msg, getLang, locale } from '../../i18n/idioma.js';

const money = (n) => n.toLocaleString(locale(), { style: 'currency', currency: 'BRL' });
// Dia/mês em português e espanhol; mês/dia em inglês (EUA)
const shortDate = (key) =>
  getLang() === 'en' ? `${key.slice(5, 7)}/${key.slice(8, 10)}` : `${key.slice(8, 10)}/${key.slice(5, 7)}`;
const WEEKDAYS = [msg('domingo'), msg('segunda'), msg('terça'), msg('quarta'), msg('quinta'), msg('sexta'), msg('sábado')];

const MAX_ITEMS = 3;

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || '';
}

function weekLine(week) {
  if (week.count === 0) return t('Nenhum lançamento nos últimos 7 dias.');
  const v = { valor: money(week.expense), n: week.count };
  const diff = week.previousExpense > 0 ? week.expense - week.previousExpense : 0;
  let line;
  // Frase inteira por caso: a ordem das palavras muda entre idiomas
  if (Math.abs(diff) >= 0.01) {
    const vd = { ...v, diferenca: money(Math.abs(diff)) };
    if (diff < 0) {
      line =
        week.count === 1
          ? t('Você gastou {valor} em {n} lançamento, {diferenca} a menos que na semana anterior.', vd)
          : t('Você gastou {valor} em {n} lançamentos, {diferenca} a menos que na semana anterior.', vd);
    } else {
      line =
        week.count === 1
          ? t('Você gastou {valor} em {n} lançamento, {diferenca} a mais que na semana anterior.', vd)
          : t('Você gastou {valor} em {n} lançamentos, {diferenca} a mais que na semana anterior.', vd);
    }
  } else {
    line =
      week.count === 1
        ? t('Você gastou {valor} em {n} lançamento.', v)
        : t('Você gastou {valor} em {n} lançamentos.', v);
  }
  if (week.income > 0) line += ` ${t('Entraram {valor}.', { valor: money(week.income) })}`;
  return line;
}

function budgetLine(item) {
  if (item.status === 'over') {
    return t('{categoria}: passou {valor} do limite', { categoria: item.categoryName, valor: money(-item.remaining) });
  }
  return t('{categoria}: faltam {valor} ({pct}% usado)', {
    categoria: item.categoryName,
    valor: money(item.remaining),
    pct: Math.round(item.percent),
  });
}

function billLine(item) {
  const weekday = WEEKDAYS[new Date(`${item.dueDate}T00:00:00Z`).getUTCDay()];
  let when;
  if (item.status === 'overdue') when = t('venceu dia {data}', { data: shortDate(item.dueDate) });
  else if (item.daysUntil === 0) when = t('vence hoje');
  else when = t('vence {dia} ({data})', { dia: t(weekday), data: shortDate(item.dueDate) });
  return `${item.description}, ${money(item.amount)}, ${when}`;
}

// data: {
//   name, weekStart, weekEnd (AAAA-MM-DD),
//   week: { expense, income, count, previousExpense, topCategories: [{ name, amount }] },
//   budget: relatório de orçamento ({ items, totals }),
//   bills: visão das contas fixas ({ items, totals }),
//   appUrl, unsubscribeUrl
// }
export function buildDigest(data) {
  const { week, budget, bills } = data;
  const sections = [];

  sections.push({
    title: t('Últimos 7 dias ({inicio} a {fim})', { inicio: shortDate(data.weekStart), fim: shortDate(data.weekEnd) }),
    lines: [
      weekLine(week),
      ...week.topCategories.slice(0, MAX_ITEMS).map((c) => `${c.name}: ${money(c.amount)}`),
    ],
  });

  if (budget && budget.items.length > 0) {
    const tight = budget.items.filter((i) => i.status !== 'ok').slice(0, MAX_ITEMS);
    sections.push({
      title: t('Orçamento do mês'),
      lines:
        tight.length > 0
          ? tight.map(budgetLine)
          : [t('Todas as categorias dentro do limite. Sobram {valor} no mês.', { valor: money(budget.totals.remaining) })],
    });
  }

  const due = (bills?.items || []).filter(
    (i) => i.active && ['overdue', 'due_today', 'due_soon'].includes(i.status),
  );
  if (bills && bills.items.length > 0) {
    sections.push({
      title: t('Contas desta semana'),
      lines: due.length > 0 ? due.map(billLine) : [t('Nenhuma conta fixa vence nos próximos 7 dias.')],
    });
  }

  const spent = money(week.expense);
  let subject;
  if (due.length === 0) subject = t('Sua semana no Finan+: {valor} em gastos', { valor: spent });
  else if (due.length === 1) {
    subject = t('Sua semana no Finan+: {valor} em gastos e {n} conta para pagar', { valor: spent, n: due.length });
  } else {
    subject = t('Sua semana no Finan+: {valor} em gastos e {n} contas para pagar', { valor: spent, n: due.length });
  }

  const greeting = firstName(data.name) ? t('Oi, {nome}.', { nome: firstName(data.name) }) : t('Oi.');
  const footer = t('Você recebe este resumo porque ligou o resumo semanal no Finan+.');

  const text = [
    greeting,
    '',
    ...sections.flatMap((s) => [s.title, ...s.lines.map((l) => `- ${l}`), '']),
    t('Abrir o Finan+: {link}', { link: data.appUrl }),
    '',
    footer,
    t('Parar de receber: {link}', { link: data.unsubscribeUrl }),
  ].join('\n');

  return { subject, text, greeting, sections };
}

