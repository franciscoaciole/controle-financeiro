import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BANK_GUIDES, getBankGuide } from '../src/lib/bankGuides.js';
import { BANK_NAMES } from '../src/lib/statementParser.js';

test('todo banco tem ao menos um caminho com passos', () => {
  for (const b of BANK_GUIDES) {
    assert.ok((b.app?.length || 0) + (b.web?.length || 0) > 0, b.id);
    assert.ok(b.initials.length <= 2, b.id);
  }
});

test('passo oficial sempre diz de onde veio', () => {
  for (const b of BANK_GUIDES.filter((g) => g.official)) assert.ok(b.source, b.id);
});

test('ids batem com os bancos que o leitor reconhece', () => {
  for (const id of Object.keys(BANK_NAMES)) assert.ok(getBankGuide(id), id);
  assert.equal(new Set(BANK_GUIDES.map((b) => b.id)).size, BANK_GUIDES.length);
});
