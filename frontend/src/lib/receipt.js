// Lê o texto de um comprovante (Pix, transferência, notificação de compra no cartão)
// e monta um lançamento para a pessoa conferir. Não salva nada: quem chama mostra
// o cartão de confirmação.
//
// Entra texto puro: o que veio compartilhado do app do banco ou o que foi lido
// de um print. Por isso tudo aqui é tolerante a quebras de linha e espaços.

import { normalize, suggestCategoryForKind } from './categorySuggestion.js';
import { toISODate } from './dates.js';
import { MAX_AMOUNT } from '../../../shared/contracts.mjs';
import { t } from '../i18n/idioma.js';

// Meses em inglês e espanhol (comprovantes e notificações nesses idiomas)
const MONTH_NAMES = {
  jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8,
  set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12, dic: 12, ene: 1,
};
const MONTH_RE = '(jan|fev|feb|mar|abr|apr|mai|may|jun|jul|ago|aug|set|sep|out|oct|nov|dez|dec|dic|ene)';

// "1.234,56" -> 1234.56. Lido de print, a vírgula às vezes vira ponto: "38.50" -> 38.5.
// Em inglês: "1,234.56" -> 1234.56 (o último separador com 2 dígitos é o decimal)
function moneyValue(raw) {
  const clean = raw.replace(/\s/g, '').replace(/[.,]$/, '');
  const decimal = clean.match(/[.,](\d{2})$/);
  const whole = decimal ? clean.slice(0, -3) : clean;
  // Sem decimal, "1.250" e "1,250" são milhar
  const n = Number(whole.replace(/[.,]/g, '') + (decimal ? `.${decimal[1]}` : ''));
  // Acima do teto do app não é um valor de gasto (costuma ser número de documento)
  return Number.isFinite(n) && n > 0 && n <= MAX_AMOUNT ? Math.round(n * 100) / 100 : null;
}

// Todos os "R$ x" do texto, na ordem, com a linha onde apareceram.
// Lido de print, o "$" pode vir como S ou 5 ("RS 38,50").
function moneyMentions(lines) {
  const out = [];
  lines.forEach((line, index) => {
    // "R$ 38,50", "$38.50", "US$ 38.50", "BRL 38,50" e, em espanhol, "38,50 R$"
    const found = [
      ...line.matchAll(/(?<![A-Za-z])(?:R\s?[$S5§]|US\$|\$|BRL)\s*(\d[\d.,]*\d|\d)/g),
      ...line.matchAll(/(\d[\d.,]*\d)\s*(?:R\$|BRL)(?![A-Za-z])/g),
    ].sort((a, b) => a.index - b.index);
    for (const m of found) {
      const value = moneyValue(m[1]);
      // Só o trecho logo antes do valor diz do que ele é ("Saldo R$ …", "Valor R$ …")
      const before = line.slice(Math.max(0, m.index - 28), m.index);
      if (value) out.push({ value, index, before });
    }
  });
  return out;
}

// Linhas que falam de saldo, limite ou taxa não são o valor do lançamento
const NOT_AMOUNT = /\b(saldo|limite|disponivel|tarifa|taxa|juros|iof|cashback|parcela de|balance|available|limit|fee|interest|disponible|comision|interes|cuota)\b/;
const AMOUNT_LABEL = /\b(valor|total|quantia|montante|pago|compra|pix|transferencia|amount|paid|payment|purchase|transfer|monto|importe|pagado)\b/;

function pickAmount(lines) {
  const mentions = moneyMentions(lines).filter((m) => !NOT_AMOUNT.test(normalize(m.before)));
  if (mentions.length === 0) return null;
  // Rótulo "Valor" na mesma linha ou na de cima ganha
  const labeled = mentions.find(
    (m) => AMOUNT_LABEL.test(normalize(m.before)) || AMOUNT_LABEL.test(normalize(lines[m.index - 1] || ''))
  );
  return (labeled || mentions[0]).value;
}

function validDate(y, m, d) {
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

// Datas como 17/12/2026, 17/12/26, 17/12, 17 dez 2026, 17 de dezembro de 2026, hoje, ontem
function pickDate(text, now) {
  const flat = normalize(text);
  const year = now.getFullYear();
  const notFuture = (d) => (d && d <= now ? d : null);

  let m = flat.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/);
  if (m) {
    let y = m[3] ? Number(m[3]) : year;
    if (y < 100) y += 2000;
    // Comprovante em inglês escreve mês/dia ("12/17/2026"); o resto, dia/mês
    const english = /\b(amount|paid|payment|purchase|date|you sent|you received)\b/.test(flat);
    const [first, second] = [Number(m[1]), Number(m[2])];
    const monthFirst = second > 12 || (english && first <= 12);
    const [day, month] = monthFirst ? [second, first] : [first, second];
    m = [m[0], String(day), String(month), m[3]];
    const d = validDate(y, Number(m[2]), Number(m[1]));
    // Sem ano e caiu no futuro: é do ano passado (ex.: 30/12 lido em janeiro)
    if (d && !m[3] && d > now) return validDate(y - 1, Number(m[2]), Number(m[1]));
    if (notFuture(d)) return d;
  }

  m = flat.match(new RegExp(`\\b(\\d{1,2})\\s*(?:de\\s+)?${MONTH_RE}[a-z]*\\.?(?:\\s*(?:de\\s+)?(\\d{4}))?`));
  if (m) {
    const month = MONTH_NAMES[m[2]];
    const y = m[3] ? Number(m[3]) : year;
    const d = validDate(y, month, Number(m[1]));
    if (d && !m[3] && d > now) return validDate(y - 1, month, Number(m[1]));
    if (notFuture(d)) return d;
  }

  // Inglês: "Dec 17, 2026"
  m = flat.match(new RegExp(`\\b${MONTH_RE}[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?(?:\\s+(\\d{4}))?\\b`));
  if (m) {
    const month = MONTH_NAMES[m[1]];
    const y = m[3] ? Number(m[3]) : year;
    const d = validDate(y, month, Number(m[2]));
    if (d && !m[3] && d > now) return validDate(y - 1, month, Number(m[2]));
    if (notFuture(d)) return d;
  }

  // AAAA-MM-DD
  m = flat.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (m) {
    const d = validDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (notFuture(d)) return d;
  }

  if (/\b(ontem|yesterday|ayer)\b/.test(flat)) {
    const d = new Date(now);
    d.setDate(d.getDate() - 1);
    return d;
  }
  return null;
}

