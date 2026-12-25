// "Servidor de mentira" do modo demo: responde as mesmas rotas e no mesmo
// formato da API real, mas a partir de dados guardados no navegador.
// Função pura (recebe o banco, devolve resposta e banco novo): testável com node --test.
import { buildDemoData } from './seed.js';
import { parseMonth, currentMonthKey, buildMonthStats, buildSummaryText } from './monthSummary.js';
import { buildBudgetReport } from './budgets.js';
import { buildBillsOverview, nextOccurrence, demoToday } from './bills.js';
import { buildDigest } from './digest.js';
import { handleProfileRequest } from './profile.js';
import { t, locale } from '../../i18n/idioma.js';

const MAX_IMPORT = 500;
const MAX_AMOUNT = 99999999.99;
const VALID_TYPES = ['INCOME', 'EXPENSE'];
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

const ok = (status, data, db) => ({ status, data, db });
const fail = (status, error, db) => ({ status, data: { error }, db });

function parseDescription(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= 100 ? text : null;
}

function parseAmount(value) {
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) return null;
  const rounded = Math.round(n * 100) / 100;
  return rounded >= 0.01 && rounded <= MAX_AMOUNT ? rounded : null;
}

// Guarda a data como o servidor devolve: dia de calendário em UTC
function parseDate(value) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(DATE_RE);
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) {
    return null;
  }
  return check.toISOString();
}

function parseName(value) {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text.length > 0 && text.length <= 40 ? text : null;
}

function withCategory(db, t) {
  return { ...t, category: db.categories.find((c) => c.id === t.categoryId) };
}

// Mesmo formato do back: totais, saldo acumulado por dia (com entradas e
// saídas do dia) e os meses que têm lançamentos, do mais recente para o mais antigo.
function summary(db) {
  const round2 = (n) => Math.round(n * 100) / 100;
  let totalIncome = 0;
  let totalExpense = 0;
  const daily = {};
  for (const t of db.transactions) {
    const type = db.categories.find((c) => c.id === t.categoryId)?.type;
    const amount = Number(t.amount);
    const key = t.date.slice(0, 10);
    daily[key] ??= { income: 0, expense: 0 };
    if (type === 'INCOME') {
      totalIncome += amount;
      daily[key].income += amount;
    } else if (type === 'EXPENSE') {
      totalExpense += amount;
      daily[key].expense += amount;
    }
  }
  let running = 0;
  const dailyData = Object.keys(daily)
    .sort()
    .map((date) => {
      const { income, expense } = daily[date];
      running += income - expense;
      return { date, balance: round2(running), income: round2(income), expense: round2(expense) };
    });
  const months = [...new Set(dailyData.map((d) => d.date.slice(0, 7)))].sort().reverse();
  return {
    totalIncome: round2(totalIncome),
    totalExpense: round2(totalExpense),
    balance: round2(totalIncome - totalExpense),
    dailyData,
    months,
  };
}

// Filtros da listagem, iguais aos do back: month, from/to e limit
function filterList(list, params = {}) {
  const { month, from, to, limit } = params;
  if (month !== undefined) {
    if (!parseMonth(month)) return { error: t('Mês inválido. Use o formato AAAA-MM.') };
    list = list.filter((t) => t.date.slice(0, 7) === month);
  }
  const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
  if (from !== undefined || to !== undefined) {
    if (month !== undefined) return { error: t('Use mês ou intervalo, não os dois.') };
    if ((from !== undefined && !isDay(from)) || (to !== undefined && !isDay(to))) {
      return { error: t('Data inválida. Use o formato AAAA-MM-DD.') };
    }
    if (from !== undefined) list = list.filter((t) => t.date.slice(0, 10) >= from);
    if (to !== undefined) list = list.filter((t) => t.date.slice(0, 10) <= to);
  }
  if (limit !== undefined) {
    const n = Number(limit);
    if (!Number.isInteger(n) || n < 1 || n > 200) return { error: t('O limite deve ser um número de 1 a 200.') };
    list = list.slice(0, n);
  }
  return { list };
}

