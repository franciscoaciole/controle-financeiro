// Dados fictícios da demo: 4 meses de uma vida financeira plausível,
// sempre contados a partir de "hoje" para a demo nunca parecer velha.
// Gerador com semente fixa: a mesma data gera sempre os mesmos dados (testável).
// Os textos ficam em português nas listas (servem de chave) e saem no idioma
// atual na hora de montar os dados, quando a demo começa.
import { t, msg } from '../../i18n/idioma.js';

const CATEGORIES = [
  { name: msg('Salário'), type: 'INCOME' },
  { name: msg('Freelas'), type: 'INCOME' },
  { name: msg('Alimentação'), type: 'EXPENSE' },
  { name: msg('Transporte'), type: 'EXPENSE' },
  { name: msg('Moradia'), type: 'EXPENSE' },
  { name: msg('Saúde'), type: 'EXPENSE' },
  { name: msg('Assinaturas'), type: 'EXPENSE' },
  { name: msg('Lazer'), type: 'EXPENSE' },
];

// Lançamentos que se repetem todo mês: [dia, descrição, categoria, valor base, variação]
const MONTHLY = [
  [5, msg('Salário'), msg('Salário'), 4200, 0],
  [8, msg('Aluguel'), msg('Moradia'), 1150, 0],
  [10, msg('Conta de luz'), msg('Moradia'), 142, 40],
  [12, msg('Internet fibra'), msg('Moradia'), 99.9, 0],
  [15, 'Spotify', msg('Assinaturas'), 21.9, 0],
  [15, 'Netflix', msg('Assinaturas'), 44.9, 0],
  [20, msg('Plano de saúde'), msg('Saúde'), 189, 0],
];

// Lançamentos do dia a dia: [descrição, categoria, mínimo, máximo, vezes por mês]
const DAILY = [
  [msg('Mercado'), msg('Alimentação'), 60, 260, 4],
  ['iFood', msg('Alimentação'), 32, 78, 4],
  [msg('Padaria'), msg('Alimentação'), 9, 28, 5],
  ['Uber', msg('Transporte'), 12, 38, 6],
  [msg('Gasolina'), msg('Transporte'), 120, 210, 2],
  [msg('Farmácia'), msg('Saúde'), 18, 90, 1],
  [msg('Cinema'), msg('Lazer'), 28, 60, 1],
  [msg('Bar com amigos'), msg('Lazer'), 45, 140, 2],
];

// Limite mensal por categoria: [categoria, valor]
const BUDGETS = [
  [msg('Alimentação'), 1000],
  [msg('Transporte'), 420],
  [msg('Assinaturas'), 100],
  [msg('Lazer'), 250],
];

// Contas fixas cadastradas: as despesas de MONTHLY (o salário fica de fora)
const BILLS = [msg('Aluguel'), msg('Conta de luz'), msg('Internet fibra'), 'Spotify', 'Netflix', msg('Plano de saúde')];

const FREELAS = [msg('Freela: landing page'), msg('Freela: ajuste em site'), msg('Freela: planilha automatizada')];

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const pad = (n) => String(n).padStart(2, '0');
const isoDay = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;

export function buildDemoData(now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const random = rng(year * 100 + month);
  const createdAt = new Date(Date.UTC(year, month - 4, 1)).toISOString();

  const categories = CATEGORIES.map((c, i) => ({
    id: `demo-cat-${i + 1}`,
    name: t(c.name),
    type: c.type,
    createdAt,
    userId: 'demo',
  }));
  // Chave em português (o nome das listas acima), valor já no idioma atual
  const byName = Object.fromEntries(CATEGORIES.map((c, i) => [c.name, categories[i]]));

  const transactions = [];
  let next = 1;
  function add(y, m, d, description, categoryName, amount) {
    const id = `demo-tx-${next++}`;
    transactions.push({
      id,
      description: t(description),
      amount: (Math.round(amount * 100) / 100).toFixed(2),
      date: `${isoDay(y, m, d)}T00:00:00.000Z`,
      createdAt,
      userId: 'demo',
      categoryId: byName[categoryName].id,
    });
    return id;
  }

  // Pagamentos das contas fixas deste mês: ligados às transações já lançadas
  const paidThisMonth = {};

  // 3 meses fechados + o mês atual até hoje
  for (let offset = 3; offset >= 0; offset -= 1) {
    const ref = new Date(year, month - offset, 1);
    const y = ref.getFullYear();
    const m = ref.getMonth();
    const lastDay = offset === 0 ? today : new Date(y, m + 1, 0).getDate();

    for (const [day, description, category, base, spread] of MONTHLY) {
      if (day > lastDay) continue;
      const id = add(y, m, day, description, category, base + random() * spread);
      if (offset === 0) paidThisMonth[description] = id;
    }

    for (const [description, category, min, max, times] of DAILY) {
      // mês atual ainda não terminou: menos lançamentos, na proporção dos dias
      const count = offset === 0 ? Math.round((times * lastDay) / 30) : times;
      // no mês atual, o dia de hoje começa sem gastos avulsos: a demo abre com o "pode gastar hoje" cheio
      const lastRandomDay = offset === 0 ? Math.max(1, lastDay - 1) : lastDay;
      for (let i = 0; i < count; i += 1) {
        const day = 1 + Math.floor(random() * lastRandomDay);
        add(y, m, day, description, category, min + random() * (max - min));
      }
    }

    // freela em meses alternados (o "extra" que aparece no resumo)
    if (offset % 2 === 1 && lastDay >= 18) {
      add(y, m, 18, FREELAS[offset % FREELAS.length], 'Freelas', 600 + random() * 500);
    }
  }

  transactions.sort((a, b) => b.date.localeCompare(a.date));

  // Limites mensais: uns folgados, um apertado e um estourado, para a tela ter o que mostrar
  const budgets = BUDGETS.map(([categoryName, amount]) => ({
    categoryId: byName[categoryName].id,
    amount: amount.toFixed(2),
    userId: 'demo',
  }));

  const thisMonth = `${year}-${pad(month + 1)}`;
  const bills = [];
  const billPayments = [];
  BILLS.forEach((description, i) => {
    const [dueDay, , categoryName, base] = MONTHLY.find((row) => row[1] === description);
    const id = `demo-bill-${i + 1}`;
    bills.push({
      id,
      description: t(description),
      amount: base.toFixed(2),
      dueDay,
      active: true,
      createdAt,
      userId: 'demo',
      categoryId: byName[categoryName].id,
    });
    if (paidThisMonth[description]) {
      billPayments.push({ id: `demo-pay-${i + 1}`, billId: id, month: thisMonth, transactionId: paidThisMonth[description] });
    }
  });

  return { categories, transactions, budgets, bills, billPayments, nextId: next };
}
