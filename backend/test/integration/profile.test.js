const test = require('node:test');
const assert = require('node:assert/strict');
const { start, stop, resetDatabase, call, signUp, prisma, address } = require('./helpers');

test.before(async () => {
  await start();
  await resetDatabase();
});
test.after(stop);

// Uma imagem WebP mínima (cabeçalho RIFF....WEBP) e um JPEG mínimo (FF D8 FF)
const WEBP = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBPVP8 '), Buffer.alloc(64, 7)]);
const JPEG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 3)]);

async function raw(method, path, { token, type, body } = {}) {
  const headers = { Authorization: `Bearer ${token}` };
  if (type) headers['Content-Type'] = type;
  const res = await fetch(address() + path, { method, headers, body });
  const buf = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buf };
}

test('perfil: começa pelo mês, salva apelido e dia do pagamento', async () => {
  const { token } = await signUp('Francisco Aciole');

  const first = await call('GET', '/account/profile', { token });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, {
    name: 'Francisco Aciole',
    nickname: null,
    pay: { mode: 'MONTH', day1: null, day2: null, shiftWeekend: true },
    avatarUpdatedAt: null,
  });

  const saved = await call('PUT', '/account/profile', {
    token,
    body: { nickname: '  Chico  ', pay: { mode: 'TWICE', day1: 20, day2: 5, shiftWeekend: false } },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.body.nickname, 'Chico');
  assert.deepEqual(saved.body.pay, { mode: 'TWICE', day1: 20, day2: 5, shiftWeekend: false });

  // Mandar só o apelido não mexe no pagamento; apelido vazio volta ao nome
  const onlyName = await call('PUT', '/account/profile', { token, body: { nickname: '' } });
  assert.equal(onlyName.body.nickname, null);
  assert.equal(onlyName.body.pay.mode, 'TWICE');

  // Voltar pra "varia" limpa os dias
  const month = await call('PUT', '/account/profile', { token, body: { pay: { mode: 'MONTH' } } });
  assert.deepEqual(month.body.pay, { mode: 'MONTH', day1: null, day2: null, shiftWeekend: true });
});

test('perfil: recusa dado fora do combinado', async () => {
  const { token } = await signUp('Bia');
  const bad = [
    { nickname: 'x'.repeat(21) },
    { nickname: '<script>' },
    { pay: { mode: 'FIXED' } },
    { pay: { mode: 'FIXED', day1: 32 } },
    { pay: { mode: 'TWICE', day1: 5, day2: 5 } },
    { pay: { mode: 'BUSINESS', day1: 11 } },
    { pay: { mode: 'SEMANAL', day1: 1 } },
  ];
  for (const body of bad) {
    const res = await call('PUT', '/account/profile', { token, body });
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.ok(res.body.error);
  }
});

test('foto: guarda pequena, devolve sem cache e apaga', async () => {
  const { token } = await signUp('Cris');

  assert.equal((await raw('GET', '/account/avatar', { token })).status, 404);

  const up = await raw('PUT', '/account/avatar', { token, type: 'image/webp', body: WEBP });
  assert.equal(up.status, 200);
  const profile = await call('GET', '/account/profile', { token });
  assert.ok(profile.body.avatarUpdatedAt);

  const got = await raw('GET', '/account/avatar', { token });
  assert.equal(got.status, 200);
  assert.equal(got.headers.get('content-type'), 'image/webp');
  assert.match(got.headers.get('cache-control'), /no-store/);
  assert.ok(got.buf.equals(WEBP));

  // JPEG também vale (Safari antigo não gera WebP)
  assert.equal((await raw('PUT', '/account/avatar', { token, type: 'image/jpeg', body: JPEG })).status, 200);
  assert.equal((await raw('GET', '/account/avatar', { token })).headers.get('content-type'), 'image/jpeg');

  assert.equal((await raw('DELETE', '/account/avatar', { token })).status, 204);
  assert.equal((await raw('GET', '/account/avatar', { token })).status, 404);
  assert.equal((await call('GET', '/account/profile', { token })).body.avatarUpdatedAt, null);
});

test('foto: recusa o que não é imagem, tipo trocado e arquivo grande', async () => {
  const { token } = await signUp('Duda');
  const html = Buffer.from('<html><script>alert(1)</script></html>');
  assert.equal((await raw('PUT', '/account/avatar', { token, type: 'image/webp', body: html })).status, 400);
  // JPEG dizendo que é WebP
  assert.equal((await raw('PUT', '/account/avatar', { token, type: 'image/webp', body: JPEG })).status, 400);
  assert.equal((await raw('PUT', '/account/avatar', { token, type: 'image/png', body: WEBP })).status, 415);
  const big = Buffer.concat([WEBP, Buffer.alloc(90 * 1024)]);
  assert.equal((await raw('PUT', '/account/avatar', { token, type: 'image/webp', body: big })).status, 413);
});

