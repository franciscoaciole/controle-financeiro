const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, categoryByName, prisma } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

test('conta fixa: criar, pagar (gera o lançamento), não pagar duas vezes, desfazer', async () => {
  const { token } = await signUp();
  const home = await categoryByName(token, 'Moradia');

  const bill = await call('POST', '/bills', {
    token,
    body: { description: 'Aluguel', amount: 1200, dueDay: 10, categoryId: home.id },
  });
  assert.equal(bill.status, 201);
  assert.equal(bill.body.category.name, 'Moradia');

  const paid = await call('POST', `/bills/${bill.body.id}/pay`, { token, body: { month: '2026-12', date: '2026-12-09' } });
  assert.equal(paid.status, 201);
  assert.equal(paid.body.payment.month, '2026-12');
  assert.equal(Number(paid.body.transaction.amount), 1200);

  // A trava (billId, month) é do banco: só um Postgres de verdade prova isso
  const twice = await call('POST', `/bills/${bill.body.id}/pay`, { token, body: { month: '2026-12' } });
  assert.equal(twice.status, 409);
  assert.equal(await prisma.transaction.count({ where: { description: 'Aluguel' } }), 1);

  const undo = await call('DELETE', `/bills/${bill.body.id}/pay/2026-12`, { token });
  assert.equal(undo.status, 204);
  // apagar o lançamento desfaz o pagamento (cascata)
  assert.equal(await prisma.billPayment.count(), 0);
  assert.equal(await prisma.transaction.count({ where: { description: 'Aluguel' } }), 0);
});

test('lista de contas fixas e categoria presa à conta', async () => {
  const { token } = await signUp();
  const subs = await categoryByName(token, 'Assinaturas');
  const salary = await categoryByName(token, 'Salário');

  const income = await call('POST', '/bills', {
    token,
    body: { description: 'Errado', amount: 10, dueDay: 5, categoryId: salary.id },
  });
  assert.equal(income.status, 400);

  const created = await call('POST', '/bills', {
    token,
    body: { description: 'Streaming', amount: 39.9, dueDay: 31, categoryId: subs.id },
  });
  assert.equal(created.status, 201);

  const list = await call('GET', '/bills', { token });
  assert.equal(list.status, 200);
  assert.ok(JSON.stringify(list.body).includes('Streaming'));

  // categoria usada por conta fixa não pode ser apagada
  assert.equal((await call('DELETE', `/categories/${subs.id}`, { token })).status, 409);

  assert.equal((await call('DELETE', `/bills/${created.body.id}`, { token })).status, 204);
  assert.equal((await call('DELETE', `/categories/${subs.id}`, { token })).status, 204);
});
