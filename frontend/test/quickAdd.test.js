import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  pressKey,
  amountSizeClass,
  amountFromText,
  textFromAmount,
  frequentAmounts,
  rankCategories,
  normalizeSpeech,
  entryFromSpeech,
  autoCategoryId,
  findSameEntry,
} from '../src/lib/quickAdd.js';

const type = (keys, start = '') => keys.reduce((text, k) => pressKey(text, k), start);

test('teclado monta o valor com vírgula e no máximo 2 decimais', () => {
  assert.equal(type(['2', '5', ',', '9', '0', '5']), '25,90');
  assert.equal(type([',', '5']), '0,5');
  assert.equal(type(['0', '7']), '7');
  assert.equal(type(['1', ',', ',', '2']), '1,2');
  assert.equal(type(['1', '2', 'back']), '1');
  assert.equal(type(['1', '2', '3', '4', '5', '6', '7', '8']), '1234567');
});

test('converte texto e número nos dois sentidos', () => {
  assert.equal(amountFromText('25,9'), 25.9);
  assert.equal(amountFromText(''), 0);
  assert.equal(textFromAmount(25.9), '25,90');
  assert.equal(textFromAmount(100), '100');
  assert.equal(textFromAmount(0), '');
});

test('valores mais usados primeiro, completando com redondos', () => {
  const t = (amount) => ({ amount, category: { type: 'EXPENSE' } });
  const list = [t(12), t(12), t(12), t(35.5), t(35.5), t(99)];
  assert.deepEqual(frequentAmounts(list), [12, 10, 20, 35.5].sort((a, b) => a - b));
  assert.deepEqual(frequentAmounts([]), [10, 20, 50, 100]);
});

test('categorias do tipo pedido, as mais usadas primeiro', () => {
  const categories = [
    { id: 'a', name: 'Alimentação', type: 'EXPENSE' },
    { id: 't', name: 'Transporte', type: 'EXPENSE' },
    { id: 's', name: 'Salário', type: 'INCOME' },
  ];
  const tx = [{ categoryId: 't' }, { categoryId: 't' }, { categoryId: 'a' }];
  assert.deepEqual(rankCategories(categories, tx).map((c) => c.id), ['t', 'a']);
  assert.deepEqual(rankCategories(categories, tx, 'INCOME').map((c) => c.id), ['s']);
});

const NOW = new Date(2026, 11, 16);
const categories = [
  { id: 'c-sal', name: 'Salário', type: 'INCOME' },
  { id: 'c-ali', name: 'Alimentação', type: 'EXPENSE' },
  { id: 'c-tra', name: 'Transporte', type: 'EXPENSE' },
];

test('normaliza reais e centavos falados', () => {
  assert.equal(normalizeSpeech('Gastei 25 reais e 9 centavos no Uber'), 'gastei 25,09 reais no uber');
});

test('frase falada vira rascunho com valor, categoria e data', () => {
  const r = entryFromSpeech('gastei 25 no uber ontem', categories, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 25);
  assert.equal(r.entry.categoryId, 'c-tra');
  assert.equal(r.entry.date, '2026-12-15');
  assert.equal(r.entry.type, 'EXPENSE');
  assert.equal(r.entry.description, 'Uber');
});

test('só o valor: sem descrição e categoria para escolher depois', () => {
  const r = entryFromSpeech('gastei 30', categories, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.entry.amount, 30);
  assert.equal(r.entry.description, '');
  assert.equal(r.entry.categoryId, '');
});

test('recebi vira receita', () => {
  const r = entryFromSpeech('recebi 300 de um freela', categories, NOW);
  assert.equal(r.ok, true);
  assert.equal(r.entry.type, 'INCOME');
});

test('sem valor: guarda o resto e pede só o valor', () => {
  const r = entryFromSpeech('almoço no ifood ontem', categories, NOW);
  assert.equal(r.ok, false);
  assert.equal(r.missing, 'amount');
  assert.equal(r.partial.description, 'Almoço no ifood');
  assert.equal(r.partial.date, '2026-12-15');
  assert.equal(r.partial.type, 'EXPENSE');
  assert.match(r.message, /Falta só o valor/);
});

test('frase vazia ou só o verbo pede para tentar de novo', () => {
  assert.equal(entryFromSpeech('', categories, NOW).ok, false);
  const r = entryFromSpeech('gastei', categories, NOW);
  assert.equal(r.ok, false);
  assert.equal(r.missing, undefined);
});

test('usa a grafia que a pessoa já registrou', () => {
  const history = [{ description: 'iFood' }, { description: 'Padaria Pão Quente' }];
  assert.equal(entryFromSpeech('25 no i food', categories, NOW, history).entry.description, 'iFood');
  assert.equal(entryFromSpeech('25 no ifood', categories, NOW, history).entry.description, 'iFood');
  // longe demais de tudo: fica como foi falado
  assert.equal(entryFromSpeech('25 de gasolina', categories, NOW, history).entry.description, 'Gasolina');
});