function monthInsight(db, body, now) {
  const monthKey = body?.month ?? currentMonthKey(now);
  const range = parseMonth(monthKey);
  if (!range) return { status: 400, data: { error: t('Mês inválido. Use o formato AAAA-MM.') } };

  const rows = db.transactions
    .map((t) => ({ ...t, date: new Date(t.date), category: withCategory(db, t).category }))
    .filter((t) => t.category && t.date >= range.prevStart && t.date < range.end);
  const current = rows.filter((t) => t.date >= range.start);
  const previous = rows.filter((t) => t.date < range.start);
  if (current.length === 0) {
    return { status: 422, data: { error: t('Não há transações nesse mês para resumir.') } };
  }

  const stats = buildMonthStats(current, previous);
  const ongoing = monthKey >= currentMonthKey(now);
  return {
    status: 200,
    data: {
      month: monthKey,
      ongoing,
      summary: buildSummaryText(monthKey, stats, { ongoing }),
      source: 'local',
      stats,
    },
  };
}

function budgetReport(db, monthKey, now) {
  const range = parseMonth(monthKey);
  if (!range) return { status: 400, data: { error: t('Mês inválido. Use o formato AAAA-MM.') } };

  const typeOf = (id) => db.categories.find((c) => c.id === id)?.type;
  const spent = {};
  for (const t of db.transactions) {
    const date = new Date(t.date);
    if (date < range.start || date >= range.end || typeOf(t.categoryId) !== 'EXPENSE') continue;
    spent[t.categoryId] = (spent[t.categoryId] || 0) + Number(t.amount);
  }

  const budgets = (db.budgets || []).map((b) => ({
    ...b,
    category: db.categories.find((c) => c.id === b.categoryId),
  }));
  const ongoing = monthKey === currentMonthKey(now);
  const progress = ongoing
    ? { year: now.getFullYear(), monthIndex: now.getMonth(), dayOfMonth: now.getDate() }
    : null;
  return { status: 200, data: { month: monthKey, ongoing, ...buildBudgetReport(budgets, spent, progress) } };
}

const MAX_BILLS = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

// Mesma conta do servidor: últimos 7 dias antes de hoje e a semana anterior
function digestPreview(db, now) {
  const today = demoToday(now);
  const start = new Date(today.getTime() - 7 * DAY_MS);
  const previousStart = new Date(today.getTime() - 14 * DAY_MS);
  const week = { expense: 0, income: 0, count: 0, previousExpense: 0, topCategories: [] };
  const byCategory = {};
  for (const t of db.transactions) {
    const date = new Date(t.date);
    const category = db.categories.find((c) => c.id === t.categoryId);
    const amount = Number(t.amount);
    if (date >= previousStart && date < start && category?.type === 'EXPENSE') week.previousExpense += amount;
    if (date < start || date >= today) continue;
    week.count += 1;
    if (category?.type === 'INCOME') week.income += amount;
    else if (category?.type === 'EXPENSE') {
      week.expense += amount;
      byCategory[category.name] = (byCategory[category.name] || 0) + amount;
    }
  }
  week.topCategories = Object.entries(byCategory)
    .map(([name, amount]) => ({ name, amount }))
    .sort((a, b) => b.amount - a.amount);
  week.expense = Math.round(week.expense * 100) / 100;
  week.income = Math.round(week.income * 100) / 100;

  const key = (d) => d.toISOString().slice(0, 10);
  const { subject, text, greeting, sections } = buildDigest({
    name: t('Visitante'),
    weekStart: key(start),
    weekEnd: key(new Date(today.getTime() - DAY_MS)),
    week,
    budget: budgetReport(db, currentMonthKey(now), now).data,
    bills: billsOverview(db, now),
    appUrl: 'https://meufinanmais.web.app/dashboard',
    unsubscribeUrl: 'https://meufinanmais.web.app/digest/unsubscribe',
  });
  return { subject, text, greeting, sections };
}
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

