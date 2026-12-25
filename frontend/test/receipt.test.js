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

// Comprovantes em inglês e espanhol
import { entryFromReceiptText as fromText } from '../src/lib/receipt.js';
const hoje = new Date(2026, 11, 20, 12);
const cats = [
  { id: 'food', name: 'Food', type: 'EXPENSE' },
  { id: 'sal', name: 'Salario', type: 'INCOME' },
];

test('comprovante em inglês: valor com ponto, mês/dia e destinatário', () => {
  const r = fromText('Transfer sent\nAmount\n$1,234.56\nTo\nJohn Smith\nDate\n12/18/2026', cats, hoje);
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 1234.56);
  assert.equal(r.entry.type, 'EXPENSE');
  assert.equal(r.entry.date, '2026-12-18');
  assert.equal(r.entry.description, 'John Smith');
});

test('notificação em inglês: compra aprovada numa loja', () => {
  const r = fromText('Purchase of R$ 42.30 approved at SUPERMARKET XYZ on Dec 17, 2026', cats, hoje);
  assert.equal(r.entry.amount, 42.3);
  assert.equal(r.entry.date, '2026-12-17');
  assert.equal(r.entry.description, 'SUPERMARKET XYZ');
  assert.equal(r.entry.categoryId, 'food');
});

test('comprovante em espanhol: recibido, valor depois do símbolo e fecha por extenso', () => {
  const r = fromText('Transferencia recibida\nMonto\n1.500,00 R$\nRemitente\nEmpresa ABC\n15 de diciembre de 2026', cats, hoje);
  assert.equal(r.entry.amount, 1500);
  assert.equal(r.entry.type, 'INCOME');
  assert.equal(r.entry.date, '2026-12-15');
  assert.equal(r.entry.description, 'Empresa ABC');
});

test('saldo e comissão em inglês e espanhol não viram o valor', () => {
  assert.equal(fromText('Balance $ 900.00\nAmount $ 25.00', cats, hoje).entry.amount, 25);
  assert.equal(fromText('Comisión R$ 2,00\nImporte R$ 80,00', cats, hoje).entry.amount, 80);
});

test('o comprovante de exemplo é lido nos três idiomas', async () => {
  const { sampleReceiptText } = await import('../src/lib/receiptReader.js');
  for (const lang of ['pt', 'en', 'es']) {
    const r = fromText(sampleReceiptText(hoje, lang), cats, hoje);
    assert.equal(r.entry.amount, 38.5, lang);
    assert.equal(r.entry.date, '2026-12-20', lang);
    assert.equal(r.unsure.description, false, lang);
  }
});
