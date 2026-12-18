import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installPlatform, worthOffering } from '../src/lib/installPlatform.js';

const UA = {
  iphoneSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1',
  iphoneChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0 Mobile/15E148 Safari/604.1',
  iphoneInstagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 360.0',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
  android: 'Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0 Mobile Safari/537.36',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
};

test('já instalado não oferece nada', () => {
  assert.equal(installPlatform({ ua: UA.iphoneSafari, standalone: true }), 'installed');
  assert.equal(worthOffering('installed'), false);
});

test('iPhone: Safari, outro navegador e navegador de dentro de app', () => {
  assert.equal(installPlatform({ ua: UA.iphoneSafari }), 'ios-safari');
  assert.equal(installPlatform({ ua: UA.iphoneChrome }), 'ios-other');
  assert.equal(installPlatform({ ua: UA.iphoneInstagram }), 'in-app');
});

test('iPad se diz Mac, mas tem toque', () => {
  assert.equal(installPlatform({ ua: UA.ipad, touchPoints: 5 }), 'ios-safari');
  assert.equal(installPlatform({ ua: UA.mac, touchPoints: 0 }), 'desktop');
});

test('Chrome com janela de instalar pronta usa ela', () => {
  assert.equal(installPlatform({ ua: UA.android, canPrompt: true }), 'prompt');
  assert.equal(installPlatform({ ua: UA.android }), 'android');
});

test('computador sem janela pronta não recebe aviso', () => {
  assert.equal(worthOffering('desktop'), false);
  assert.equal(worthOffering('in-app'), false);
  assert.equal(worthOffering('ios-safari'), true);
});