function billWithCategory(db, bill) {
  const category = db.categories.find((c) => c.id === bill.categoryId);
  return { ...bill, category: category ? { id: category.id, name: category.name } : null };
}

function billsOverview(db, now) {
  const bills = (db.bills || []).map((b) => billWithCategory(db, b));
  return buildBillsOverview(bills, db.billPayments || [], demoToday(now));
}

// Mesmas regras do parseBill do servidor
function validateBill(db, body, partial) {
  const data = {};
  const has = (key) => !partial || body[key] !== undefined;
  if (has('description')) {
    data.description = parseDescription(body.description);
    if (!data.description) return { error: t('Informe uma descrição de até 100 caracteres.') };
  }
  if (has('amount')) {
    const amount = parseAmount(body.amount);
    if (amount === null) return { error: t('O valor deve estar entre R$ 0,01 e R$ 99.999.999,99.') };
    data.amount = amount.toFixed(2);
  }
  if (has('dueDay')) {
    const day = Number(body.dueDay);
    if (!Number.isInteger(day) || day < 1 || day > 31) return { error: t('O dia de vencimento deve ser de 1 a 31.') };
    data.dueDay = day;
  }
  if (has('categoryId')) {
    const category = db.categories.find((c) => c.id === body.categoryId);
    if (!category) return { error: t('Categoria não encontrada.'), status: 404 };
    if (category.type !== 'EXPENSE') return { error: t('Conta fixa só pode usar categoria de despesa.') };
    data.categoryId = body.categoryId;
  }
  if (body.active !== undefined) {
    if (typeof body.active !== 'boolean') return { error: t('O campo ativa deve ser verdadeiro ou falso.') };
    data.active = body.active;
  }
  if (partial && Object.keys(data).length === 0) return { error: t('Nada para atualizar.') };
  return { data };
}

function nextId(db, prefix) {
  return [`demo-${prefix}-${db.nextId}`, { ...db, nextId: db.nextId + 1 }];
}

function validateTransaction(db, body, partial) {
  const data = {};
  if (!partial || body.description !== undefined) {
    data.description = parseDescription(body.description);
    if (!data.description) return { error: t('Informe uma descrição de até 100 caracteres.') };
  }
  if (!partial || body.amount !== undefined) {
    const amount = parseAmount(body.amount);
    if (amount === null) return { error: t('O valor deve estar entre R$ 0,01 e R$ 99.999.999,99.') };
    data.amount = amount.toFixed(2);
  }
  if (!partial || body.date !== undefined) {
    data.date = parseDate(body.date);
    if (!data.date) return { error: t('Data inválida.') };
  }
  if (!partial || body.categoryId !== undefined) {
    if (typeof body.categoryId !== 'string' || !body.categoryId) {
      return { error: t('Categoria é obrigatória.') };
    }
    if (!db.categories.some((c) => c.id === body.categoryId)) {
      return { error: t('Categoria não encontrada.'), status: 404 };
    }
    data.categoryId = body.categoryId;
  }
  return { data };
}

