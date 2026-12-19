import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenExpired, renewedToken, isStaleRequest } from '../src/lib/token.js';

const base64url = (text) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jwt = (payload) => `x.${base64url(JSON.stringify(payload))}.y`;

test('token válido não expira antes da hora', () => {
  const now = Date.UTC(2026, 11, 17);
  assert.equal(tokenExpired(jwt({ sub: 1, exp: now / 1000 + 3600 }), now), false);
});

test('token vencido, quebrado ou ausente conta como expirado', () => {
  const now = Date.UTC(2026, 11, 17);
  assert.equal(tokenExpired(jwt({ sub: 1, exp: now / 1000 - 1 }), now), true);
  assert.equal(tokenExpired('lixo', now), true);
  assert.equal(tokenExpired('a.%%%.b', now), true);
  assert.equal(tokenExpired(null, now), true);
});

test('token sem exp fica a cargo do servidor', () => {
  assert.equal(tokenExpired(jwt({ sub: 1 })), false);
});

test('token renovado só substitui uma sessão salva e só se estiver no prazo', () => {
  const now = Date.UTC(2026, 11, 17);
  const atual = jwt({ userId: 'u', exp: now / 1000 + 3600 });
  const novo = jwt({ userId: 'u', exp: now / 1000 + 30 * 86400 });
  assert.equal(renewedToken(atual, novo, now), novo);
  assert.equal(renewedToken(null, novo, now), null); // depois de sair
  assert.equal(renewedToken(atual, undefined, now), null); // servidor não renovou
  assert.equal(renewedToken(atual, atual, now), null);
  assert.equal(renewedToken(atual, 'lixo', now), null);
  assert.equal(renewedToken(atual, jwt({ exp: now / 1000 - 1 }), now), null);
});

// Pedido que saiu com um token e voltou depois que o token mudou (troca de senha,
// novo login): a resposta não pode derrubar nem trocar a sessão nova.
test('isStaleRequest: só é velho quando saiu com outro token', () => {
  assert.equal(isStaleRequest('antigo', 'novo'), true);
  assert.equal(isStaleRequest('mesmo', 'mesmo'), false);
  assert.equal(isStaleRequest(undefined, 'novo'), false); // pedido sem token (login)
  assert.equal(isStaleRequest('antigo', null), false); // já saiu da conta: 401 segue o caminho normal
});

test('isStaleRequest: durante a troca de senha, o 401 do token que está saindo não derruba a sessão', () => {
  // A senha mudou no servidor, mas a resposta com o token novo ainda não chegou
  assert.equal(isStaleRequest('antigo', 'antigo', 'antigo'), true);
  // Pedido feito com outro token durante a troca segue a regra normal
  assert.equal(isStaleRequest('outro', 'outro', 'antigo'), false);
  // Sem troca em andamento, nada muda
  assert.equal(isStaleRequest('antigo', 'antigo', null), false);
});
