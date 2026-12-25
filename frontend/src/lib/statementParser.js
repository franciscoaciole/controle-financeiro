import { suggestCategoryForKind, normalize } from './categorySuggestion.js';
import { t } from '../i18n/idioma.js';

// Leitura de extratos bancários (OFX e CSV) no próprio navegador.
// Tudo aqui é função pura: recebe texto, devolve lançamentos prontos para a prévia.

export const MAX_ROWS = 500;

// ---------- Utilidades ----------

// Arquivos de banco costumam vir em UTF-8 ou Windows-1252: tenta UTF-8 e, se falhar, usa o outro
export function decodeStatementBytes(buffer) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}

function isRealDate(y, m, d) {
  const date = new Date(Date.UTC(y, m - 1, d));
  return (
    date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
  );
}

function iso(y, m, d) {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// Aceita 2026-10-25, 25/10/2026, 25-10-26, 25.10.2026 e 20261025[...] (OFX)
export function parseStatementDate(raw) {
  const s = String(raw ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return isRealDate(+m[1], +m[2], +m[3]) ? iso(+m[1], +m[2], +m[3]) : null;

  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  if (m) {
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    return isRealDate(year, +m[2], +m[1]) ? iso(year, +m[2], +m[1]) : null;
  }

  m = s.match(/^(\d{4})(\d{2})(\d{2})/);
  if (m) return isRealDate(+m[1], +m[2], +m[3]) ? iso(+m[1], +m[2], +m[3]) : null;

  return null;
}

// Número com sinal no padrão brasileiro: "-1.234,56", "R$ 25,90", "(25,90)", "25,90 D", "25,90-"
export function parseSignedAmount(raw) {
  let s = String(raw ?? '').trim();
  if (!s) return NaN;

  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/r\$/gi, '').replace(/\s+/g, '');
  if (/[dD]$/.test(s)) {
    negative = true;
    s = s.slice(0, -1);
  } else if (/[cC]$/.test(s)) {
    s = s.slice(0, -1);
  }
  if (s.endsWith('-')) {
    negative = true;
    s = s.slice(0, -1);
  }
  if (s.startsWith('-')) {
    negative = true;
    s = s.slice(1);
  } else if (s.startsWith('+')) {
    s = s.slice(1);
  }
  if (!/^\d[\d.,]*$/.test(s)) return NaN;

  if (s.includes(',') && s.includes('.')) {
    // o último separador é o decimal
    const decimalIsComma = s.lastIndexOf(',') > s.lastIndexOf('.');
    s = decimalIsComma ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, ''); // "1.250" = mil duzentos e cinquenta
  }

  const n = Number(s);
  if (!Number.isFinite(n)) return NaN;
  return negative ? -n : n;
}

function cleanDescription(text) {
  const d = String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 100).trim();
  return d || t('Sem descrição');
}

// Linhas que não são lançamentos: saldos (inclusive "S A L D O" do BB) e totais
function isBalanceLine(description) {
  const flat = normalize(description).replace(/[^a-z]/g, '');
  return flat.startsWith('saldo') || flat === 'total' || flat.startsWith('totaldo');
}

function makeRow(index, date, description, signed, invert, ref = '') {
  const amount = Math.round(Math.abs(signed) * 100) / 100;
  const expense = invert ? signed > 0 : signed < 0;
  const row = { id: index, date, description, amount, kind: expense ? 'EXPENSE' : 'INCOME' };
  if (ref) row.ref = ref;
  return row;
}

// Alguns bancos repetem o mesmo lançamento no arquivo (mesmo identificador, data e valor)
function makeRefFilter() {
  const seen = new Set();
  return (ref, date, signed) => {
    if (!ref) return false;
    const key = `${ref}|${date}|${signed}`;
    if (seen.has(key)) return true;
    seen.add(key);
    return false;
  };
}

// ---------- Banco de origem ----------

export const BANK_NAMES = {
  nubank: 'Nubank',
  itau: 'Itaú',
  bradesco: 'Bradesco',
  bb: 'Banco do Brasil',
  caixa: 'Caixa',
  santander: 'Santander',
  inter: 'Inter',
  c6: 'C6 Bank',
  mercadopago: 'Mercado Pago',
};

