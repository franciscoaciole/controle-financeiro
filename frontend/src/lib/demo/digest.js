// Cópia, para a demo, do texto do resumo semanal do servidor
// (backend/src/lib/digest.js), sem a parte de HTML. Se mudar lá, mude aqui também.

const money = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const shortDate = (key) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const MAX_ITEMS = 3;

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || '';
}

function weekLine(week) {
  if (week.count === 0) return 'Nenhum lançamento nos últimos 7 dias.';
  let line = `Você gastou ${money(week.expense)} em ${plural(week.count, 'lançamento', 'lançamentos')}`;
  if (week.previousExpense > 0) {
    const diff = week.expense - week.previousExpense;
    if (Math.abs(diff) >= 0.01) {
      line += `, ${money(Math.abs(diff))} ${diff < 0 ? 'a menos' : 'a mais'} que na semana anterior`;
    }
  }
  line += '.';
  if (week.income > 0) line += ` Entraram ${money(week.income)}.`;
  return line;
}

function budgetLine(item) {
  if (item.status === 'over') return `${item.categoryName}: passou ${money(-item.remaining)} do limite`;
  return `${item.categoryName}: faltam ${money(item.remaining)} (${Math.round(item.percent)}% usado)`;
}

function billLine(item) {
  const weekday = WEEKDAYS[new Date(`${item.dueDate}T00:00:00Z`).getUTCDay()];
  let when;
  if (item.status === 'overdue') when = `venceu dia ${shortDate(item.dueDate)}`;
  else if (item.daysUntil === 0) when = 'vence hoje';
  else when = `vence ${weekday} (${shortDate(item.dueDate)})`;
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
    title: `Últimos 7 dias (${shortDate(data.weekStart)} a ${shortDate(data.weekEnd)})`,
    lines: [
      weekLine(week),
      ...week.topCategories.slice(0, MAX_ITEMS).map((c) => `${c.name}: ${money(c.amount)}`),
    ],
  });

  if (budget && budget.items.length > 0) {
    const tight = budget.items.filter((i) => i.status !== 'ok').slice(0, MAX_ITEMS);
    sections.push({
      title: 'Orçamento do mês',
      lines:
        tight.length > 0
          ? tight.map(budgetLine)
          : [`Todas as categorias dentro do limite. Sobram ${money(budget.totals.remaining)} no mês.`],
    });
  }

  const due = (bills?.items || []).filter(
    (i) => i.active && ['overdue', 'due_today', 'due_soon'].includes(i.status),
  );
  if (bills && bills.items.length > 0) {
    sections.push({
      title: 'Contas desta semana',
      lines: due.length > 0 ? due.map(billLine) : ['Nenhuma conta fixa vence nos próximos 7 dias.'],
    });
  }

  let subject = `Sua semana no Finan+: ${money(week.expense)} em gastos`;
  if (due.length > 0) subject += ` e ${plural(due.length, 'conta', 'contas')} para pagar`;

  const greeting = firstName(data.name) ? `Oi, ${firstName(data.name)}.` : 'Oi.';
  const footer = 'Você recebe este resumo porque ligou o resumo semanal no Finan+.';

  const text = [
    greeting,
    '',
    ...sections.flatMap((s) => [s.title, ...s.lines.map((l) => `- ${l}`), '']),
    `Abrir o Finan+: ${data.appUrl}`,
    '',
    footer,
    `Parar de receber: ${data.unsubscribeUrl}`,
  ].join('\n');

  return { subject, text, greeting, sections };
}

