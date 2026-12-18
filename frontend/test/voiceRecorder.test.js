import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRecorderSession, pickMimeType } from '../src/lib/voiceRecorder.js';

const fast = { noSound: 60, silenceAfterSpeech: 40, max: 400, tick: 5, noMeter: 80, meterCheck: 30 };
const QUIET = 0.001; // silêncio de verdade: o microfone sempre tem um pouco de ruído
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Peças falsas: microfone, gravador e medidor de volume controlado pelo teste
function rig({ denied = false, levels = () => QUIET, upload = async () => 'gastei 25 no almoço' } = {}) {
  const state = { tracksStopped: 0, ctxClosed: 0, uploads: [], level: levels };
  const track = { stop: () => (state.tracksStopped += 1) };
  const stream = { getTracks: () => [track] };
  class FakeRecorder {
    static isTypeSupported(t) {
      return t === 'audio/mp4';
    }
    constructor(s, opts) {
      this.mimeType = opts?.mimeType || '';
      this.state = 'inactive';
      state.recorder = this;
    }
    start() {
      this.state = 'recording';
    }
    stop() {
      this.state = 'inactive';
      this.ondataavailable?.({ data: new Blob(['audio'], { type: 'audio/mp4' }) });
      setTimeout(() => this.onstop?.(), 1);
    }
  }
  class FakeCtx {
    constructor() {
      this.state = 'running';
    }
    createMediaStreamSource() {
      return { connect() {} };
    }
    createAnalyser() {
      return {
        fftSize: 4,
        getFloatTimeDomainData(arr) {
          arr.fill(state.level());
        },
      };
    }
    close() {
      this.state = 'closed';
      state.ctxClosed += 1;
      return Promise.resolve();
    }
  }
  const deps = {
    getUserMedia: async () => {
      if (denied) throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
      return stream;
    },
    MediaRecorder: FakeRecorder,
    AudioContext: FakeCtx,
    upload: async (blob, signal) => {
      state.uploads.push({ blob, signal });
      return upload(blob, signal);
    },
  };
  return { deps, state };
}

function run(deps, timeouts = fast) {
  const ends = [];
  const phases = [];
  const session = createRecorderSession(deps, { onEnd: (r) => ends.push(r), onPhase: (p) => phases.push(p) }, timeouts);
  return { session, ends, phases };
}

test('iPhone grava em MP4', () => {
  const { deps } = rig();
  assert.equal(pickMimeType(deps.MediaRecorder), 'audio/mp4');
});

test('falou e parou: microfone solta na hora, o texto chega depois', async () => {
  let talking = true;
  let releaseUpload;
  const { deps, state } = rig({
    levels: () => (talking ? 0.2 : QUIET),
    upload: () => new Promise((r) => (releaseUpload = r)),
  });
  const { ends, phases } = run(deps);
  await wait(30);
  talking = false;
  await wait(80); // silêncio depois da fala: encerra sozinho
  assert.equal(state.tracksStopped, 1, 'microfone desligado antes do texto chegar');
  assert.equal(state.ctxClosed, 1);
  assert.deepEqual(phases, ['listening', 'transcribing']);
  assert.equal(state.uploads[0].blob.type, 'audio/mp4');
  releaseUpload('gastei 25 no almoço');
  await wait(5);
  assert.deepEqual(ends, [{ text: 'gastei 25 no almoço' }]);
});

test('ninguém falou: não manda nada e avisa', async () => {
  const { deps, state } = rig();
  const { ends } = run(deps);
  await wait(120);
  assert.deepEqual(ends, [{ code: 'no-speech' }]);
  assert.equal(state.uploads.length, 0);
  assert.equal(state.tracksStopped, 1);
});

test('microfone negado vira aviso', async () => {
  const { deps } = rig({ denied: true });
  const { ends } = run(deps);
  await wait(5);
  assert.deepEqual(ends, [{ code: 'not-allowed' }]);
});

test('cota grátis acabou: mensagem do servidor chega na tela', async () => {
  const { deps } = rig({
    levels: () => 0.2,
    upload: async () => {
      throw Object.assign(new Error('A voz grátis acabou por agora.'), { code: 'quota' });
    },
  });
  const { session, ends } = run(deps);
  await wait(20);
  session.stop();
  await wait(10);
  assert.deepEqual(ends, [{ code: 'quota', message: 'A voz grátis acabou por agora.' }]);
});

test('cancelar no meio solta o microfone e não manda o áudio', async () => {
  const { deps, state } = rig({ levels: () => 0.2 });
  const { session, ends } = run(deps);
  await wait(20);
  session.cancel();
  await wait(10);
  assert.deepEqual(ends, [{ silent: true }]);
  assert.equal(state.tracksStopped, 1);
  assert.equal(state.uploads.length, 0);
});

test('falou sem parar: o teto encerra e manda', async () => {
  const { deps, state } = rig({ levels: () => 0.2 });
  const { ends } = run(deps, { ...fast, max: 50 });
  await wait(90);
  assert.equal(state.tracksStopped, 1);
  assert.deepEqual(ends, [{ text: 'gastei 25 no almoço' }]);
});

test('iPhone com medidor mudo (só zeros): grava um pouco e manda mesmo assim', async () => {
  const { deps, state } = rig({ levels: () => 0 });
  const { ends } = run(deps);
  await wait(60);
  assert.equal(state.uploads.length, 0, 'ainda gravando');
  await wait(80);
  assert.equal(state.tracksStopped, 1);
  assert.equal(state.uploads.length, 1);
  assert.deepEqual(ends, [{ text: 'gastei 25 no almoço' }]);
});

test('usa o AudioContext criado no toque', async () => {
  const { deps, state } = rig({ levels: () => 0.2 });
  let created = 0;
  const Ctx = deps.AudioContext;
  const shared = new Ctx();
  deps.AudioContext = class {
    constructor() {
      created += 1;
    }
  };
  deps.audioContext = shared;
  const { session } = run(deps);
  await wait(20);
  session.stop();
  await wait(10);
  assert.equal(created, 0);
  assert.equal(state.ctxClosed, 1);
});
