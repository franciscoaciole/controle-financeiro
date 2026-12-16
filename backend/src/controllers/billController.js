const prisma = require('../lib/prisma');
const {
  parseBill,
  parseAmount,
  parseDate,
  MAX_BILLS_PER_USER,
  MAX_TRANSACTIONS_PER_USER,
  AMOUNT_RANGE_TEXT,
} = require('../lib/validators');
const { buildBillsOverview, nextOccurrence, monthKey, shiftMonth } = require('../lib/bills');
const { todayInAppZone } = require('../lib/dates');

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const BILL_SELECT = {
  id: true,
  description: true,
  amount: true,
  dueDay: true,
  active: true,
  createdAt: true,
  categoryId: true,
  category: { select: { id: true, name: true } },
};

// Mês atual e o seguinte: é o que importa para saber o próximo vencimento
function relevantMonths(today) {
  const year = today.getUTCFullYear();
  const monthIndex = today.getUTCMonth();
  const next = shiftMonth(year, monthIndex, 1);
  return [monthKey(year, monthIndex), monthKey(next.year, next.monthIndex)];
}

// A conta só pode usar uma categoria de despesa da própria pessoa
async function checkCategory(userId, categoryId) {
  const category = await prisma.category.findFirst({
    where: { id: categoryId, userId },
    select: { type: true },
  });
  if (!category) return { status: 404, error: 'Categoria não encontrada.' };
  if (category.type !== 'EXPENSE') {
    return { status: 400, error: 'Conta fixa precisa de uma categoria de despesa.' };
  }
  return null;
}

// GET /bills
async function list(req, res) {
  const userId = req.userId;
  const today = todayInAppZone();

  try {
    const [bills, payments] = await Promise.all([
      prisma.bill.findMany({ where: { userId }, select: BILL_SELECT }),
      prisma.billPayment.findMany({
        where: { bill: { userId }, month: { in: relevantMonths(today) } },
        select: { billId: true, month: true },
      }),
    ]);

    return res.status(200).json(buildBillsOverview(bills, payments, today));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao carregar as contas fixas.' });
  }
}

// POST /bills  { description, amount, dueDay, categoryId }
async function create(req, res) {
  const userId = req.userId;
  const parsed = parseBill(req.body);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const problem = await checkCategory(userId, parsed.data.categoryId);
    if (problem) return res.status(problem.status).json({ error: problem.error });

    const count = await prisma.bill.count({ where: { userId } });
    if (count >= MAX_BILLS_PER_USER) {
      return res.status(409).json({ error: `Limite de ${MAX_BILLS_PER_USER} contas fixas por conta atingido.` });
    }

    const bill = await prisma.bill.create({ data: { ...parsed.data, userId }, select: BILL_SELECT });
    return res.status(201).json(bill);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao criar a conta fixa.' });
  }
}

// PUT /bills/:id  (só os campos enviados; { active: false } pausa a conta)
async function update(req, res) {
  const userId = req.userId;
  const { id } = req.params;
  const parsed = parseBill(req.body, true);
  if (parsed.error) return res.status(400).json({ error: parsed.error });

  try {
    const bill = await prisma.bill.findFirst({ where: { id, userId }, select: { id: true } });
    if (!bill) return res.status(404).json({ error: 'Conta fixa não encontrada.' });

    if (parsed.data.categoryId) {
      const problem = await checkCategory(userId, parsed.data.categoryId);
      if (problem) return res.status(problem.status).json({ error: problem.error });
    }

    const updated = await prisma.bill.update({ where: { id }, data: parsed.data, select: BILL_SELECT });
    return res.status(200).json(updated);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao atualizar a conta fixa.' });
  }
}

// DELETE /bills/:id  (as transações já pagas continuam no histórico)
async function remove(req, res) {
  const userId = req.userId;
  const { id } = req.params;

  try {
    const result = await prisma.bill.deleteMany({ where: { id, userId } });
    if (result.count === 0) return res.status(404).json({ error: 'Conta fixa não encontrada.' });
    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao apagar a conta fixa.' });
  }
}

// POST /bills/:id/pay  { month?, date?, amount? }
// Cria a transação da despesa e registra o pagamento do mês, juntos:
// ou os dois são gravados, ou nenhum.
async function pay(req, res) {
  const userId = req.userId;
  const { id } = req.params;
  const body = req.body || {};
  const today = todayInAppZone();

  if (body.month !== undefined && (typeof body.month !== 'string' || !MONTH_RE.test(body.month))) {
    return res.status(400).json({ error: 'Mês inválido. Use o formato AAAA-MM.' });
  }

  // Conta de luz muda todo mês: dá para pagar com outro valor
  const amountOverride = body.amount === undefined ? null : parseAmount(body.amount);
  if (body.amount !== undefined && amountOverride === null) {
    return res.status(400).json({ error: `O valor deve estar entre ${AMOUNT_RANGE_TEXT}.` });
  }
  const date = body.date === undefined ? today : parseDate(body.date);
  if (!date) return res.status(400).json({ error: 'Data inválida.' });

  try {
    const bill = await prisma.bill.findFirst({ where: { id, userId }, select: BILL_SELECT });
    if (!bill) return res.status(404).json({ error: 'Conta fixa não encontrada.' });

    let month = body.month;
    if (!month) {
      const payments = await prisma.billPayment.findMany({
        where: { billId: id, month: { in: relevantMonths(today) } },
        select: { month: true },
      });
      month = nextOccurrence(bill, new Set(payments.map((p) => p.month)), today).month;
    }

    const current = await prisma.transaction.count({ where: { userId } });
    if (current >= MAX_TRANSACTIONS_PER_USER) {
      return res.status(409).json({ error: 'Limite de transações por conta atingido.' });
    }

    const result = await prisma.$transaction(async (tx) => {
      const transaction = await tx.transaction.create({
        data: {
          description: bill.description,
          amount: amountOverride ?? bill.amount,
          date,
          userId,
          categoryId: bill.categoryId,
        },
      });
      const payment = await tx.billPayment.create({
        data: { billId: id, month, transactionId: transaction.id },
      });
      return { payment, transaction };
    });

    return res.status(201).json(result);
  } catch (error) {
    // (billId, month) é único: o segundo pagamento do mesmo mês é recusado pelo banco
    if (error.code === 'P2002') {
      return res.status(409).json({ error: 'Essa conta já está paga nesse mês.' });
    }
    console.error(error);
    return res.status(500).json({ error: 'Erro ao registrar o pagamento.' });
  }
}

// DELETE /bills/:id/pay/:month  desfaz o pagamento e apaga a transação criada
async function unpay(req, res) {
  const userId = req.userId;
  const { id, month } = req.params;

  if (!MONTH_RE.test(month || '')) {
    return res.status(400).json({ error: 'Mês inválido. Use o formato AAAA-MM.' });
  }

  try {
    const payment = await prisma.billPayment.findFirst({
      where: { billId: id, month, bill: { userId } },
      select: { transactionId: true },
    });
    if (!payment) return res.status(404).json({ error: 'Pagamento não encontrado.' });

    // Apagar a transação apaga o pagamento junto (ON DELETE CASCADE)
    await prisma.transaction.delete({ where: { id: payment.transactionId } });
    return res.status(204).send();
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao desfazer o pagamento.' });
  }
}

module.exports = { list, create, update, remove, pay, unpay };
