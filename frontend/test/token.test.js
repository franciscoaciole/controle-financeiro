import { test } from 'node:test';
import assert from 'node:assert/strict';
import { tokenExpired } from '../src/lib/token.js';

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
