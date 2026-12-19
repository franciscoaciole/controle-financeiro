import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centerSquare, avatarErrorMessage, AvatarError, PHOTO_FALLBACK } from '../src/lib/avatarImage.js';

test('recorte quadrado do centro', () => {
  assert.deepEqual(centerSquare(4000, 3000), { sx: 500, sy: 0, side: 3000 });
  assert.deepEqual(centerSquare(1080, 1920), { sx: 0, sy: 420, side: 1080 });
  assert.deepEqual(centerSquare(256, 256), { sx: 0, sy: 0, side: 256 });
});

// QA dez/2026: foto que o aparelho não consegue abrir dizia "Sem conexão com o servidor"
test('mensagem de erro da foto: problema da foto não vira "sem conexão"', () => {
  assert.equal(avatarErrorMessage(new AvatarError('Escolha uma foto.')), 'Escolha uma foto.');
  assert.equal(avatarErrorMessage(new DOMException('The source image could not be decoded.', 'InvalidStateError')), PHOTO_FALLBACK);
  const server = { isAxiosError: true, response: { data: { error: 'Foto grande demais.' } } };
  assert.equal(avatarErrorMessage(server), 'Foto grande demais.');
  const offline = { isAxiosError: true };
  assert.match(avatarErrorMessage(offline), /conexão/);
});