test('meta: cria, guarda, tira, desfaz e conta o guardado desde uma data', async () => {
  const { token } = await signUp('Eva');

  assert.deepEqual((await call('GET', '/goals', { token })).body, []);

  const created = await call('POST', '/goals', {
    token,
    body: { name: 'Viagem pra Valência', icon: 'viagem', color: 'lime', target: 3000, deadline: '2027-06-30' },
  });
  assert.equal(created.status, 201);
  const goal = created.body;
  assert.equal(goal.target, 3000);
  assert.equal(goal.saved, 0);

  // Uma meta por vez, por enquanto
  const second = await call('POST', '/goals', { token, body: { name: 'Carro', icon: 'carro', color: 'pos', target: 100 } });
  assert.equal(second.status, 409);

  const d1 = await call('POST', `/goals/${goal.id}/deposits`, { token, body: { amount: 200, date: '2026-12-10' } });
  assert.equal(d1.status, 201);
  const d2 = await call('POST', `/goals/${goal.id}/deposits`, { token, body: { amount: 50.5, date: '2026-12-16' } });
  await call('POST', `/goals/${goal.id}/deposits`, { token, body: { amount: -30, date: '2026-12-17' } });

  // Não dá pra tirar mais do que tem
  const tooMuch = await call('POST', `/goals/${goal.id}/deposits`, { token, body: { amount: -1000 } });
  assert.equal(tooMuch.status, 400);

  const list = await call('GET', '/goals?from=2026-12-15', { token });
  assert.equal(list.body.length, 1);
  assert.equal(list.body[0].saved, 220.5);
  assert.equal(list.body[0].savedSince, 20.5); // 50,50 - 30 desde o dia 15
  assert.equal(list.body[0].deposits[0].amount, -30);

  // Desfazer a última
  const undo = await call('DELETE', `/goals/${goal.id}/deposits/${d2.body.id}`, { token });
  assert.equal(undo.status, 204);
  assert.equal((await call('GET', '/goals', { token })).body[0].saved, 170);

  const edited = await call('PUT', `/goals/${goal.id}`, { token, body: { color: 'warn', target: 2500, deadline: null } });
  assert.equal(edited.status, 200);
  assert.equal(edited.body.color, 'warn');
  assert.equal(edited.body.deadline, null);
});

test('meta: valida e não deixa mexer na meta dos outros', async () => {
  const a = await signUp('Fê');
  const b = await signUp('Gabi');
  const bad = [
    { name: '', icon: 'viagem', color: 'lime', target: 10 },
    { name: 'Ok', icon: 'foguete', color: 'lime', target: 10 },
    { name: 'Ok', icon: 'viagem', color: '#ff0000', target: 10 },
    { name: 'Ok', icon: 'viagem', color: 'lime', target: 0 },
  ];
  for (const body of bad) assert.equal((await call('POST', '/goals', { token: a.token, body })).status, 400);

  const goal = (await call('POST', '/goals', { token: a.token, body: { name: 'Casa', icon: 'casa', color: 'pos', target: 50 } })).body;
  assert.equal((await call('POST', `/goals/${goal.id}/deposits`, { token: b.token, body: { amount: 10 } })).status, 404);
  assert.equal((await call('PUT', `/goals/${goal.id}`, { token: b.token, body: { name: 'Minha' } })).status, 404);
  assert.equal((await call('DELETE', `/goals/${goal.id}`, { token: b.token })).status, 404);
  assert.equal((await call('POST', `/goals/${goal.id}/deposits`, { token: a.token, body: { amount: 0 } })).status, 400);

  assert.equal((await call('DELETE', `/goals/${goal.id}`, { token: a.token })).status, 204);
  assert.deepEqual((await call('GET', '/goals', { token: a.token })).body, []);
});

test('excluir a conta apaga foto, metas e guardados', async () => {
  const { token, password, user } = await signUp('Hel');
  await raw('PUT', '/account/avatar', { token, type: 'image/webp', body: WEBP });
  const goal = (await call('POST', '/goals', { token, body: { name: 'Presente', icon: 'presente', color: 'accent', target: 80 } })).body;
  await call('POST', `/goals/${goal.id}/deposits`, { token, body: { amount: 20 } });

  assert.equal((await call('DELETE', '/account', { token, body: { password } })).status, 204);
  assert.equal(await prisma.userAvatar.count({ where: { userId: user.id } }), 0);
  assert.equal(await prisma.goal.count({ where: { userId: user.id } }), 0);
  assert.equal(await prisma.goalDeposit.count({ where: { userId: user.id } }), 0);
});

// O navegador guardava a resposta e, com o 304, devolvia um X-Session-Token antigo:
// depois de trocar a senha, o app voltava ao token velho e caía no login.
test('dados da conta nunca ficam guardados no navegador', async () => {
  const { token } = await signUp('Cache Teste');
  for (const path of ['/account/profile', '/premium', '/categories']) {
    const res = await raw('GET', path, { token });
    assert.equal(res.status, 200, path);
    assert.match(res.headers.get('cache-control') || '', /no-store/, path);
    assert.equal(res.headers.get('etag'), null, path);
  }
});

// Teste de QA: desfazer um guardado antigo depois de tirar deixava a meta negativa,
// e dois "tirar" ao mesmo tempo passavam do que estava guardado.
// (Uma conta só: o cadastro tem limite por rede.)
test('meta nunca fica negativa: desfazer antigo e dois tirar ao mesmo tempo', async () => {
  const { token } = await signUp('Meta Saldo');
  const newGoal = async (name) =>
    (await call('POST', '/goals', { token, body: { name, icon: 'carro', color: 'lime', target: 500 } })).body;
  const saved = async () => (await call('GET', '/goals', { token })).body[0].saved;

  const carro = await newGoal('Carro');
  const d1 = await call('POST', `/goals/${carro.id}/deposits`, { token, body: { amount: 100 } });
  await call('POST', `/goals/${carro.id}/deposits`, { token, body: { amount: -80 } });
  const undo = await call('DELETE', `/goals/${carro.id}/deposits/${d1.body.id}`, { token });
  assert.equal(undo.status, 409);
  assert.equal(await saved(), 20);
  await call('DELETE', `/goals/${carro.id}`, { token });

  const moto = await newGoal('Moto');
  await call('POST', `/goals/${moto.id}/deposits`, { token, body: { amount: 100 } });
  const results = await Promise.all(
    Array.from({ length: 4 }, () => call('POST', `/goals/${moto.id}/deposits`, { token, body: { amount: -60 } })),
  );
  assert.equal(results.filter((r) => r.status === 201).length, 1);
  assert.equal(await saved(), 40);
});
