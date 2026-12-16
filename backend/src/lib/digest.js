// Monta o texto do resumo semanal. Função pura: recebe os números já
// calculados e devolve assunto, texto puro e HTML. Fácil de testar e de
// mostrar como prévia na tela, sem mandar e-mail nenhum.

const money = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const shortDate = (key) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

const MAX_ITEMS = 3;

// Nome de categoria e descrição de conta vêm do usuário: no HTML
// tudo passa por aqui para ninguém injetar tag no próprio e-mail
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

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
function buildDigest(data) {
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

  const html = renderHtml({ greeting, sections, footer, appUrl: data.appUrl, unsubscribeUrl: data.unsubscribeUrl });

  return { subject, text, html, sections };
}

// HTML de e-mail: tabela e estilo inline, porque muitos clientes ignoram <style>
function renderHtml({ greeting, sections, footer, appUrl, unsubscribeUrl }) {
  const body = sections
    .map(
      (s) => `
      <tr><td style="padding:18px 0 6px;font-size:13px;font-weight:600;color:#16161A;">${escapeHtml(s.title)}</td></tr>
      ${s.lines
        .map(
          (l, i) =>
            `<tr><td style="padding:3px 0;font-size:14px;line-height:1.5;color:${i === 0 ? '#16161A' : '#4A4950'};">${escapeHtml(l)}</td></tr>`,
        )
        .join('')}`,
    )
    .join('');

  return `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#F1F0EC;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F0EC;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:14px;padding:28px;">
  <tr><td style="background:#08080C;border-radius:10px;padding:14px 18px;font-size:18px;font-weight:700;color:#F5F5F4;">Finan<span style="color:#C8F031;">+</span></td></tr>
  <tr><td style="padding-top:14px;font-size:15px;color:#16161A;">${escapeHtml(greeting)}</td></tr>
  ${body}
  <tr><td style="padding-top:24px;">
    <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#08080C;color:#F5F5F4;text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:10px;">Abrir o Finan+</a>
  </td></tr>
  <tr><td style="padding-top:24px;font-size:12px;line-height:1.5;color:#87868F;">
    ${escapeHtml(footer)} <a href="${escapeHtml(unsubscribeUrl)}" style="color:#87868F;">Parar de receber</a>
  </td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

module.exports = { buildDigest, escapeHtml };
