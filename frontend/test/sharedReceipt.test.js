import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSharedText,
  MAX_SHARED_TEXT,
  iosShortcutUrl,
  isAppleMobile,
  receiptDevice,
  receiptFromTransfer,
  transferHasReceipt,
  sharedTextFromUrl,
  canAutoSaveShared,
} from '../src/lib/sharedReceipt.js';
import { receiptFileKind, checkReceiptFile, textFromPdfItems, pdfRenderScale, MAX_PDF_RENDER_SIDE } from '../src/lib/receiptFile.js';
import { safeRedirect } from '../src/lib/redirect.js';

const IPHONE = { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', maxTouchPoints: 5 };
const IPAD = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5, platform: 'MacIntel' };
const MAC = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0, platform: 'MacIntel' };
const WINDOWS = { userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0, platform: 'Win32' };
const ANDROID = { userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8)', maxTouchPoints: 5 };

test('texto do atalho: tira caracteres de controle, corta no limite e trata vazio', () => {
  assert.equal(cleanSharedText('  Pix\u0000 enviado\nR$ 52,90  '), 'Pix  enviado\nR$ 52,90');
  assert.equal(cleanSharedText('a'.repeat(MAX_SHARED_TEXT + 500)).length, MAX_SHARED_TEXT);
  assert.equal(cleanSharedText(null), '');
  assert.equal(cleanSharedText(undefined), '');
  assert.equal(cleanSharedText(42), '');
});

test('link do atalho: só aceita o endereço do iCloud', () => {
  assert.equal(iosShortcutUrl('https://www.icloud.com/shortcuts/abc123DEF'), 'https://www.icloud.com/shortcuts/abc123DEF');
  assert.equal(iosShortcutUrl(''), '');
  assert.equal(iosShortcutUrl('http://www.icloud.com/shortcuts/abc'), '');
  assert.equal(iosShortcutUrl('https://www.icloud.com.evil.com/shortcuts/abc'), '');
  assert.equal(iosShortcutUrl('https://www.icloud.com/shortcuts/abc?x=https://outro.site'), '');
});

test('reconhece iPhone e iPad (que se apresenta como Mac com toque)', () => {
  assert.equal(isAppleMobile(IPHONE), true);
  assert.equal(isAppleMobile(IPAD), true);
  assert.equal(isAppleMobile(MAC), false);
  assert.equal(isAppleMobile(ANDROID), false);
});

test('dica certa pra cada aparelho', () => {
  assert.equal(receiptDevice(ANDROID, false), 'android');
  assert.equal(receiptDevice(IPHONE, false), 'ios');
  assert.equal(receiptDevice(IPAD, false), 'ios');
  assert.equal(receiptDevice(MAC, true), 'mac');
  assert.equal(receiptDevice(WINDOWS, true), 'desktop');
  assert.equal(receiptDevice(WINDOWS, false), 'other');
});

test('colar ou arrastar: pega print ou PDF, nunca outro arquivo', () => {
  const png = { type: 'image/png', name: 'print.png' };
  const pdf = { type: 'application/pdf', name: 'comprovante.pdf' };
  const ofx = { type: 'application/x-ofx', name: 'extrato.ofx' };
  assert.equal(receiptFromTransfer({ files: [ofx, png] }), png);
  assert.equal(receiptFromTransfer({ files: [ofx, pdf] }), pdf);
  assert.equal(receiptFromTransfer({ files: [ofx] }), null);
  assert.equal(receiptFromTransfer(null), null);
  assert.equal(transferHasReceipt({ items: [{ kind: 'file', type: 'image/jpeg' }] }), true);
  assert.equal(transferHasReceipt({ items: [{ kind: 'file', type: 'application/pdf' }] }), true);
  assert.equal(transferHasReceipt({ items: [{ kind: 'file', type: 'text/csv' }] }), false);
  assert.equal(transferHasReceipt({ items: [{ kind: 'string', type: 'text/plain' }] }), false);
});

// Texto inventado, no formato de um comprovante Pix com várias linhas
const COMPROVANTE = 'banco exemplo\nComprovante de Pagamento\nTotal:\nR$ 12,30\nCPF: ***.111.222-**\nPara\nPadaria Exemplo';

test('atalho do iPhone: acha o texto no endereço, do jeito que o iPhone codifica', () => {
  const coded = encodeURIComponent(COMPROVANTE); // %20, %0A, asteriscos
  assert.equal(sharedTextFromUrl(`?texto=${coded}`), COMPROVANTE);
  assert.equal(sharedTextFromUrl(`?text=${coded}`), COMPROVANTE);
  assert.equal(sharedTextFromUrl('', `#texto=${coded}`), COMPROVANTE);
  // sem "texto=": o texto inteiro vira o próprio parâmetro
  assert.equal(sharedTextFromUrl(`?${coded}`), COMPROVANTE);
  // codificado duas vezes (Codificar URL repetido)
  assert.equal(sharedTextFromUrl(`?texto=${encodeURIComponent(coded)}`), COMPROVANTE);
  // vazio: o app oferece colar o que o atalho copiou
  assert.equal(sharedTextFromUrl('?texto='), '');
  assert.equal(sharedTextFromUrl(''), '');
  assert.equal(sharedTextFromUrl('?site=1'), '');
  // texto real com sinal de porcentagem não é decodificado à toa
  assert.equal(sharedTextFromUrl(`?texto=${encodeURIComponent('Desconto 10%20 OFF')}`), 'Desconto 10%20 OFF');
});