// Código de compensação (COMPE) de cada banco, como vem no <BANKID> do OFX
const BANK_CODES = {
  1: 'bb',
  33: 'santander',
  77: 'inter',
  104: 'caixa',
  237: 'bradesco',
  260: 'nubank',
  323: 'mercadopago',
  336: 'c6',
  341: 'itau',
};

function bankFromOfx(text) {
  const code = text.match(/<BANKID>\s*0*(\d{1,4})/i);
  if (code && BANK_CODES[Number(code[1])]) return BANK_CODES[Number(code[1])];
  const org = normalize(text.match(/<ORG>\s*([^<\r\n]*)/i)?.[1] || '');
  if (/\bnu\b|nubank/.test(org)) return 'nubank';
  if (/itau/.test(org)) return 'itau';
  if (/bradesco/.test(org)) return 'bradesco';
  if (/santander/.test(org)) return 'santander';
  if (/caixa/.test(org)) return 'caixa';
  if (/inter\b/.test(org)) return 'inter';
  if (/\bc6\b/.test(org)) return 'c6';
  if (/mercado ?pago/.test(org)) return 'mercadopago';
  if (/banco do brasil/.test(org)) return 'bb';
  return null;
}

// ---------- OFX ----------

function decodeEntities(text) {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function parseOfx(text) {
  const blocks = text.split(/<STMTTRN>/i).slice(1);
  const rows = [];
  let skipped = 0;
  const isRepeated = makeRefFilter();

  for (const block of blocks) {
    const field = (tag) => {
      const m = block.match(new RegExp(`<${tag}>\\s*([^<\\r\\n]*)`, 'i'));
      return m ? decodeEntities(m[1].trim()) : '';
    };

    const date = parseStatementDate(field('DTPOSTED'));
    // No OFX o decimal é sempre ponto; vírgula só aparece em arquivos fora do padrão
    const signed = Number(field('TRNAMT').replace(',', '.'));
    const description = cleanDescription(field('MEMO') || field('NAME'));

    const ref = field('FITID');
    if (!date || !Number.isFinite(signed) || signed === 0 || isRepeated(ref, date, signed)) {
      skipped += 1;
      continue;
    }
    rows.push(makeRow(rows.length, date, description, signed, false, ref));
  }

  return {
    rows,
    skipped,
    bank: bankFromOfx(text),
    // Fatura de cartão em OFX vem dentro de CCSTMTRS; o sinal já segue o padrão (compra negativa)
    source: /<CCSTMTRS>/i.test(text) ? 'card' : 'account',
  };
}

// ---------- CSV ----------

// Divide o texto em linhas e campos respeitando aspas
function splitCsv(text, delimiter) {
  const lines = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field);
      lines.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  row.push(field);
  lines.push(row);

  return lines.filter((r) => r.some((cell) => cell.trim() !== ''));
}

