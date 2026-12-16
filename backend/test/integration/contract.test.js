// Contrato: as respostas REAIS da API (Postgres de verdade) têm o formato
// que o frontend espera (shared/contracts.mjs). Se alguém mudar um campo
// no back sem mudar o contrato, este teste quebra antes de chegar ao app.
const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, categoryByName } = require('./helpers');
const { response, input, firstError } = require('../../src/lib/contracts');

function assertMatches(schema, body, label) {
  const result = schema.safeParse(body);
  assert.ok(result.success, `${label} fora do contrato: ${JSON.stringify(result.error?.issues)}`);
}

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

test('auth, categorias, lançamentos e resumo seguem o contrato', async () => {
  const email = `contrato-${Date.now()}@teste.dev`;
  const password = 'Senha-Forte-De-Teste-9137';
  const reg = await call('POST', '/auth/register', { body: { name: 'Contrato', email, password } });
  assertMatches(response.message, reg.body, 'cadastro');

  const login = await call('POST', '/auth/login', { body: { email, password } });
  assertMatches(response.login, login.body, 'login');
  const { token } = login.body;

  const cats = await call('GET', '/categories', { token });
  assertMatches(response.categoryList, cats.body, 'lista de categorias');

  const created = await call('POST', '/categories', { token, body: { name: 'Pets', type: 'EXPENSE' } });
  assertMatches(response.category, created.body, 'categoria criada');
  const renamed = await call('PUT', `/categories/${created.body.id}`, { token, body: { name: 'Bichos' } });
  assertMatches(response.category, renamed.body, 'categoria editada');

  const food = await categoryByName(token, 'Alimentação');
  const tx = await call('POST', '/transactions', {
    token,
    body: { description: 'Feira', amount: 42.5, date: '2026-12-03', categoryId: food.id },
  });
  assertMatches(response.transaction, tx.body, 'lançamento criado');
  const edited = await call('PUT', `/transactions/${tx.body.id}`, { token, body: { amount: '40' } });
  assertMatches(response.transaction, edited.body, 'lançamento editado');

  for (const path of ['/transactions', '/transactions?month=2026-12', '/transactions?limit=3']) {
    const list = await call('GET', path, { token });
    assertMatches(response.transactionList, list.body, `lista ${path}`);
  }

  const imported = await call('POST', '/transactions/import', {
    token,
    body: { transactions: [{ description: 'Pão', amount: 8, date: '2026-12-04', categoryId: food.id }] },
  });
  assertMatches(response.import, imported.body, 'importação');

  const summary = await call('GET', '/transactions/summary', { token });
  assertMatches(response.summary, summary.body, 'resumo');
});

test('erros de entrada seguem o contrato e a frase é a mesma do app', async () => {
  const { token } = await signUp();
  const food = await categoryByName(token, 'Alimentação');
  const bad = { description: 'X', amount: '-5', date: '2026-12-01', categoryId: food.id };

  const res = await call('POST', '/transactions', { token, body: bad });
  assert.equal(res.status, 400);
  assertMatches(response.error, res.body, 'erro');
  // o app mostra a mesma frase sem precisar ir ao servidor
  assert.equal(res.body.error, firstError(input.transactionCreate.safeParse(bad)));

  const badCat = { name: '', type: 'EXPENSE' };
  const resCat = await call('POST', '/categories', { token, body: badCat });
  assert.equal(resCat.body.error, firstError(input.categoryCreate.safeParse(badCat)));
});
