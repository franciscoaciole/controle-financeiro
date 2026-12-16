const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, categoryByName } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

test('criar, renomear e apagar categoria sem uso', async () => {
  const { token } = await signUp();
  const created = await call('POST', '/categories', { token, body: { name: '  Pets  ', type: 'EXPENSE' } });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Pets');

  const renamed = await call('PUT', `/categories/${created.body.id}`, { token, body: { name: 'Bichos' } });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, 'Bichos');

  // sem uso, o tipo ainda pode mudar
  const retyped = await call('PUT', `/categories/${created.body.id}`, { token, body: { type: 'INCOME' } });
  assert.equal(retyped.status, 200);
  assert.equal(retyped.body.type, 'INCOME');

  assert.equal((await call('DELETE', `/categories/${created.body.id}`, { token })).status, 204);
  assert.equal(await categoryByName(token, 'Bichos'), undefined);
});

test('categoria em uso não troca de tipo nem pode ser apagada', async () => {
  const { token } = await signUp();
  const food = await categoryByName(token, 'Alimentação');
  await call('POST', '/transactions', {
    token,
    body: { description: 'Feira', amount: 30, date: '2026-12-05', categoryId: food.id },
  });

  const retype = await call('PUT', `/categories/${food.id}`, { token, body: { type: 'INCOME' } });
  assert.equal(retype.status, 409);
  const remove = await call('DELETE', `/categories/${food.id}`, { token });
  assert.equal(remove.status, 409);
});

test('dados de outra pessoa não aparecem nem podem ser mexidos', async () => {
  const ana = await signUp('Ana');
  const bia = await signUp('Bia');
  const anaFood = await categoryByName(ana.token, 'Alimentação');

  const biaList = await call('GET', '/categories', { token: bia.token });
  assert.ok(!biaList.body.some((c) => c.id === anaFood.id));
  assert.equal((await call('PUT', `/categories/${anaFood.id}`, { token: bia.token, body: { name: 'X' } })).status, 404);
  assert.equal((await call('DELETE', `/categories/${anaFood.id}`, { token: bia.token })).status, 404);
});

test('entrada inválida volta 400 com mensagem', async () => {
  const { token } = await signUp();
  const noName = await call('POST', '/categories', { token, body: { name: '', type: 'EXPENSE' } });
  assert.equal(noName.status, 400);
  const badType = await call('POST', '/categories', { token, body: { name: 'Algo', type: 'OUTRO' } });
  assert.equal(badType.status, 400);
});