// Palavras de quem pagou: vencem "recebido" solto (ex.: "Pix enviado ... valor recebido pelo destino")
const OUTGOING = /\b(pix enviado|transferencia enviada|voce enviou|voce pagou|pagamento (efetuado|realizado)|compra (aprovada|realizada)|you sent|you paid|payment sent|transfer sent|purchase (approved|made)|enviaste|pagaste|transferencia enviada|pago (realizado|enviado)|compra aprobada)\b/;
const INCOME = /\b(recebid[oa]|voce recebeu|recebeu um pix|pix recebido|transferencia recebida|deposito recebido|credito em conta|estorno|you received|payment received|transfer received|deposit received|refund|recibiste|recibid[oa]|deposito recibido|reembolso)\b/;

// Quem recebeu (ou mandou) e onde foi a compra
const PARTY_LABEL = /^(para|destino|destinatario|recebedor|favorecido|nome|de|origem|pagador|estabelecimento|loja|local|to|recipient|payee|merchant|store|from|sender|name|beneficiario|comercio|tienda|remitente|ordenante|nombre)\b\s*:?\s*/;
const IGNORE_PARTY = /^(cpf|cnpj|instituicao|banco|agencia|conta|chave|tipo|id|data|valor|r\$|bank|account|date|amount|type|cuenta|fecha|monto)/;

function pickParty(lines, isIncome) {
  const wanted = isIncome
    ? /^(de|origem|pagador|nome|from|sender|name|remitente|ordenante|nombre)\b/
    : /^(para|destino|destinatario|recebedor|favorecido|estabelecimento|loja|local|nome|to|recipient|payee|merchant|store|name|beneficiario|comercio|tienda|nombre)\b/;
  for (let i = 0; i < lines.length; i += 1) {
    const flat = normalize(lines[i]).trim();
    if (!wanted.test(flat)) continue;
    const rest = lines[i].trim().replace(new RegExp(PARTY_LABEL.source, 'i'), '').trim();
    const candidate = rest && !/^:?$/.test(rest) ? rest : (lines[i + 1] || '').trim();
    if (candidate && !IGNORE_PARTY.test(normalize(candidate))) return candidate;
  }
  // Notificação de compra: "Compra de R$ 42,30 aprovada em IFOOD *PEDIDO"
  const inline = lines
    .join(' ')
    .match(/\b(?:aprovada|realizada|efetuada|approved|aprobada|realizada)\s+(?:em|no|na|at|en)\s+([^.,\n]+?)(?:\s+(?:em|no dia|as|às|on|at|el)\s+(?:\d|[a-z]{3}\w*\.?\s+\d)|[.,]|$)/i);
  if (inline) return inline[1].trim();
  const at = lines.join(' ').match(/(?:\bR)?\$\s*[\d.,]+\s+(?:em|no|na|at|en)\s+([A-Za-zÀ-ú0-9*][^.,\n]{1,40})/i);
  if (at) return at[1].trim();
  return '';
}

// Nome de pessoa ou loja: corta CPF/documento e deixa num tamanho que cabe na lista
function tidyDescription(raw) {
  return raw
    .replace(/\b(cpf|cnpj)\b.*$/i, '')
    .replace(/[*•]{3,}.*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .slice(0, 60);
}

export function entryFromReceiptText(text, categories = [], now = new Date()) {
  const raw = String(text || '').replace(/\r/g, '');
  const lines = raw
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return { ok: false, message: t('Não achei texto nesse comprovante.') };

  const amount = pickAmount(lines);
  if (!amount) {
    return { ok: false, message: t('Não achei o valor no comprovante. Tente um print mais nítido ou lance pelos botões.') };
  }

  const flat = normalize(raw);
  const type = INCOME.test(flat) && !OUTGOING.test(flat) ? 'INCOME' : 'EXPENSE';
  const isPix = /\bpix\b/.test(flat);
  const party = tidyDescription(pickParty(lines, type === 'INCOME'));
  const description = party
    ? isPix && !/pix/i.test(party)
      ? type === 'INCOME'
        ? t('Pix de {nome}', { nome: party })
        : t('Pix para {nome}', { nome: party })
      : party
    : isPix
      ? 'Pix'
      : '';

  const found = pickDate(raw, now);
  const categoryId = suggestCategoryForKind(party || description, categories, type) || '';

  return {
    ok: true,
    entry: {
      type,
      amount,
      date: toISODate(found || now),
      description,
      categoryId,
    },
    // O que a pessoa precisa conferir com mais atenção no cartão
    unsure: { date: !found, description: !party },
  };
}