// request: { method, url, params, data } como o axios monta. now: "hoje" (para testes)
export function handleDemoRequest(dbIn, request, now = new Date()) {
  let db = dbIn || buildDemoData(now);
  const method = (request.method || 'get').toUpperCase();
  const path = (request.url || '').split('?')[0].replace(/\/+$/, '');
  let body = request.data;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }
  body = body || {};
  const stamp = now.toISOString();

  // ---- Transações ----
  if (path === '/transactions' && method === 'GET') {
    const sorted = [...db.transactions].sort(
      (a, b) => b.date.localeCompare(a.date) || (b.createdAt || '').localeCompare(a.createdAt || ''),
    );
    const filtered = filterList(sorted, request.params);
    if (filtered.error) return ok(400, { error: filtered.error }, db);
    return ok(200, filtered.list.map((t) => withCategory(db, t)), db);
  }
  if (path === '/transactions/summary' && method === 'GET') return ok(200, summary(db), db);

  if (path === '/transactions' && method === 'POST') {
    const parsed = validateTransaction(db, body, false);
    if (parsed.error) return fail(parsed.status || 400, parsed.error, db);
    let id;
    [id, db] = nextId(db, 'tx');
    const tx = { id, ...parsed.data, createdAt: stamp, userId: 'demo' };
    db = { ...db, transactions: [tx, ...db.transactions] };
    return ok(201, tx, db);
  }

  if (path === '/transactions/import' && method === 'POST') {
    const list = body.transactions;
    if (!Array.isArray(list) || list.length === 0) {
      return fail(400, t('Envie ao menos uma transação para importar.'), db);
    }
    if (list.length > MAX_IMPORT) return fail(400, t('Máximo de {n} transações por importação.', { n: MAX_IMPORT }), db);
    const created = [];
    for (let i = 0; i < list.length; i += 1) {
      const parsed = validateTransaction(db, list[i] || {}, false);
      if (parsed.error) return fail(parsed.status || 400, t('Linha {n}: {erro}', { n: i + 1, erro: parsed.error }), dbIn || db);
      let id;
      [id, db] = nextId(db, 'tx');
      created.push({ id, ...parsed.data, createdAt: stamp, userId: 'demo' });
    }
    db = { ...db, transactions: [...created, ...db.transactions] };
    return ok(201, { imported: created.length }, db);
  }

  const txMatch = path.match(/^\/transactions\/([^/]+)$/);
  if (txMatch) {
    const id = decodeURIComponent(txMatch[1]);
    const current = db.transactions.find((t) => t.id === id);
    if (!current) return fail(404, t('Transação não encontrada.'), db);
    if (method === 'DELETE') {
      return ok(204, '', {
        ...db,
        transactions: db.transactions.filter((t) => t.id !== id),
        // apagar a transação de um pagamento desfaz o pagamento (cascade no servidor)
        billPayments: (db.billPayments || []).filter((p) => p.transactionId !== id),
      });
    }
    if (method === 'PUT') {
      const parsed = validateTransaction(db, body, true);
      if (parsed.error) return fail(parsed.status || 400, parsed.error, db);
      const updated = { ...current, ...parsed.data };
      db = { ...db, transactions: db.transactions.map((t) => (t.id === id ? updated : t)) };
      return ok(200, updated, db);
    }
  }

  // ---- Categorias ----
  if (path === '/categories' && method === 'GET') {
    const list = [...db.categories].sort((a, b) => a.name.localeCompare(b.name, locale()));
    return ok(200, list, db);
  }
  if (path === '/categories' && method === 'POST') {
    const name = parseName(body.name);
    if (!name) return fail(400, t('Informe um nome de até 40 caracteres.'), db);
    if (!VALID_TYPES.includes(body.type)) return fail(400, t('O tipo deve ser INCOME ou EXPENSE.'), db);
    if (db.categories.length >= 50) return fail(409, t('Limite de 50 categorias por conta atingido.'), db);
    let id;
    [id, db] = nextId(db, 'cat');
    const category = { id, name, type: body.type, createdAt: stamp, userId: 'demo' };
    db = { ...db, categories: [...db.categories, category] };
    return ok(201, category, db);
  }

  const catMatch = path.match(/^\/categories\/([^/]+)$/);
  if (catMatch) {
    const id = decodeURIComponent(catMatch[1]);
    const current = db.categories.find((c) => c.id === id);
    if (!current) return fail(404, t('Categoria não encontrada.'), db);
    if (method === 'DELETE') {
      if ((db.bills || []).some((b) => b.categoryId === id)) {
        return fail(
          409,
          t('Esta categoria é usada por uma conta fixa. Mude a categoria da conta antes de apagá-la.'),
          db,
        );
      }
      if (db.transactions.some((t) => t.categoryId === id)) {
        return fail(
          409,
          t('Esta categoria tem transações. Mude ou exclua essas transações antes de apagá-la.'),
          db,
        );
      }
      return ok(204, '', {
        ...db,
        categories: db.categories.filter((c) => c.id !== id),
        budgets: (db.budgets || []).filter((b) => b.categoryId !== id),
      });
    }
    if (method === 'PUT') {
      const data = {};
      if (body.name !== undefined) {
        data.name = parseName(body.name);
        if (!data.name) return fail(400, t('Informe um nome de até 40 caracteres.'), db);
      }
      if (body.type !== undefined) {
        if (!VALID_TYPES.includes(body.type)) return fail(400, t('O tipo deve ser INCOME ou EXPENSE.'), db);
        data.type = body.type;
      }
      const updated = { ...current, ...data };
      db = { ...db, categories: db.categories.map((c) => (c.id === id ? updated : c)) };
      return ok(200, updated, db);
    }
  }

  // ---- Orçamento por categoria ----
  if (path === '/budgets' && method === 'GET') {
    const month = request.params?.month ?? currentMonthKey(now);
    return { ...budgetReport(db, month, now), db };
  }

  const budgetMatch = path.match(/^\/budgets\/([^/]+)$/);
  if (budgetMatch) {
    const categoryId = decodeURIComponent(budgetMatch[1]);
    const budgets = db.budgets || [];
    if (method === 'PUT') {
      const amount = parseAmount(body.amount);
      if (amount === null) return fail(400, t('O limite deve estar entre R$ 0,01 e R$ 99.999.999,99.'), db);
      const category = db.categories.find((c) => c.id === categoryId);
      if (!category) return fail(404, t('Categoria não encontrada.'), db);
      if (category.type !== 'EXPENSE') return fail(400, t('O orçamento vale só para categorias de despesa.'), db);
      const budget = { categoryId, amount: amount.toFixed(2), userId: 'demo' };
      db = { ...db, budgets: [...budgets.filter((b) => b.categoryId !== categoryId), budget] };
      return ok(200, budget, db);
    }
    if (method === 'DELETE') {
      if (!budgets.some((b) => b.categoryId === categoryId)) return fail(404, t('Orçamento não encontrado.'), db);
      return ok(204, '', { ...db, budgets: budgets.filter((b) => b.categoryId !== categoryId) });
    }
  }

  // ---- Contas fixas ----
  if (path === '/bills' && method === 'GET') return ok(200, billsOverview(db, now), db);

  if (path === '/bills' && method === 'POST') {
    const parsed = validateBill(db, body, false);
    if (parsed.error) return fail(parsed.status || 400, parsed.error, db);
    if ((db.bills || []).length >= MAX_BILLS) return fail(409, t('Limite de contas fixas atingido.'), db);
    let id;
    [id, db] = nextId(db, 'bill');
    const bill = { id, ...parsed.data, active: true, createdAt: stamp, userId: 'demo' };
    db = { ...db, bills: [...(db.bills || []), bill] };
    return ok(201, billWithCategory(db, bill), db);
  }

  const payMatch = path.match(/^\/bills\/([^/]+)\/pay(?:\/([^/]+))?$/);
  if (payMatch) {
    const id = decodeURIComponent(payMatch[1]);
    const bill = (db.bills || []).find((b) => b.id === id);
    if (!bill) return fail(404, t('Conta fixa não encontrada.'), db);
    const payments = db.billPayments || [];

    if (method === 'POST' && !payMatch[2]) {
      const today = demoToday(now);
      const month =
        body.month ??
        nextOccurrence(bill, new Set(payments.filter((p) => p.billId === id).map((p) => p.month)), today).month;
      if (!MONTH_RE.test(month)) return fail(400, t('Mês inválido. Use o formato AAAA-MM.'), db);
      if (payments.some((p) => p.billId === id && p.month === month)) {
        return fail(409, t('Essa conta já está paga nesse mês.'), db);
      }
      const amount = body.amount === undefined ? Number(bill.amount) : parseAmount(body.amount);
      if (amount === null) return fail(400, t('O valor deve estar entre R$ 0,01 e R$ 99.999.999,99.'), db);
      const date = body.date === undefined ? today.toISOString() : parseDate(body.date);
      if (!date) return fail(400, t('Data inválida.'), db);

      let txId;
      let payId;
      [txId, db] = nextId(db, 'tx');
      [payId, db] = nextId(db, 'pay');
      const transaction = {
        id: txId,
        description: bill.description,
        amount: amount.toFixed(2),
        date,
        createdAt: stamp,
        userId: 'demo',
        categoryId: bill.categoryId,
      };
      const payment = { id: payId, billId: id, month, transactionId: txId, paidAt: stamp };
      db = { ...db, transactions: [transaction, ...db.transactions], billPayments: [...payments, payment] };
      return ok(201, { payment, transaction }, db);
    }

    if (method === 'DELETE' && payMatch[2]) {
      const month = decodeURIComponent(payMatch[2]);
      const payment = payments.find((p) => p.billId === id && p.month === month);
      if (!payment) return fail(404, t('Pagamento não encontrado.'), db);
      return ok(204, '', {
        ...db,
        transactions: db.transactions.filter((t) => t.id !== payment.transactionId),
        billPayments: payments.filter((p) => p !== payment),
      });
    }
  }

  const billMatch = path.match(/^\/bills\/([^/]+)$/);
  if (billMatch) {
    const id = decodeURIComponent(billMatch[1]);
    const current = (db.bills || []).find((b) => b.id === id);
    if (!current) return fail(404, t('Conta fixa não encontrada.'), db);
    if (method === 'PUT') {
      const parsed = validateBill(db, body, true);
      if (parsed.error) return fail(parsed.status || 400, parsed.error, db);
      const updated = { ...current, ...parsed.data };
      db = { ...db, bills: db.bills.map((b) => (b.id === id ? updated : b)) };
      return ok(200, billWithCategory(db, updated), db);
    }
    if (method === 'DELETE') {
      // as transações já lançadas ficam; só os vínculos de pagamento somem
      return ok(204, '', {
        ...db,
        bills: db.bills.filter((b) => b.id !== id),
        billPayments: (db.billPayments || []).filter((p) => p.billId !== id),
      });
    }
  }

  // ---- Resumo semanal por e-mail (na demo nada é enviado) ----
  if (path === '/digest/settings' && method === 'GET') {
    return ok(200, { email: 'visitante@demo.finan', weeklyDigest: Boolean(db.weeklyDigest), sending: false }, db);
  }
  if (path === '/digest/settings' && method === 'PUT') {
    if (typeof body.weeklyDigest !== 'boolean') {
      return fail(400, t('O campo weeklyDigest deve ser verdadeiro ou falso.'), db);
    }
    db = { ...db, weeklyDigest: body.weeklyDigest };
    return ok(200, { email: 'visitante@demo.finan', weeklyDigest: body.weeklyDigest, sending: false }, db);
  }
  if (path === '/digest/preview' && method === 'GET') return ok(200, digestPreview(db, now), db);
  if (path === '/digest/unsubscribe' && method === 'POST') {
    return ok(200, { weeklyDigest: false }, { ...db, weeklyDigest: false });
  }

  // ---- Lista do Premium (na demo fica só nesta aba; nada é enviado) ----
  if (path === '/premium' && method === 'GET') {
    return ok(200, { onWaitlist: Boolean(db.premiumJoinedAt), joinedAt: db.premiumJoinedAt || null, canSeeNumbers: false }, db);
  }
  if (path === '/premium/waitlist' && method === 'POST') {
    const joinedAt = db.premiumJoinedAt || stamp;
    return ok(200, { onWaitlist: true, joinedAt }, { ...db, premiumJoinedAt: joinedAt });
  }
  if (path === '/premium/waitlist' && method === 'DELETE') {
    return ok(200, { onWaitlist: false, joinedAt: null }, { ...db, premiumJoinedAt: null });
  }

  // ---- Resumo do mês ----
  if (path === '/insights/month' && method === 'POST') {
    const result = monthInsight(db, body, now);
    return { ...result, db };
  }

  // ---- Perfil e metas ----
  const profileResult = handleProfileRequest(db, { method, path, body, params: request.params }, now);
  if (profileResult) return profileResult;

  return fail(404, t('Rota não disponível na demonstração.'), db);
}
