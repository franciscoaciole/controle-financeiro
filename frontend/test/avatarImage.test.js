import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centerSquare } from '../src/lib/avatarImage.js';

test('recorte quadrado do centro', () => {
  assert.deepEqual(centerSquare(4000, 3000), { sx: 500, sy: 0, side: 3000 });
  assert.deepEqual(centerSquare(1080, 1920), { sx: 0, sy: 420, side: 1080 });
  assert.deepEqual(centerSquare(256, 256), { sx: 0, sy: 0, side: 256 });
});
