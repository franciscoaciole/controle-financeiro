// Funções puras do "Resumo do mês": não acessam banco nem rede,
// por isso dá para testar tudo com node --test.
// O texto é montado aqui mesmo, a partir dos totais: sem IA, sem custo e sem
// enviar dados para fora do servidor.
const { makeT, moneyFor, localeOf, normalizeLang } = require('./i18n');

const MONTH_REGEX = /^(\d{4})-(0[1-9]|1[0-2])$/;

// "2026-10" -> { start: 2026-10-01, end: 2026-11-01, prevStart: 2026-09-01 } (UTC)
// As datas do app são gravadas como dia de calendário em UTC.
function parseMonth(value) {
  if (typeof value !== 'string') return null;
  const match = MONTH_REGEX.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (year < 2000 || year > 2100) return null;

  return {
    key: value,
    start: new Date(Date.UTC(year, monthIndex, 1)),
    end: new Date(Date.UTC(year, monthIndex + 1, 1)),
    prevStart: new Date(Date.UTC(year, monthIndex - 1, 1)),
  };
}

const round2 = (n) => Math.round(n * 100) / 100;

function totals(transactions) {
  let income = 0;
  let expense = 0;
  const byCategory = {};

  for (const t of transactions) {
    const amount = Number(t.amount);
    if (t.category.type === 'INCOME') {
      income += amount;
    } else if (t.category.type === 'EXPENSE') {
      expense += amount;
      byCategory[t.category.name] = (byCategory[t.category.name] || 0) + amount;
    }
  }

  return { income, expense, byCategory };
}

// Só números agregados: nenhuma descrição de transação entra no resumo.
function buildMonthStats(monthTransactions, previousTransactions) {
  const current = totals(monthTransactions);
  const previous = totals(previousTransactions);

  const expensesByCategory = Object.entries(current.byCategory)
    .map(([name, total]) => {
      const before = previous.byCategory[name] || 0;
      return {
        name,
        total: round2(total),
        share: current.expense > 0 ? round2((total / current.expense) * 100) : 0,
        previousTotal: round2(before),
        changePct: before > 0 ? round2(((total - before) / before) * 100) : null,
      };
    })
    .sort((a, b) => b.total - a.total);

  const savingsRate =
    current.income > 0
      ? round2(((current.income - current.expense) / current.income) * 100)
      : null;

  return {
    transactionCount: monthTransactions.length,
    income: round2(current.income),
    expense: round2(current.expense),
    balance: round2(current.income - current.expense),
    savingsRate,
    expensesByCategory,
    previousMonth: {
      hasData: previousTransactions.length > 0,
      income: round2(previous.income),
      expense: round2(previous.expense),
    },
  };
}

// ---- Texto do resumo ----
// Frases inteiras por caso e no idioma da pessoa (lib/i18n): a ordem das
// palavras muda entre idiomas. O mesmo texto da demo (frontend/src/lib/demo/monthSummary.js).

// O Intl já põe um espaço não separável entre "R$" e o número:
// ele é mantido de propósito, para o valor nunca quebrar em duas linhas.
function textTools(lang) {
  const tag = localeOf(lang);
  return {
    t: makeT(lang),
    money: moneyFor(lang),
    pct: (n) => `${n.toLocaleString(normalizeLang(lang) === 'en' ? 'en-US' : 'pt-BR', { maximumFractionDigits: 1 })}%`,
    monthName: (monthKey) => {
      const [year, month] = monthKey.split('-').map(Number);
      return new Date(Date.UTC(year, month - 1, 1)).toLocaleDateString(tag, { month: 'long', timeZone: 'UTC' });
    },
  };
}

