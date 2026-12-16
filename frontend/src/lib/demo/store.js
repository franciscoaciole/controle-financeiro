// "Servidor de mentira" do modo demo: responde as mesmas rotas e no mesmo
// formato da API real, mas a partir de dados guardados no navegador.
// Função pura (recebe o banco, devolve resposta e banco novo): testável com node --test.
import { buildDemoData } from './seed.js';
import { parseMonth, currentMonthKey, buildMonthStats, buildSummaryText } from './monthSummary.js';
import { buildBudgetReport } from './budgets.js';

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

function summary(db) {
  let totalIncome = 0;
  let totalExpense = 0;
  const daily = {};
  for (const t of db.transactions) {
    const type = db.categories.find((c) => c.id === t.categoryId)?.type;
    const amount = Number(t.amount);
    if (type === 'INCOME') totalIncome += amount;
    else if (type === 'EXPENSE') totalExpense += amount;
    const key = t.date.slice(0, 10);
    daily[key] = (daily[key] || 0) + (type === 'INCOME' ? amount : -amount);
  }
  let running = 0;
  const dailyData = Object.keys(daily)
    .sort()
    .map((date) => {
      running += daily[date];
      return { date, balance: running };
    });
  return { totalIncome, totalExpense, balance: totalIncome - totalExpense, dailyData };
}

function monthInsight(db, body, now) {
  const monthKey = body?.month ?? currentMonthKey(now);
  const range = parseMonth(monthKey);
  if (!range) return { status: 400, data: { error: 'Mês inválido. Use o formato AAAA-MM.' } };

  const rows = db.transactions
    .map((t) => ({ ...t, date: new Date(t.date), category: withCategory(db, t).category }))
    .filter((t) => t.category && t.date >= range.prevStart && t.date < range.end);
  const current = rows.filter((t) => t.date >= range.start);
  const previous = rows.filter((t) => t.date < range.start);
  if (current.length === 0) {
    return { status: 422, data: { error: 'Não há transações nesse mês para resumir.' } };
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
  if (!range) return { status: 400, data: { error: 'Mês inválido. Use o formato AAAA-MM.' } };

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

function nextId(db, prefix) {
  return [`demo-${prefix}-${db.nextId}`, { ...db, nextId: db.nextId + 1 }];
}

function validateTransaction(db, body, partial) {
  const data = {};
  if (!partial || body.description !== undefined) {
    data.description = parseDescription(body.description);
    if (!data.description) return { error: 'Informe uma descrição de até 100 caracteres.' };
  }
  if (!partial || body.amount !== undefined) {
    const amount = parseAmount(body.amount);
    if (amount === null) return { error: 'O valor deve estar entre R$ 0,01 e R$ 99.999.999,99.' };
    data.amount = amount.toFixed(2);
  }
  if (!partial || body.date !== undefined) {
    data.date = parseDate(body.date);
    if (!data.date) return { error: 'Data inválida.' };
  }
  if (!partial || body.categoryId !== undefined) {
    if (typeof body.categoryId !== 'string' || !body.categoryId) {
      return { error: 'Categoria é obrigatória.' };
    }
    if (!db.categories.some((c) => c.id === body.categoryId)) {
      return { error: 'Categoria não encontrada.', status: 404 };
    }
    data.categoryId = body.categoryId;
  }
  return { data };
}

// request: { method, url, data } como o axios monta. now: "hoje" (para testes)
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
    const list = [...db.transactions]
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((t) => withCategory(db, t));
    return ok(200, list, db);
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
      return fail(400, 'Envie ao menos uma transação para importar.', db);
    }
    if (list.length > MAX_IMPORT) return fail(400, `Máximo de ${MAX_IMPORT} transações por importação.`, db);
    const created = [];
    for (let i = 0; i < list.length; i += 1) {
      const parsed = validateTransaction(db, list[i] || {}, false);
      if (parsed.error) return fail(parsed.status || 400, `Linha ${i + 1}: ${parsed.error}`, dbIn || db);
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
    if (!current) return fail(404, 'Transação não encontrada.', db);
    if (method === 'DELETE') {
      return ok(204, '', { ...db, transactions: db.transactions.filter((t) => t.id !== id) });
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
    const list = [...db.categories].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    return ok(200, list, db);
  }
  if (path === '/categories' && method === 'POST') {
    const name = parseName(body.name);
    if (!name) return fail(400, 'Informe um nome de até 40 caracteres.', db);
    if (!VALID_TYPES.includes(body.type)) return fail(400, 'O tipo deve ser INCOME ou EXPENSE.', db);
    if (db.categories.length >= 50) return fail(409, 'Limite de 50 categorias por conta atingido.', db);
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
    if (!current) return fail(404, 'Categoria não encontrada.', db);
    if (method === 'DELETE') {
      if (db.transactions.some((t) => t.categoryId === id)) {
        return fail(
          409,
          'Esta categoria tem transações. Mude ou exclua essas transações antes de apagá-la.',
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
        if (!data.name) return fail(400, 'Informe um nome de até 40 caracteres.', db);
      }
      if (body.type !== undefined) {
        if (!VALID_TYPES.includes(body.type)) return fail(400, 'O tipo deve ser INCOME ou EXPENSE.', db);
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
      if (amount === null) return fail(400, 'O limite deve estar entre R$ 0,01 e R$ 99.999.999,99.', db);
      const category = db.categories.find((c) => c.id === categoryId);
      if (!category) return fail(404, 'Categoria não encontrada.', db);
      if (category.type !== 'EXPENSE') return fail(400, 'O orçamento vale só para categorias de despesa.', db);
      const budget = { categoryId, amount: amount.toFixed(2), userId: 'demo' };
      db = { ...db, budgets: [...budgets.filter((b) => b.categoryId !== categoryId), budget] };
      return ok(200, budget, db);
    }
    if (method === 'DELETE') {
      if (!budgets.some((b) => b.categoryId === categoryId)) return fail(404, 'Orçamento não encontrado.', db);
      return ok(204, '', { ...db, budgets: budgets.filter((b) => b.categoryId !== categoryId) });
    }
  }

  // ---- Resumo do mês ----
  if (path === '/insights/month' && method === 'POST') {
    const result = monthInsight(db, body, now);
    return { ...result, db };
  }

  return fail(404, 'Rota não disponível na demonstração.', db);
}