function detectDelimiter(text) {
  const sample = text.split(/\r?\n/).filter((l) => l.trim()).slice(0, 8);
  const count = (ch) =>
    sample.reduce((sum, line) => sum + line.replace(/"[^"]*"/g, '').split(ch).length - 1, 0);
  const scores = [';', ',', '\t'].map((d) => ({ d, n: count(d) }));
  scores.sort((a, b) => b.n - a.n);
  return scores[0].n > 0 ? scores[0].d : ';';
}

const DATE_HEADER = /^(data|date|dt|dia|release_date)\b/;
const DESC_HEADER =
  /(descricao|description|historico|lancamento|estabelecimento|title|titulo|memo|detalhe|nome|transaction_type)/;
// Colunas que parecem descrição mas não são (tipo, nº do documento, dados do cartão)
const NOT_DESC_HEADER = /(^tipo|documento|docto|dcto|cartao|categoria|category|parcela)/;
const AMOUNT_HEADER = /^(valor|value|amount|quantia|transaction_net_amount)\b/;
const FOREIGN_AMOUNT = /(us\$|usd|dolar|cotacao)/;
const DEBIT_HEADER = /(debito|saida|retirada)/;
const CREDIT_HEADER = /(credito|entrada|deposito)/;
const TYPE_HEADER = /^tipo/;
const REF_HEADER = /^(identificador|id|fitid|reference_id|n\.? ?documento|num(ero)? ?documento)$/;

function findAmountColumn(cells, date) {
  const candidates = cells
    .map((c, idx) => ({ c, idx }))
    .filter(({ c, idx }) => idx !== date && AMOUNT_HEADER.test(c) && !FOREIGN_AMOUNT.test(c));
  if (candidates.length === 0) return -1;
  // C6 tem "Valor (em US$)" e "Valor (em R$)": vale o em reais
  return (candidates.find(({ c }) => /r\$|brl|reais/.test(c)) || candidates[0]).idx;
}

function detectCsvBank(cells) {
  const has = (re) => cells.some((c) => re.test(c));
  if (has(/^identificador$/) && has(/^descricao$/)) return 'nubank';
  if (cells.includes('date') && cells.includes('title') && cells.includes('amount')) return 'nubank';
  if (has(/^release_date$/)) return 'mercadopago';
  if (has(/^data lancamento$/) && has(/^historico$/)) return 'inter';
  if (has(/^tipo lancamento$/) || (has(/^lancamento$/) && has(/^detalhes$/))) return 'bb';
  if (has(/final do cartao/) || has(/^data contabil$/)) return 'c6';
  return null;
}

function findHeader(lines) {
  for (let i = 0; i < Math.min(lines.length, 30); i += 1) {
    const cells = lines[i].map((c) => normalize(c).trim());
    const date = cells.findIndex((c) => DATE_HEADER.test(c));
    if (date < 0) continue;

    const desc = cells
      .map((c, idx) =>
        idx !== date && DESC_HEADER.test(c) && !NOT_DESC_HEADER.test(c) && !DATE_HEADER.test(c)
          ? idx
          : -1
      )
      .filter((idx) => idx >= 0);
    const amount = findAmountColumn(cells, date);
    const debit = cells.findIndex((c, idx) => idx !== date && DEBIT_HEADER.test(c) && !TYPE_HEADER.test(c));
    const credit = cells.findIndex((c, idx) => idx !== date && CREDIT_HEADER.test(c) && !TYPE_HEADER.test(c));
    const type = cells.findIndex((c, idx) => idx !== date && TYPE_HEADER.test(c) && !desc.includes(idx));
    const ref = cells.findIndex((c) => REF_HEADER.test(c));

    const hasAmount = amount >= 0 || (debit >= 0 && credit >= 0);
    if (desc.length > 0 && hasAmount) {
      // Fatura de cartão: valor positivo é gasto. Nubank (date,title,amount) e C6 (parcela, final do cartão)
      const cardStyle =
        (cells.includes('title') && cells.includes('amount')) ||
        cells.some((c) => /parcela|final do cartao|nome no cartao/.test(c));
      return {
        index: i,
        date,
        desc,
        amount,
        debit,
        credit,
        type,
        ref,
        cardStyle,
        bank: detectCsvBank(cells),
      };
    }
  }
  return null;
}

// Sem cabeçalho (como o .txt do Itaú: data;histórico;valor): descobre as colunas pelo conteúdo
function guessColumns(lines) {
  const sample = lines.filter((r) => r.length >= 3).slice(0, 60);
  if (sample.length === 0) return null;
  const width = Math.max(...sample.map((r) => r.length));
  const rate = (test) =>
    Array.from({ length: width }, (_, col) =>
      sample.filter((r) => test(String(r[col] ?? '').trim())).length / sample.length
    );

  const dateRates = rate((v) => parseStatementDate(v) !== null);
  const date = dateRates.indexOf(Math.max(...dateRates));
  if (dateRates[date] < 0.6) return null;

  const amountRates = rate((v) => /\d/.test(v) && Number.isFinite(parseSignedAmount(v)));
  let amount = -1;
  amountRates.forEach((r, col) => {
    if (col !== date && r >= 0.6 && (amount < 0 || r > amountRates[amount])) amount = col;
  });
  if (amount < 0) return null;

  const textRates = rate((v) => /[a-zA-ZÀ-ÿ]{2,}/.test(v));
  let desc = -1;
  textRates.forEach((r, col) => {
    if (col !== date && col !== amount && r >= 0.6 && (desc < 0 || r > textRates[desc])) desc = col;
  });
  if (desc < 0) return null;

  return { index: -1, date, desc: [desc], amount, debit: -1, credit: -1, type: -1, ref: -1, cardStyle: false, bank: null };
}

function parseCsv(text) {
  const lines = splitCsv(text, detectDelimiter(text));
  const header = findHeader(lines) || guessColumns(lines);
  if (!header) return null;

  const rows = [];
  let skipped = 0;
  const isRepeated = makeRefFilter();

  for (const cells of lines.slice(header.index + 1)) {
    const date = parseStatementDate(cells[header.date]);

    const parts = header.desc
      .map((idx) => String(cells[idx] ?? '').trim())
      .filter((v, i, arr) => v && arr.indexOf(v) === i);
    const description = cleanDescription(parts.join(' - '));

    let signed = NaN;
    if (header.amount >= 0) {
      signed = parseSignedAmount(cells[header.amount]);
      // BB: valor sem sinal e coluna "Tipo Lançamento" com Entrada/Saída
      const type = header.type >= 0 ? normalize(String(cells[header.type] ?? '')) : '';
      if (/saida|debito/.test(type)) signed = -Math.abs(signed);
      else if (/entrada|credito/.test(type)) signed = Math.abs(signed);
    } else {
      const debit = Math.abs(parseSignedAmount(cells[header.debit]));
      const credit = Math.abs(parseSignedAmount(cells[header.credit]));
      if (debit > 0) signed = -debit;
      else if (credit > 0) signed = credit;
    }

    const ref = header.ref >= 0 ? String(cells[header.ref] ?? '').trim() : '';
    if (
      !date ||
      !Number.isFinite(signed) ||
      signed === 0 ||
      isBalanceLine(description) ||
      isRepeated(ref, date, signed)
    ) {
      skipped += 1;
      continue;
    }
    rows.push(makeRow(rows.length, date, description, signed, header.cardStyle, ref));
  }

  return { rows, skipped, bank: header.bank, source: header.cardStyle ? 'card' : 'account' };
}

// ---------- Entrada principal ----------

export function parseStatement(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '');
  if (!clean.trim()) return { ok: false, message: t('O arquivo está vazio.') };

  const isOfx = /<OFX|<STMTTRN>/i.test(clean);
  const parsed = isOfx ? parseOfx(clean) : parseCsv(clean);

  if (!parsed) {
    return {
      ok: false,
      message:
        t('Não reconheci as colunas. O arquivo precisa ter data, descrição e valor (ou débito e crédito).'),
    };
  }
  if (parsed.rows.length === 0) {
    return { ok: false, message: t('Nenhum lançamento válido foi encontrado no arquivo.') };
  }
  if (parsed.rows.length > MAX_ROWS) {
    return {
      ok: false,
      message: t('O arquivo tem {n} lançamentos. O limite é {max} por vez: exporte um período menor.', { n: parsed.rows.length, max: MAX_ROWS }),
    };
  }

  return {
    ok: true,
    format: isOfx ? 'ofx' : 'csv',
    rows: parsed.rows,
    skipped: parsed.skipped,
    bank: parsed.bank || null,
    source: parsed.source,
  };
}

