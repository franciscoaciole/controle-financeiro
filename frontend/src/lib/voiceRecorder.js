// Voz por gravação curta: grava alguns segundos, solta o microfone na hora
// e manda o áudio para o servidor, que pede o texto ao Gemini.
//
// Por que existe: no iPhone, o reconhecimento de voz do Safari deixa o microfone
// aceso até recarregar a página e nem funciona no app instalado na tela de início.
// Aqui o microfone é nosso: track.stop() desliga o indicador no mesmo instante.
//
// Sem React, para dar para testar com peças falsas.

export const RECORDER_TIMEOUTS = {
  noSound: 7000, // nenhuma fala em 7 s: desiste e explica
  silenceAfterSpeech: 1400, // falou e parou: encerra sozinho
  max: 15000, // teto de uma fala
  noMeter: 7000, // sem medidor de volume confiável: grava isso e manda
  meterCheck: 1200, // tempo para descobrir se o medidor funciona
  tick: 100, // de quanto em quanto tempo mede o volume
};

// Volume (0 a 1) acima do qual conta como fala
const SPEECH_LEVEL = 0.035;

// Formatos em ordem de preferência: o iPhone grava MP4 (AAC), o Chrome grava WebM
const MIME_CANDIDATES = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];

export function pickMimeType(MediaRecorderImpl) {
  if (!MediaRecorderImpl?.isTypeSupported) return '';
  return MIME_CANDIDATES.find((t) => MediaRecorderImpl.isTypeSupported(t)) || '';
}

// O aparelho consegue gravar áudio?
export function canRecordVoice(env = globalThis) {
  return Boolean(env.navigator?.mediaDevices?.getUserMedia && env.MediaRecorder);
}