function previousMonthKey(monthKey) {
  const [year, month] = monthKey.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 2, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

// Categoria com o maior aumento em reais em relação ao mês anterior
function biggestIncrease(stats) {
  let best = null;
  for (const c of stats.expensesByCategory) {
    if (c.changePct === null || c.changePct <= 0) continue;
    const diff = c.total - c.previousTotal;
    if (!best || diff > best.total - best.previousTotal) best = c;
  }
  return best;
}

// ongoing = o mês ainda não terminou (mês atual): o texto fala em "até agora"
function overviewParagraph(monthKey, stats, ongoing, L) {
  const { t, money, pct, monthName } = L;
  const parts = [];
  const name = monthName(monthKey);
  const v = { mes: name, receita: money(stats.income), despesa: money(stats.expense) };

  // Frase inteira por caso: a ordem das palavras muda entre idiomas
  if (stats.income > 0 && stats.expense > 0) {
    parts.push(
      ongoing
        ? t('Até agora, em {mes}, você recebeu {receita} e gastou {despesa}.', v)
        : t('Em {mes} você recebeu {receita} e gastou {despesa}.', v),
    );
  } else if (stats.income > 0) {
    parts.push(
      ongoing
        ? t('Até agora, em {mes}, você recebeu {receita} e não registrou despesas.', v)
        : t('Em {mes} você recebeu {receita} e não registrou despesas.', v),
    );
  } else {
    parts.push(
      ongoing
        ? t('Até agora, em {mes}, você gastou {despesa} e não registrou receitas.', v)
        : t('Em {mes} você gastou {despesa} e não registrou receitas.', v),
    );
  }

  if (stats.income > 0 && stats.balance >= 0) {
    parts.push(
      ongoing
        ? t('Por enquanto sobram {valor}, ou {pct} da renda.', { valor: money(stats.balance), pct: pct(stats.savingsRate) })
        : t('Sobraram {valor}, ou {pct} da renda.', { valor: money(stats.balance), pct: pct(stats.savingsRate) }),
    );
  } else if (stats.income > 0) {
    parts.push(
      ongoing
        ? t('Por enquanto as despesas passam as receitas em {valor}.', { valor: money(-stats.balance) })
        : t('As despesas passaram as receitas em {valor}.', { valor: money(-stats.balance) }),
    );
  }

  return parts.join(' ');
}

function highlightsParagraph(monthKey, stats, ongoing, L) {
  const { t, money, pct, monthName } = L;
  const top = stats.expensesByCategory[0];
  if (!top) {
    return ongoing
      ? t('Ainda não há despesas registradas neste mês.')
      : t('Não houve despesas no mês, então não há destaques de gastos.');
  }

  const topVars = { categoria: top.name, valor: money(top.total), pct: pct(top.share) };
  const parts = [
    ongoing
      ? t('O maior gasto até agora é {categoria}, com {valor} ({pct} das despesas).', topVars)
      : t('O maior gasto foi {categoria}, com {valor} ({pct} das despesas).', topVars),
  ];

  // Comparar alguns dias com um mês inteiro daria quedas enganosas
  // (ex.: "caíram 97%"); a comparação só aparece com o mês fechado.
  if (ongoing) {
    parts.push(t('A comparação com o mês anterior aparece quando o mês terminar.'));
    return parts.join(' ');
  }

  const prev = stats.previousMonth;
  if (!prev.hasData) {
    parts.push(t('Não há transações no mês anterior para comparar.'));
    return parts.join(' ');
  }

  const prevName = monthName(previousMonthKey(monthKey));
  if (prev.expense > 0) {
    const change = round2(((stats.expense - prev.expense) / prev.expense) * 100);
    if (change > 0) {
      parts.push(t('No total, as despesas subiram {pct} em relação a {mes}.', { pct: pct(change), mes: prevName }));
    } else if (change < 0) {
      parts.push(t('No total, as despesas caíram {pct} em relação a {mes}.', { pct: pct(-change), mes: prevName }));
    } else {
      parts.push(t('No total, as despesas ficaram iguais às de {mes}.', { mes: prevName }));
    }
  }

  const increase = biggestIncrease(stats);
  if (increase) {
    parts.push(
      t('O maior aumento foi em {categoria}: de {antes} para {agora}.', {
        categoria: increase.name,
        antes: money(increase.previousTotal),
        agora: money(increase.total),
      }),
    );
  }

  return parts.join(' ');
}

function suggestionParagraph(stats, ongoing, L) {
  const { t } = L;
  const top = stats.expensesByCategory[0];
  const increase = ongoing ? null : biggestIncrease(stats);
  if (!top) {
    return ongoing
      ? t('Até o fim do mês, continue registrando receitas e despesas para acompanhar a evolução.')
      : t('Para o próximo mês, continue registrando receitas e despesas para acompanhar a evolução.');
  }
  // Sem receita lançada não dá para dizer que o mês "fechou no vermelho":
  // o mais provável é a renda só não ter sido registrada.
  if (stats.income === 0) {
    return ongoing
      ? t('Até o fim do mês, registre também suas receitas para ver quanto sobra depois dos gastos.')
      : t('Para o próximo mês, registre também suas receitas para ver quanto sobra depois dos gastos.');
  }
  if (stats.balance < 0) {
    return ongoing
      ? t('Até o fim do mês, vale rever os gastos com {categoria}, a categoria que mais pesou, para fechar no azul.', { categoria: top.name })
      : t('Para o próximo mês, vale rever os gastos com {categoria}, a categoria que mais pesou, para fechar no azul.', { categoria: top.name });
  }
  if (increase && increase.changePct >= 20) {
    return t('Para o próximo mês, vale acompanhar {categoria}, que teve o maior aumento.', { categoria: increase.name });
  }
  if (stats.savingsRate !== null && stats.savingsRate < 10) {
    return ongoing
      ? t('Até o fim do mês, tente separar uma parte da renda antes dos próximos gastos.')
      : t('Para o próximo mês, tente separar uma parte da renda logo que ela entrar, antes dos gastos.');
  }
  if (top.share >= 50) {
    return ongoing
      ? t('Até o fim do mês, vale acompanhar {categoria}, que já concentra mais da metade dos gastos.', { categoria: top.name })
      : t('{categoria} concentrou mais da metade dos gastos. Um teto para essa categoria pode ajudar no próximo mês.', { categoria: top.name });
  }
  return ongoing
    ? t('Até o fim do mês, mantenha o ritmo e continue registrando seus gastos.')
    : t('Bom mês: mantenha o ritmo e continue registrando seus gastos para comparar no próximo mês.');
}

// 3 parágrafos separados por linha em branco: panorama, destaques e sugestão.
// ongoing: true quando o mês ainda está em andamento (mês atual). lang: pt, en ou es.
function buildSummaryText(monthKey, stats, { ongoing = false, lang = 'pt' } = {}) {
  const L = textTools(lang);
  return [
    overviewParagraph(monthKey, stats, ongoing, L),
    highlightsParagraph(monthKey, stats, ongoing, L),
    suggestionParagraph(stats, ongoing, L),
  ].join('\n\n');
}

module.exports = {
  parseMonth,
  buildMonthStats,
  buildSummaryText,
};
