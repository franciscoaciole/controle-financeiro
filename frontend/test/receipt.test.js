import { test } from 'node:test';
import assert from 'node:assert/strict';
import { entryFromReceiptText } from '../src/lib/receipt.js';

const categories = [
  { id: 'c-ali', name: 'Alimentação', type: 'EXPENSE' },
  { id: 'c-tra', name: 'Transporte', type: 'EXPENSE' },
  { id: 'c-sal', name: 'Salário', type: 'INCOME' },
];
const now = new Date(2026, 11, 17, 10, 0);

test('comprovante de Pix enviado: valor, data e para quem', () => {
  const r = entryFromReceiptText(
    `Comprovante de transferência
Pix enviado
Valor
R$ 1.250,00
Data
16/12/2026 às 19:42
Para
Maria Silva Souza
CPF ***.456.789-**
Instituição
Banco Exemplo`,
    categories,
    now
  );
  assert.equal(r.ok, true);
  assert.deepEqual(r.entry, {
    type: 'EXPENSE',
    amount: 1250,
    date: '2026-12-16',
    description: 'Pix para Maria Silva Souza',
    categoryId: '',
  });
  assert.deepEqual(r.unsure, { date: false, description: false });
});

test('Pix recebido vira receita', () => {
  const r = entryFromReceiptText(`Você recebeu um Pix
R$ 80,00
De: João Pereira
15 dez 2026`, categories, now);
  assert.equal(r.entry.type, 'INCOME');
  assert.equal(r.entry.amount, 80);
  assert.equal(r.entry.date, '2026-12-15');
  assert.equal(r.entry.description, 'Pix de João Pereira');
});

test('notificação de compra no cartão: loja e categoria sugerida', () => {
  const r = entryFromReceiptText('Compra de R$ 42,30 APROVADA em IFOOD *PEDIDO em 17/12 às 12:01. Saldo disponível R$ 900,00', categories, now);
  assert.equal(r.entry.amount, 42.3);
  assert.equal(r.entry.description, 'IFOOD *PEDIDO');
  assert.equal(r.entry.categoryId, 'c-ali');
  assert.equal(r.entry.date, '2026-12-17');
});

test('saldo e limite não são confundidos com o valor', () => {
  const r = entryFromReceiptText(`Saldo disponível R$ 3.000,00
Uber *Trip
Valor R$ 18,90`, categories, now);
  assert.equal(r.entry.amount, 18.9);
});

test('sem data: usa hoje e avisa; data sem ano no futuro é do ano passado', () => {
  const r = entryFromReceiptText('Pagamento R$ 10,00', categories, now);
  assert.equal(r.entry.date, '2026-12-17');
  assert.equal(r.unsure.date, true);
  const jan = entryFromReceiptText('Compra R$ 10,00 em 30/12', categories, new Date(2027, 0, 5));
  assert.equal(jan.entry.date, '2026-12-30');
});

test('sem valor: explica o que fazer', () => {
  const r = entryFromReceiptText('Comprovante\nTransferência realizada', categories, now);
  assert.equal(r.ok, false);
  assert.match(r.message, /valor/);
});

test('print lido com ruído: RS no lugar de R$ e ponto no lugar da vírgula', () => {
  const now = new Date(2026, 11, 17, 10);
  const r = entryFromReceiptText('Comprovante de Pix\nValor RS 38.50\nPara\nPadaria Pão Quente\n17/12/2026', [], now);
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 38.5);
  const big = entryFromReceiptText('Valor R$ 1.234,56\n17/12/2026', [], now);
  assert.equal(big.entry.amount, 1234.56);
  const thousand = entryFromReceiptText('Valor R$ 1.200\n17/12/2026', [], now);
  assert.equal(thousand.entry.amount, 1200);
});

test('comprovante de exemplo da demonstração vira um gasto de padaria', async () => {
  const { sampleReceiptText } = await import('../src/lib/receiptReader.js');
  const r = entryFromReceiptText(sampleReceiptText(new Date()), []);
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 38.5);
  assert.equal(r.entry.type, 'EXPENSE');
  assert.match(r.entry.description, /Padaria/);
});

test('Pix enviado com "recebido" no texto continua sendo gasto', () => {
  const r = entryFromReceiptText(`Pix enviado
Valor R$ 32,00
Para: Mercadinho Exemplo
Valor recebido pelo destino em 16/12/2026`, categories, now);
  assert.equal(r.entry.type, 'EXPENSE');
  assert.equal(r.entry.amount, 32);
});

// QA dez/2026: valor acima do teto do app passava pro cartão e estourava a tela
test('valor acima de R$ 99.999.999,99 não é lido como o valor do comprovante', () => {
  const r = entryFromReceiptText('Pix enviado\nValor\nR$ 99.999.999.999,99\nPara\nFulano', categories, now);
  assert.equal(r.ok, false);
});

test('valor gigante (número de documento) é pulado e o valor certo é usado', () => {
  const r = entryFromReceiptText('Documento R$ 123456789012\nPix enviado\nValor: R$ 42,50', categories, now);
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 42.5);
});

test('o teto exato ainda vale', () => {
  const r = entryFromReceiptText('Pix enviado\nValor\nR$ 99.999.999,99', categories, now);
  assert.equal(r.entry.amount, 99999999.99);
});