// Frases do jeito que se fala no dia a dia. A voz do Android e do computador
// escreve assim; a do iPhone (Gemini) já chega arrumada, mas passa pelo mesmo caminho.
describe('frases faladas de verdade', () => {
  const casos = [
    ['gastei vinte e cinco no almoço', 25, 'Almoço'],
    ['25 conto no uber', 25, 'Uber'],
    ['dois e cinquenta de pão', 2.5, 'Pão'],
    ['real e meio de bala', 1.5, 'Bala'],
    ['dez e meio de café', 10.5, 'Café'],
    ['cento e vinte de luz', 120, 'Luz'],
    ['mil e duzentos de aluguel', 1200, 'Aluguel'],
    ['recebi trezentos do freela', 300, 'Freela'],
    ['paguei 40 em uma pizza', 40, 'Pizza'],
    ['cinquentinha de gasolina', 50, 'Gasolina'],
    ['89 e 90 netflix', 89.9, 'Netflix'],
    ['uber 18 pila', 18, 'Uber'],
    ['noventa centavos de chiclete', 0.9, 'Chiclete'],
    ['gastei trinta e dois reais e cinquenta centavos no mercado', 32.5, 'Mercado'],
    ['Gastei R$ 25,90 na farmácia.', 25.9, 'Farmácia'],
    ['quinze reais de uber anteontem', 15, 'Uber'],
    ['ganhei duzentos e cinquenta de presente', 250, 'Presente'],
    ['três mil e quinhentos de salário', 3500, 'Salário'],
    ['setenta e nove e noventa de internet', 79.9, 'Internet'],
  ];
  for (const [fala, valor, descricao] of casos) {
    test(fala, () => {
      const r = entryFromSpeech(fala, categories, NOW);
      assert.equal(r.ok, true, r.message);
      assert.equal(r.entry.amount, valor);
      assert.equal(r.entry.description, descricao);
    });
  }
});

describe('autoCategoryId (comprovante salvo sozinho)', () => {
  const cats = [
    { id: 'a', name: 'Alimentação', type: 'EXPENSE' },
    { id: 't', name: 'Transporte', type: 'EXPENSE' },
    { id: 's', name: 'Salário', type: 'INCOME' },
  ];
  const history = [{ categoryId: 't' }, { categoryId: 't' }, { categoryId: 'a' }];

  test('usa a categoria que o texto indicou', () => {
    assert.equal(autoCategoryId('a', cats, history, 'EXPENSE'), 'a');
  });
  test('sem pista, usa a mais usada do tipo', () => {
    assert.equal(autoCategoryId('', cats, history, 'EXPENSE'), 't');
  });
  test('ignora sugestão de outro tipo', () => {
    assert.equal(autoCategoryId('s', cats, history, 'EXPENSE'), 't');
    assert.equal(autoCategoryId('', cats, history, 'INCOME'), 's');
  });
  test('sem categorias, devolve vazio', () => {
    assert.equal(autoCategoryId('', [], [], 'EXPENSE'), '');
  });
});

describe('findSameEntry (mesmo comprovante compartilhado duas vezes)', () => {
  const saved = [{ id: 9, amount: '15.40', date: '2026-12-08T00:00:00.000Z', description: 'Pix para Lanchonete Exemplo' }];
  const entry = { amount: 15.4, date: '2026-12-08', description: 'Pix para Lanchonete Exemplo' };

  test('acha o igual (valor que vem como texto do servidor)', () => {
    assert.equal(findSameEntry(entry, saved)?.id, 9);
  });
  test('valor, dia ou descrição diferente não é repetido', () => {
    assert.equal(findSameEntry({ ...entry, amount: 15.5 }, saved), null);
    assert.equal(findSameEntry({ ...entry, date: '2026-12-09' }, saved), null);
    assert.equal(findSameEntry({ ...entry, description: 'Pix para Padaria' }, saved), null);
  });
});

// QA dez/2026: 56px fixo não cabia "9.999.999,99" num celular de 375px
describe('amountSizeClass', () => {
  test('valores curtos ficam grandes', () => {
    assert.equal(amountSizeClass('25,90'), 'text-[56px]');
    assert.equal(amountSizeClass('99.999,99'), 'text-[56px]');
  });
  test('valores longos encolhem até caber', () => {
    assert.equal(amountSizeClass('999.999,99'), 'text-[48px]');
    assert.equal(amountSizeClass('9.999.999,99'), 'text-[40px]');
    assert.equal(amountSizeClass('99.999.999,99'), 'text-[36px]');
    assert.equal(amountSizeClass('9'.repeat(20)), 'text-[30px]');
  });
  test('vazio ou estranho não quebra', () => {
    assert.equal(amountSizeClass(''), 'text-[56px]');
    assert.equal(amountSizeClass(undefined), 'text-[56px]');
  });
});
