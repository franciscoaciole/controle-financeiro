import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSpeechSession, speechErrorMessage } from '../src/hooks/useSpeech.js';

const fast = { noSound: 30, afterWords: 20, max: 200, endGrace: 20 };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Reconhecimento falso: só guarda os eventos para o teste disparar
function fake({ throwOnStart = false, silentStop = false } = {}) {
  const calls = { stop: 0, abort: 0 };
  class FakeRecognition {
    constructor() {
      FakeRecognition.last = this;
    }
    start() {
      if (throwOnStart) throw new Error('bloqueado');
    }
    stop() {
      calls.stop += 1;
      if (!silentStop) this.onend?.();
    }
    abort() {
      calls.abort += 1;
    }
  }
  return { Recognition: FakeRecognition, calls };
}

const result = (text, isFinal) => ({ results: [Object.assign([{ transcript: text }], { isFinal })] });

function run(Recognition, timeouts = fast) {
  const ends = [];
  const session = createSpeechSession(Recognition, { onEnd: (r) => ends.push(r), timeouts });
  return { session, ends };
}

test('frase final chega pelo onend e não manda comando a mais', () => {
  const { Recognition, calls } = fake();
  const { ends } = run(Recognition);
  Recognition.last.onresult(result('gastei 25 no almoço', true));
  Recognition.last.onend();
  assert.deepEqual(ends, [{ text: 'gastei 25 no almoço' }]);
  assert.equal(calls.abort, 0); // o navegador já soltou sozinho
});

test('sair do app no meio da fala para de ouvir', () => {
  const listeners = {};
  const target = { addEventListener: (n, f) => (listeners[n] = f), removeEventListener: (n) => delete listeners[n] };
  globalThis.window = target;
  globalThis.document = { ...target, visibilityState: 'visible' };
  try {
    const { Recognition, calls } = fake();
    const { ends } = run(Recognition);
    assert.ok(listeners.pagehide && listeners.visibilitychange);
    globalThis.document.visibilityState = 'hidden';
    listeners.visibilitychange();
    assert.deepEqual(ends, [{ silent: true }]);
    assert.equal(calls.abort, 1);
    assert.equal(Object.keys(listeners).length, 0);
  } finally {
    delete globalThis.window;
    delete globalThis.document;
  }
});

test('Safari sem isFinal: usa o que ouviu', () => {
  const { Recognition } = fake();
  const { ends } = run(Recognition);
  Recognition.last.onresult(result('gastei 25', false));
  Recognition.last.onend();
  assert.deepEqual(ends, [{ text: 'gastei 25' }]);
});

test('nada chega e o navegador não responde: não fica preso, avisa e solta o microfone', async () => {
  const { Recognition, calls } = fake({ silentStop: true });
  const { ends } = run(Recognition);
  await wait(80);
  assert.equal(calls.stop, 1);
  assert.deepEqual(ends, [{ code: 'no-sound' }]);
  assert.equal(calls.abort, 1);
});

test('iPhone que só entrega a frase no fim: o prazo pede stop e a frase chega', async () => {
  const { Recognition } = fake({ silentStop: true });
  const { ends } = run(Recognition);
  await wait(40); // passou o prazo sem palavra: pediu stop, sem abortar
  assert.deepEqual(ends, []);
  Recognition.last.onresult(result('gastei 25 no almoço', true));
  Recognition.last.onend();
  assert.deepEqual(ends, [{ text: 'gastei 25 no almoço' }]);
});

test('teve som mas nenhuma palavra: pede para falar de novo', async () => {
  const { Recognition } = fake({ silentStop: true });
  const { ends } = run(Recognition);
  Recognition.last.onaudiostart();
  await wait(80);
  assert.deepEqual(ends, [{ code: 'no-speech' }]);
});

test('ouviu e parou de falar: fecha sozinho mesmo sem onend', async () => {
  const { Recognition, calls } = fake({ silentStop: true });
  const { ends } = run(Recognition);
  Recognition.last.onresult(result('gastei 25', false));
  await wait(80);
  assert.equal(calls.stop, 1);
  assert.deepEqual(ends, [{ text: 'gastei 25' }]);
});

test('parar no botão fecha mesmo se o navegador não responder', async () => {
  const { Recognition } = fake({ silentStop: true });
  const { session, ends } = run(Recognition, { ...fast, noSound: 1000 });
  Recognition.last.onresult(result('mercado 40', false));
  session.stop();
  await wait(40);
  assert.deepEqual(ends, [{ text: 'mercado 40' }]);
});

test('microfone negado vira aviso, uma vez só', () => {
  const { Recognition } = fake();
  const { ends } = run(Recognition);
  Recognition.last.onerror({ error: 'not-allowed' });
  Recognition.last.onend?.();
  assert.deepEqual(ends, [{ code: 'not-allowed' }]);
});

test('cancelar não mostra aviso', () => {
  const { Recognition, calls } = fake();
  const { session, ends } = run(Recognition);
  session.cancel();
  assert.deepEqual(ends, [{ silent: true }]);
  assert.equal(calls.abort, 1);
});

test('iPhone: sessão de áudio volta a só tocar quando termina, para soltar o microfone', () => {
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { audioSession: { type: 'playback' } }, configurable: true });
  try {
    const { Recognition } = fake();
    run(Recognition);
    assert.equal(globalThis.navigator.audioSession.type, 'auto');
    Recognition.last.onresult(result('gastei 25', true));
    Recognition.last.onend();
    assert.equal(globalThis.navigator.audioSession.type, 'playback');
  } finally {
    if (had) Object.defineProperty(globalThis, 'navigator', had);
    else delete globalThis.navigator;
  }
});

test('navegador recusa na hora: erro sobe para quem chamou', () => {
  const { Recognition } = fake({ throwOnStart: true });
  assert.throws(() => run(Recognition));
});

test('avisos do iPhone dizem onde liberar', () => {
  assert.match(speechErrorMessage('not-allowed', true), /aA > Ajustes do Site > Microfone/);
  assert.match(speechErrorMessage('service-not-allowed', true), /Ajustes > Geral > Teclado/);
  assert.match(speechErrorMessage('no-sound', true), /teclado|Ditado/);
  assert.match(speechErrorMessage('not-allowed', false), /permissões do navegador/);
});
