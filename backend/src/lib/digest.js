// Monta o texto do resumo semanal. Função pura: recebe os números já
// calculados e devolve assunto, texto puro e HTML. Fácil de testar e de
// mostrar como prévia na tela, sem mandar e-mail nenhum.
// O texto sai no idioma da pessoa (data.lang: pt, en ou es; ver lib/i18n.js).
// A demo do app tem uma cópia deste texto: frontend/src/lib/demo/digest.js.

const { makeT, moneyFor, normalizeLang, localeOf, categoryLabel } = require('./i18n');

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

// Ferramentas de texto no idioma pedido
function textTools(lang) {
  const t = makeT(lang);
  const money = moneyFor(lang);
  // Dia/mês em português e espanhol; mês/dia em inglês (EUA)
  const shortDate = (key) =>
    normalizeLang(lang) === 'en' ? `${key.slice(5, 7)}/${key.slice(8, 10)}` : `${key.slice(8, 10)}/${key.slice(5, 7)}`;
  return { t, money, shortDate, lang: normalizeLang(lang) };
}

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || '';
}

function weekLine(week, { t, money }) {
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

function budgetLine(item, { t, money, lang }) {
  const categoria = categoryLabel(item.categoryName, lang);
  if (item.status === 'over') {
    return t('{categoria}: passou {valor} do limite', { categoria, valor: money(-item.remaining) });
  }
  return t('{categoria}: faltam {valor} ({pct}% usado)', {
    categoria,
    valor: money(item.remaining),
    pct: Math.round(item.percent),
  });
}

function billLine(item, { t, money, shortDate }) {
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
function buildDigest(data) {
  const { week, budget, bills } = data;
  const lang = normalizeLang(data.lang);
  const L = textTools(lang);
  const { t, money, shortDate } = L;
  const sections = [];

  sections.push({
    title: t('Últimos 7 dias ({inicio} a {fim})', { inicio: shortDate(data.weekStart), fim: shortDate(data.weekEnd) }),
    lines: [
      weekLine(week, L),
      ...week.topCategories.slice(0, MAX_ITEMS).map((c) => `${categoryLabel(c.name, lang)}: ${money(c.amount)}`),
    ],
  });

  if (budget && budget.items.length > 0) {
    const tight = budget.items.filter((i) => i.status !== 'ok').slice(0, MAX_ITEMS);
    sections.push({
      title: t('Orçamento do mês'),
      lines:
        tight.length > 0
          ? tight.map((i) => budgetLine(i, L))
          : [t('Todas as categorias dentro do limite. Sobram {valor} no mês.', { valor: money(budget.totals.remaining) })],
    });
  }

  const due = (bills?.items || []).filter(
    (i) => i.active && ['overdue', 'due_today', 'due_soon'].includes(i.status),
  );
  if (bills && bills.items.length > 0) {
    sections.push({
      title: t('Contas desta semana'),
      lines: due.length > 0 ? due.map((i) => billLine(i, L)) : [t('Nenhuma conta fixa vence nos próximos 7 dias.')],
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

  const html = renderHtml({
    lang,
    t,
    greeting,
    sections,
    footer,
    appUrl: data.appUrl,
    unsubscribeUrl: data.unsubscribeUrl,
  });

  return { subject, text, html, sections };
}

// HTML de e-mail: tabela e estilo inline, porque muitos clientes ignoram <style>
function renderHtml({ lang, t, greeting, sections, footer, appUrl, unsubscribeUrl }) {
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
<html lang="${localeOf(lang)}"><body style="margin:0;background:#F1F0EC;font-family:Arial,Helvetica,sans-serif;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F1F0EC;padding:24px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:14px;padding:28px;">
  <tr><td style="background:#08080C;border-radius:10px;padding:14px 18px;font-size:18px;font-weight:700;color:#F5F5F4;">Finan<span style="color:#C8F031;">+</span></td></tr>
  <tr><td style="padding-top:14px;font-size:15px;color:#16161A;">${escapeHtml(greeting)}</td></tr>
  ${body}
  <tr><td style="padding-top:24px;">
    <a href="${escapeHtml(appUrl)}" style="display:inline-block;background:#08080C;color:#F5F5F4;text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:10px;">${escapeHtml(t('Abrir o Finan+'))}</a>
  </td></tr>
  <tr><td style="padding-top:24px;font-size:12px;line-height:1.5;color:#87868F;">
    ${escapeHtml(footer)} <a href="${escapeHtml(unsubscribeUrl)}" style="color:#87868F;">${escapeHtml(t('Parar de receber'))}</a>
  </td></tr>
</table>
</td></tr>
</table>
</body></html>`;
}

module.exports = { buildDigest, escapeHtml };