// deps: { getUserMedia, MediaRecorder, AudioContext?, audioContext? (já criado no toque), upload(blob, signal) -> texto, setTimeout, clearTimeout }
// handlers: { onPhase('listening'|'transcribing'), onLevel?(0..1), onEnd({text}|{code,message?}|{silent}) }
export function createRecorderSession(deps, handlers, timeouts = RECORDER_TIMEOUTS) {
  const { onPhase, onLevel, onEnd } = handlers;
  const later = deps.setTimeout || setTimeout;
  const cancelLater = deps.clearTimeout || clearTimeout;

  let stream = null;
  let recorder = null;
  let audioCtx = null;
  let meterTimer = null;
  const timers = [];
  const chunks = [];
  let heardSpeech = false;
  let lastSpeechAt = 0;
  let startedAt = 0;
  let done = false;
  let stopping = false;
  const uploadAbort = typeof AbortController === 'undefined' ? null : new AbortController();

  // Desliga o microfone AGORA: é isso que apaga o indicador do celular
  function release() {
    cancelLater(meterTimer);
    meterTimer = null;
    timers.forEach(cancelLater);
    timers.length = 0;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    if (audioCtx && audioCtx.state !== 'closed') audioCtx.close().catch(() => {});
    audioCtx = null;
    removePageListeners();
  }

  function finish(result) {
    if (done) return;
    done = true;
    release();
    onEnd(result);
  }

  // Para de gravar; o áudio vai para o servidor no onstop
  function stop() {
    if (done || stopping) return;
    stopping = true;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop(); // dispara onstop com o último pedaço
      } catch {
        finish({ code: 'unknown' });
        return;
      }
    }
    release(); // solta o microfone sem esperar o envio
    if (!recorder) finish({ silent: true });
  }

  function cancel() {
    if (done) return;
    uploadAbort?.abort();
    if (recorder && recorder.state !== 'inactive') {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        /* já parado */
      }
    }
    finish({ silent: true });
  }

  // Saiu do app ou bloqueou a tela: larga tudo
  const onHide = () => {
    if (document.visibilityState === 'hidden') cancel();
  };
  function addPageListeners() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', cancel);
  }
  function removePageListeners() {
    if (typeof document === 'undefined') return;
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', cancel);
  }

  async function send() {
    if (done) return;
    if (!heardSpeech) return finish({ code: 'no-speech' });
    const type = recorder?.mimeType || chunks[0]?.type || 'audio/mp4';
    const blob = new Blob(chunks, { type });
    if (!blob.size) return finish({ code: 'no-speech' });
    onPhase?.('transcribing');
    try {
      const text = String((await deps.upload(blob, uploadAbort?.signal)) || '').trim();
      if (done) return;
      finish(text ? { text } : { code: 'no-speech' });
    } catch (error) {
      if (done) return;
      finish({ code: error?.code || 'transcribe', message: error?.message });
    }
  }

  // Sem medidor confiável não dá para saber se falou: grava um pouco e manda.
  // O servidor devolve vazio se não tiver fala, e aí o app avisa.
  function meterUnavailable() {
    heardSpeech = true;
    timers.push(later(stop, timeouts.noMeter));
  }

  // Mede o volume para saber quando a pessoa começou e parou de falar.
  // No iPhone o AudioContext pode nascer "suspenso" (fora do toque) e devolver
  // só zeros: aí o medidor é ignorado, em vez de achar que ninguém falou.
  function startMeter() {
    const Ctx = deps.AudioContext;
    if (!Ctx && !deps.audioContext) return meterUnavailable();
    try {
      audioCtx = deps.audioContext || new Ctx();
      audioCtx.resume?.().catch(() => {});
      const source = audioCtx.createMediaStreamSource(stream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      let meterWorks = false;
      const measure = () => {
        if (done || stopping) return;
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (const v of data) {
          sum += v * v;
          if (v !== 0) meterWorks = true; // microfone de verdade sempre tem algum ruído
        }
        const now = Date.now();
        if (!meterWorks) {
          if (now - startedAt > timeouts.meterCheck) return meterUnavailable();
          meterTimer = later(measure, timeouts.tick);
          return;
        }
        const level = Math.sqrt(sum / data.length);
        onLevel?.(Math.min(1, level * 8));
        if (level > SPEECH_LEVEL) {
          heardSpeech = true;
          lastSpeechAt = now;
        } else if (heardSpeech && now - lastSpeechAt > timeouts.silenceAfterSpeech) {
          stop();
          return;
        }
        if (!heardSpeech && now - startedAt > timeouts.noSound) {
          stop();
          return;
        }
        meterTimer = later(measure, timeouts.tick);
      };
      meterTimer = later(measure, timeouts.tick);
    } catch {
      meterUnavailable();
    }
    return undefined;
  }

  async function start() {
    let mediaStream;
    try {
      mediaStream = await deps.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      const name = error?.name;
      return finish({
        code: name === 'NotAllowedError' || name === 'SecurityError' ? 'not-allowed' : name === 'NotFoundError' ? 'audio-capture' : 'unknown',
      });
    }
    if (done || stopping) {
      // pararam ou cancelaram enquanto o aparelho pedia permissão
      mediaStream.getTracks().forEach((t) => t.stop());
      if (!done) finish({ silent: true });
      return undefined;
    }
    stream = mediaStream;

    const mimeType = pickMimeType(deps.MediaRecorder);
    try {
      recorder = mimeType ? new deps.MediaRecorder(stream, { mimeType }) : new deps.MediaRecorder(stream);
    } catch {
      return finish({ code: 'unknown' });
    }
    recorder.ondataavailable = (e) => {
      if (e.data?.size) chunks.push(e.data);
    };
    recorder.onstop = () => {
      send();
    };

    startedAt = Date.now();
    lastSpeechAt = startedAt;
    recorder.start(250);
    addPageListeners();
    onPhase?.('listening');
    startMeter();
    timers.push(later(stop, timeouts.max));
    return undefined;
  }

  start();
  return { stop, cancel };
}
