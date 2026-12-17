import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseStatement, deriveRows, descriptionKey } from '../src/lib/statementParser.js';
import { suggestCategoryForKind } from '../src/lib/categorySuggestion.js';

const categories = [
  { id: 'c-sal', name: 'Salário', type: 'INCOME' },
  { id: 'c-ali', name: 'Alimentação', type: 'EXPENSE' },
  { id: 'c-tra', name: 'Transporte', type: 'EXPENSE' },
  { id: 'c-sau', name: 'Saúde', type: 'EXPENSE' },
  { id: 'c-ass', name: 'Assinaturas', type: 'EXPENSE' },
];

const pick = (r) => r.rows.map((x) => [x.date, x.description, x.amount, x.kind]);

test('Nubank conta: reconhece o banco e é extrato de conta', () => {
  const r = parseStatement(`Data,Valor,Identificador,Descrição
20/10/2026,-25.90,id1,Compra no débito - Ifood
21/10/2026,150.00,id2,Transferência recebida pelo Pix`);
  assert.equal(r.bank, 'nubank');
  assert.equal(r.source, 'account');
  assert.equal(r.rows[0].ref, 'id1');
});

test('Nubank fatura: gasto positivo e pagamento da fatura já vem desmarcado', () => {
  const r = parseStatement(`date,title,amount
2026-10-20,Ifood *Pedido,42.30
2026-10-12,Pagamento recebido,-500.00`);
  assert.equal(r.bank, 'nubank');
  assert.equal(r.source, 'card');
  const rows = deriveRows({ baseRows: r.rows, categories, source: r.source });
  assert.equal(rows[0].kind, 'EXPENSE');
  assert.equal(rows[0].selected, true);
  assert.equal(rows[1].cardPayment, true);
  assert.equal(rows[1].selected, false);
});

test('Banco do Brasil: coluna Tipo diz entrada ou saída e saldo fica de fora', () => {
  const r = parseStatement(`"Data","Lançamento","Detalhes","N° documento","Valor","Tipo Lançamento"
"30/09/2026","S A L D O","","","1.000,00",""
"01/10/2026","Pix - Enviado","Mercado","123","50,00","Saída"
"02/10/2026","Pix - Recebido","Fulano","124","200,00","Entrada"`);
  assert.equal(r.bank, 'bb');
  assert.deepEqual(r.rows.map((x) => [x.amount, x.kind]), [[50, 'EXPENSE'], [200, 'INCOME']]);
  assert.equal(r.skipped, 1);
});

test('Inter: Data Lançamento, Histórico e Valor com vírgula', () => {
  const r = parseStatement(`Extrato Conta Corrente
Conta ;1234
Data Lançamento;Histórico;Descrição;Valor;Saldo
01/10/2026;Pix enviado ;Padaria;-12,50;987,50`);
  assert.equal(r.bank, 'inter');
  assert.deepEqual(pick(r)[0].slice(2), [12.5, 'EXPENSE']);
});

test('Mercado Pago: relatório com release_date e valor líquido', () => {
  const r = parseStatement(`RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE
01-10-2026;Pagamento com QR Pix;111;-30,00;70,00
02-10-2026;Transferência recebida;112;100,00;170,00`);
  assert.equal(r.bank, 'mercadopago');
  assert.deepEqual(r.rows.map((x) => [x.date, x.amount, x.kind]), [
    ['2026-10-01', 30, 'EXPENSE'],
    ['2026-10-02', 100, 'INCOME'],
  ]);
});

test('C6 fatura: usa o valor em reais, não o em dólar', () => {
  const r = parseStatement(`Data de Compra;Nome no Cartão;Final do Cartão;Categoria;Descrição;Parcela;Valor (em US$);Cotação (em R$);Valor (em R$)
05/10/2026;FULANO;1234;Serviços;NETFLIX.COM;Única;0;0;39,90
06/10/2026;FULANO;1234;Serviços;OPENAI CHATGPT;Única;20,00;5,50;110,00`);
  assert.equal(r.bank, 'c6');
  assert.equal(r.source, 'card');
  assert.deepEqual(r.rows.map((x) => x.amount), [39.9, 110]);
});

test('Itaú em texto sem cabeçalho: acha as colunas sozinho', () => {
  const r = parseStatement(`01/10/2026;SUPERMERCADO BOM;-150,75
02/10/2026;SALARIO;3000,00
03/10/2026;DROGARIA SAO PAULO;-42,00`);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 3);
  assert.equal(r.rows[1].kind, 'INCOME');
});

test('OFX: reconhece banco pelo código, fatura de cartão e ignora FITID repetido', () => {
  const r = parseStatement(`<OFX><CREDITCARDMSGSRSV1><CCSTMTTRNRS><CCSTMTRS>
<BANKACCTFROM><BANKID>0341</BANKACCTFROM>
<STMTTRN><DTPOSTED>20261020<TRNAMT>-10.00<FITID>x1<MEMO>Padaria</STMTTRN>
<STMTTRN><DTPOSTED>20261020<TRNAMT>-10.00<FITID>x1<MEMO>Padaria</STMTTRN>
</CCSTMTRS></CCSTMTTRNRS></CREDITCARDMSGSRSV1></OFX>`);
  assert.equal(r.bank, 'itau');
  assert.equal(r.source, 'card');
  assert.equal(r.rows.length, 1);
});

test('repetidos: mesmo dia e valor com outro nome fica como "parecido" e desmarcado', () => {
  const base = [{ id: 0, date: '2026-10-20', description: 'PIX MARIA S', amount: 80, kind: 'EXPENSE' }];
  const existing = [{ date: '2026-10-20T00:00:00.000Z', amount: '80.00', description: 'Presente da Maria' }];
  const [row] = deriveRows({ baseRows: base, categories, existing });
  assert.equal(row.duplicate, true);
  assert.equal(row.duplicateKind, 'similar');
  assert.equal(row.selected, false);
});

test('aprende com o histórico: repete a categoria que a pessoa já usou', () => {
  const base = [{ id: 0, date: '2026-10-20', description: 'PIX MARIA S', amount: 80, kind: 'EXPENSE' }];
  const history = [{ description: 'Pix Maria S', type: 'EXPENSE', categoryId: 'c-ali' }];
  const [row] = deriveRows({ baseRows: base, categories, history });
  assert.equal(row.categoryId, 'c-ali');
  assert.equal(descriptionKey('PIX - Maria S.'), descriptionKey('pix maria s'));
});

test('sugestão por tipo: palavras inteiras, só categorias do tipo certo', () => {
  assert.equal(suggestCategoryForKind('DROGARIA SAO PAULO', categories, 'EXPENSE'), 'c-sau');
  assert.equal(suggestCategoryForKind('NETFLIX.COM', categories, 'EXPENSE'), 'c-ass');
  assert.equal(suggestCategoryForKind('Salário Empresa', categories, 'EXPENSE'), null);
  assert.equal(suggestCategoryForKind('Barbearia do Zé', categories, 'EXPENSE'), null);
});
