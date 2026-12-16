// As regras de valor, data, nome e senha moram no contrato compartilhado com o
// frontend (shared/contracts.mjs). Estas funções continuam aqui porque contas
// fixas, limites e importação usam o formato antigo (valor ou null).
const shared = require('../../../shared/contracts.mjs');
const contracts = require('./contracts');

const { MAX_AMOUNT, AMOUNT_RANGE_TEXT, MIN_PASSWORD, MAX_PASSWORD, VALID_TYPES } = shared;
// Tetos por usuário: sem eles, uma conta sozinha conseguia encher o banco
// (o plano gratuito do Neon tem 1 GB) importando 500 linhas por vez.
const MAX_TRANSACTIONS_PER_USER = 20000;
const MAX_CATEGORIES_PER_USER = 50;
const MAX_BILLS_PER_USER = 100;
const MAX_IMPORT = 500; // lançamentos por importação

// Transações
function parseDescription(value) {
  const result = contracts.fields.description.safeParse(value);
  return result.success ? result.data : null;
}

function parseAmount(value) {
  return shared.toAmount(value);
}

function parseDate(value) {
  return shared.toDate(value);
}

// Importação de extrato: valida o lote inteiro antes de gravar qualquer linha
function parseImportBatch(body) {
  const list = body && body.transactions;
  if (!Array.isArray(list) || list.length === 0) {
    return { error: 'Envie ao menos uma transação para importar.' };
  }
  if (list.length > MAX_IMPORT) {
    return { error: `Máximo de ${MAX_IMPORT} transações por importação.` };
  }

  const data = [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i] || {};
    const line = i + 1;

    const description = parseDescription(item.description);
    if (!description) return { error: `Linha ${line}: descrição inválida (até 100 caracteres).` };

    const amount = parseAmount(item.amount);
    if (amount === null) return { error: `Linha ${line}: o valor deve estar entre ${AMOUNT_RANGE_TEXT}.` };

    const date = parseDate(item.date);
    if (!date) return { error: `Linha ${line}: data inválida.` };

    if (typeof item.categoryId !== 'string' || !item.categoryId) {
      return { error: `Linha ${line}: categoria é obrigatória.` };
    }

    data.push({ description, amount, date, categoryId: item.categoryId });
  }

  return { data };
}

// Contas fixas. partial = edição: valida só o que veio.
function parseDueDay(value) {
  const n = typeof value === 'string' && /^\d{1,2}$/.test(value.trim()) ? Number(value) : value;
  return Number.isInteger(n) && n >= 1 && n <= 31 ? n : null;
}

function parseBill(body, partial = false) {
  const input = body || {};
  const data = {};
  const has = (key) => !partial || input[key] !== undefined;

  if (has('description')) {
    data.description = parseDescription(input.description);
    if (!data.description) return { error: 'Informe uma descrição de até 100 caracteres.' };
  }
  if (has('amount')) {
    data.amount = parseAmount(input.amount);
    if (data.amount === null) return { error: `O valor deve estar entre ${AMOUNT_RANGE_TEXT}.` };
  }
  if (has('dueDay')) {
    data.dueDay = parseDueDay(input.dueDay);
    if (data.dueDay === null) return { error: 'O dia de vencimento deve ser de 1 a 31.' };
  }
  if (has('categoryId')) {
    if (typeof input.categoryId !== 'string' || !input.categoryId) {
      return { error: 'Categoria é obrigatória.' };
    }
    data.categoryId = input.categoryId;
  }
  if (input.active !== undefined) {
    if (typeof input.active !== 'boolean') return { error: 'O campo ativa deve ser verdadeiro ou falso.' };
    data.active = input.active;
  }
  if (partial && Object.keys(data).length === 0) {
    return { error: 'Nada para atualizar.' };
  }
  return { data };
}

// Categorias
function parseCategoryName(value) {
  const result = contracts.fields.categoryName.safeParse(value);
  return result.success ? result.data : null;
}

// Cadastro (mesma regra do formulário do app)
function parseRegister(body) {
  const result = contracts.input.register.safeParse(body ?? {});
  if (!result.success) return { error: shared.firstError(result) };
  return { data: result.data };
}

module.exports = {
  MIN_PASSWORD,
  MAX_AMOUNT,
  AMOUNT_RANGE_TEXT,
  MAX_PASSWORD,
  VALID_TYPES,
  MAX_IMPORT,
  MAX_TRANSACTIONS_PER_USER,
  MAX_CATEGORIES_PER_USER,
  MAX_BILLS_PER_USER,
  parseDescription,
  parseDueDay,
  parseBill,
  parseAmount,
  parseDate,
  parseCategoryName,
  parseImportBatch,
  parseRegister,
};