test('comprovante em qualquer formato: print, foto, PDF ou texto', () => {
  assert.equal(receiptFileKind({ type: 'image/jpeg', name: 'a.jpg' }), 'image');
  assert.equal(receiptFileKind({ type: '', name: 'IMG_0001.HEIC' }), 'image');
  assert.equal(receiptFileKind({ type: 'application/pdf', name: 'x' }), 'pdf');
  assert.equal(receiptFileKind({ type: '', name: 'comprovante.PDF' }), 'pdf');
  assert.equal(receiptFileKind({ type: 'text/plain', name: 'pix.txt' }), 'text');
  assert.equal(receiptFileKind({ type: 'application/zip', name: 'a.zip' }), null);
  assert.throws(() => checkReceiptFile({ type: 'application/zip', name: 'a.zip', size: 10 }), /não dá pra ler/);
  assert.throws(() => checkReceiptFile({ type: 'application/pdf', name: 'a.pdf', size: 9 * 1024 * 1024 }), /grande demais/);
  assert.equal(checkReceiptFile({ type: 'application/pdf', name: 'a.pdf', size: 1000 }), 'pdf');
});

test('PDF: junta os pedaços de texto em linhas', () => {
  const items = [
    { str: 'Comprovante', hasEOL: false },
    { str: 'de Pix', hasEOL: true },
    { str: 'Valor:', hasEOL: false },
    { str: ' R$  12,30', hasEOL: true },
    { str: '', hasEOL: true },
    { str: 'Para Padaria Exemplo', hasEOL: false },
  ];
  assert.equal(textFromPdfItems(items), 'Comprovante de Pix\nValor: R$ 12,30\nPara Padaria Exemplo');
});

test('depois do login volta só pra caminho do próprio app', () => {
  assert.equal(safeRedirect('/registrar?texto=Pix%20R%24%2010'), '/registrar?texto=Pix%20R%24%2010');
  assert.equal(safeRedirect('//site.com'), '/dashboard');
  assert.equal(safeRedirect('/\\site.com'), '/dashboard');
  assert.equal(safeRedirect('https://site.com'), '/dashboard');
  assert.equal(safeRedirect('/login'), '/dashboard');
  assert.equal(safeRedirect(undefined), '/dashboard');
});

test('PDF escaneado: página comum desenha em 2x; página enorme fica dentro do limite do Safari', () => {
  assert.equal(pdfRenderScale({ width: 595, height: 842 }), 2); // A4
  const huge = { width: 14400, height: 14400 };
  const scale = pdfRenderScale(huge);
  assert.ok(huge.width * scale <= MAX_PDF_RENDER_SIDE);
  assert.ok(huge.width * scale * huge.height * scale < 16_000_000);
  assert.equal(pdfRenderScale({ width: 0, height: 0 }), 1);
  assert.equal(pdfRenderScale(undefined), 1);
});

import { shortcutKeyFromUrl, shortcutUrlPrefix, isStandalone } from '../src/lib/shortcutKey.js';

test('chave do atalho: lida do # ou do ?, formato errado vale como sem chave', () => {
  const key = 'AbCdEfGh_jKlMnOp-qRsTuVw';
  assert.equal(shortcutKeyFromUrl('', `#chave=${key}&texto=Pix%20R%24%2010`), key);
  assert.equal(shortcutKeyFromUrl(`?chave=${key}&texto=x`, ''), key);
  assert.equal(shortcutKeyFromUrl('?texto=x', ''), '');
  assert.equal(shortcutKeyFromUrl('', '#chave=curta'), '');
  assert.equal(shortcutKeyFromUrl('', '#chave=<script>alert(1)</script>xxxxxxxx'), '');
  // o texto continua sendo lido com a chave no mesmo fragmento
  assert.equal(sharedTextFromUrl('', `#chave=${key}&texto=Pix%20R%24%2010`), 'Pix R$ 10');
});

test('endereço do atalho põe a chave e o texto no fragmento', () => {
  assert.equal(shortcutUrlPrefix('K'.repeat(24)), `https://meufinanmais.web.app/registrar#chave=${'K'.repeat(24)}&texto=`);
});

test('salvar direto do compartilhar do Android só no app instalado', () => {
  assert.equal(isStandalone({ matchMedia: () => ({ matches: true }), navigator: {} }), true);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: false }), navigator: {} }), false);
  assert.equal(isStandalone({ matchMedia: () => ({ matches: false }), navigator: { standalone: true } }), true);
  assert.equal(isStandalone(null), false);
});

describe('canAutoSaveShared (salvar sozinho o comprovante compartilhado)', () => {
  const now = 1_000_000_000;
  const base = { standalone: true, fromShare: true, savedAt: now - 5000, now };

  test('app instalado, aberto pelo compartilhar e recém-chegado: salva', () => {
    assert.equal(canAutoSaveShared(base), true);
  });
  test('numa aba comum: cartão de conferir', () => {
    assert.equal(canAutoSaveShared({ ...base, standalone: false }), false);
  });
  test('app aberto por outro caminho: cartão de conferir', () => {
    assert.equal(canAutoSaveShared({ ...base, fromShare: false }), false);
  });
  test('item esperando há mais de 2 minutos: cartão de conferir', () => {
    assert.equal(canAutoSaveShared({ ...base, savedAt: now - 3 * 60 * 1000 }), false);
  });
  test('sem hora ou hora no futuro: cartão de conferir', () => {
    assert.equal(canAutoSaveShared({ ...base, savedAt: 0 }), false);
    assert.equal(canAutoSaveShared({ ...base, savedAt: undefined }), false);
    assert.equal(canAutoSaveShared({ ...base, savedAt: now + 60_000 }), false);
  });
});
