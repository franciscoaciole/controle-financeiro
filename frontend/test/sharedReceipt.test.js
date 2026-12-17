import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cleanSharedText,
  MAX_SHARED_TEXT,
  iosShortcutUrl,
  isAppleMobile,
  receiptDevice,
  imageFromTransfer,
  transferHasImage,
} from '../src/lib/sharedReceipt.js';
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

test('colar ou arrastar: pega só imagem', () => {
  const png = { type: 'image/png', name: 'print.png' };
  const ofx = { type: 'application/x-ofx', name: 'extrato.ofx' };
  assert.equal(imageFromTransfer({ files: [ofx, png] }), png);
  assert.equal(imageFromTransfer({ files: [ofx] }), null);
  assert.equal(imageFromTransfer(null), null);
  assert.equal(transferHasImage({ items: [{ kind: 'file', type: 'image/jpeg' }] }), true);
  assert.equal(transferHasImage({ items: [{ kind: 'file', type: 'text/csv' }] }), false);
  assert.equal(transferHasImage({ items: [{ kind: 'string', type: 'text/plain' }] }), false);
});

test('depois do login volta só pra caminho do próprio app', () => {
  assert.equal(safeRedirect('/registrar?texto=Pix%20R%24%2010'), '/registrar?texto=Pix%20R%24%2010');
  assert.equal(safeRedirect('//site.com'), '/dashboard');
  assert.equal(safeRedirect('/\\site.com'), '/dashboard');
  assert.equal(safeRedirect('https://site.com'), '/dashboard');
  assert.equal(safeRedirect('/login'), '/dashboard');
  assert.equal(safeRedirect(undefined), '/dashboard');
});