// ---------- Prévia: categorias, duplicadas e seleção ----------

function duplicateKey(date, amount, description) {
  return `${String(date).slice(0, 10)}|${Number(amount).toFixed(2)}|${normalize(description).trim()}`;
}

function looseKey(date, amount) {
  return `${String(date).slice(0, 10)}|${Number(amount).toFixed(2)}`;
}

// "Pix enviado 123456 - Maria" e "Pix enviado 987654 - Maria" contam como a mesma descrição
export function descriptionKey(description) {
  return normalize(String(description ?? ''))
    .replace(/[^a-z ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Lançamentos já categorizados ensinam a categoria das descrições parecidas (o mais recente vale)
function learnFromHistory(history, categoryById) {
  const learned = new Map();
  const sorted = [...history].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  for (const t of sorted) {
    const key = descriptionKey(t.description);
    const cat = categoryById.get(t.categoryId ?? t.category?.id);
    if (key.length >= 3 && cat && !learned.has(`${cat.type}|${key}`)) {
      learned.set(`${cat.type}|${key}`, cat.id);
    }
  }
  return learned;
}

const CARD_PAYMENT = /pagamento (recebido|de fatura|da fatura|efetuado)|pgto fatura|pagto fatura/;

// Monta as linhas exibidas na prévia a partir do que veio do arquivo e das escolhas do usuário.
// Não guarda estado: o componente só mantém `inverted`, `overrides` e `selection`.
// duplicate: 'same' (mesma data, valor e descrição de algo já lançado) ou
// 'similar' (mesma data e valor, descrição diferente: talvez editada depois). Os dois começam desmarcados.
export function deriveRows({
  baseRows,
  inverted = false,
  categories,
  existing = [],
  history = [],
  overrides = {},
  selection = {},
  source = 'account',
}) {
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const learned = learnFromHistory(history, categoryById);

  // Cada lançamento já existente "consome" uma linha igual do arquivo
  const exactLeft = new Map();
  const looseLeft = new Map();
  for (const t of existing) {
    const key = duplicateKey(t.date, t.amount, t.description);
    exactLeft.set(key, (exactLeft.get(key) || 0) + 1);
    const lk = looseKey(t.date, t.amount);
    looseLeft.set(lk, (looseLeft.get(lk) || 0) + 1);
  }

  // 1ª passada: iguais de verdade (gastam também a vaga "parecida" da mesma data e valor)
  const dupKind = baseRows.map((row) => {
    const key = duplicateKey(row.date, row.amount, row.description);
    const left = exactLeft.get(key) || 0;
    if (left === 0) return null;
    exactLeft.set(key, left - 1);
    const lk = looseKey(row.date, row.amount);
    looseLeft.set(lk, (looseLeft.get(lk) || 0) - 1);
    return 'same';
  });
  // 2ª passada: parecidos
  baseRows.forEach((row, i) => {
    if (dupKind[i]) return;
    const lk = looseKey(row.date, row.amount);
    const left = looseLeft.get(lk) || 0;
    if (left > 0) {
      looseLeft.set(lk, left - 1);
      dupKind[i] = 'similar';
    }
  });

  return baseRows.map((row, i) => {
    const kind = inverted ? (row.kind === 'INCOME' ? 'EXPENSE' : 'INCOME') : row.kind;

    const matches = (id) => categoryById.get(id)?.type === kind;
    const chosen = overrides[row.id];
    let categoryId = chosen && matches(chosen) ? chosen : '';
    let suggested = false;
    if (!categoryId) {
      const fromHistory = learned.get(`${kind}|${descriptionKey(row.description)}`);
      const guess = fromHistory || suggestCategoryForKind(row.description, categories, kind);
      if (guess && matches(guess)) {
        categoryId = guess;
        suggested = true;
      }
    }

    // Na fatura do cartão, o pagamento da própria fatura não é renda: começa desmarcado
    const cardPayment =
      source === 'card' && kind === 'INCOME' && CARD_PAYMENT.test(normalize(row.description));

    const duplicate = dupKind[i] !== null;
    const selected = selection[row.id] ?? (!duplicate && !cardPayment);
    return {
      ...row,
      kind,
      categoryId,
      suggested,
      duplicate,
      duplicateKind: dupKind[i],
      cardPayment,
      selected,
    };
  });
}

// Ao escolher a categoria de uma linha, repete a escolha nas outras sem categoria e com a mesma descrição
export function propagateCategory(rows, rowId, categoryId, overrides) {
  const target = rows.find((r) => r.id === rowId);
  if (!target) return overrides;

  const next = { ...overrides, [rowId]: categoryId };
  const sameText = normalize(target.description).trim();
  for (const r of rows) {
    if (r.id !== rowId && !r.categoryId && normalize(r.description).trim() === sameText) {
      next[r.id] = categoryId;
    }
  }
  return next;
}

// Só importa o que está marcado e tem categoria
export function rowsToPayload(rows) {
  return rows
    .filter((r) => r.selected && r.categoryId)
    .map((r) => ({
      description: r.description,
      amount: r.amount,
      date: r.date,
      categoryId: r.categoryId,
    }));
}
