import { useEffect, useRef, useState } from 'react';
import { isDemo } from '../lib/demo/session.js';
import { canRecordVoice, createRecorderSession } from '../lib/voiceRecorder.js';
import { requestVoiceConsent, voiceNoticeAccepted } from '../lib/voiceNotice.js';
import { getLang, t } from '../i18n/idioma.js';

// Voz pelo próprio navegador (Web Speech API): grátis e sem servidor.
// Chrome, Edge e Safari têm; Firefox não, e aí o botão do microfone some.
function getRecognition() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

// Tem algum jeito de usar a voz aqui (do navegador ou gravando)?
export function isSpeechSupported() {
  return voiceEngine() !== null;
}

// iPhone e iPad (o iPad novo se diz Mac, mas tem toque)
export function isAppleMobile() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

// Tempos de segurança: a voz nunca fica presa em "Ouvindo"
export const SPEECH_TIMEOUTS = {
  noSound: 7000, // sem nenhuma palavra: pede para o navegador fechar e entregar o que tiver
  afterWords: 2500, // ouviu algo e parou de falar: fecha sozinho
  max: 20000, // teto de uma fala
  endGrace: 3000, // pediu para parar e o navegador não respondeu
};

export function speechErrorMessage(code, apple = isAppleMobile()) {
  if (apple) {
    if (code === 'service-not-allowed') {
      return t('A voz do iPhone está desligada. Ligue o Ditado em Ajustes > Geral > Teclado. Até lá, use o teclado aqui.');
    }
    if (code === 'not-allowed') {
      return t('Microfone bloqueado. No Safari: aA > Ajustes do Site > Microfone > Permitir. No app instalado: Ajustes > Apps > Safari > Microfone. Até lá, use o teclado aqui.');
    }
    if (code === 'no-speech') {
      return t('Não entendi a gravação. Fale perto do celular, com o valor, e toque em Parar quando terminar.');
    }
    if (code === 'no-sound') {
      return t('O iPhone não mandou o som. Toque no microfone de novo. Se travar outra vez, ligue o Ditado em Ajustes > Geral > Teclado.');
    }
  }
  const messages = {
    'not-allowed': t('Libere o microfone nas permissões do navegador para usar a voz.'),
    'service-not-allowed': t('Libere o microfone nas permissões do navegador para usar a voz.'),
    'no-speech': t('Não ouvi nada. Toque no microfone e fale de novo.'),
    'no-sound': t('Não chegou som do microfone. Toque nele de novo ou use o teclado.'),
    'audio-capture': t('Não encontrei um microfone neste aparelho.'),
    network: t('A voz precisa de internet. Tente de novo ou use os botões.'),
    transcribe: t('Não deu para entender agora. Tente de novo ou use os botões.'),
    quota: t('A voz grátis acabou por agora. Use os botões e tente mais tarde.'),
    limit: t('Muitas falas seguidas. Use os botões e tente daqui a pouco.'),
  };
  return messages[code] || t('Não deu para ouvir agora. Use os botões.');
}

// Uma sessão de escuta, sem React, para dar para testar.
// onEnd recebe { text } com a frase, { code } com o motivo do erro, ou { silent: true } quando foi cancelada.
// Fecha uma vez só, venha de onend, de erro ou de um tempo de segurança:
// o Safari do iPhone às vezes não dispara onend nem marca a frase como final.

// Safari 16.4+ (navigator.audioSession): trocar o tipo da sessão de áudio para
// "playback" tira a gravação da sessão. É a única alavanca que o site tem sobre
// o microfone que o Safari às vezes segura depois do reconhecimento de voz.
function setAudioSessionType(type) {
  try {
    const session = typeof navigator === 'undefined' ? null : navigator.audioSession;
    if (session && session.type !== type) session.type = type;
  } catch {
    /* navegador sem esse controle */
  }
}

export function createSpeechSession(Recognition, { onInterim, onEnd, timeouts = SPEECH_TIMEOUTS }) {
  const recognition = new Recognition();
  // Reconhece no idioma do app: a frase passa depois para o formato português (speechLanguages)
  recognition.lang = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' }[getLang()] || 'pt-BR';
  recognition.interimResults = true;
  recognition.continuous = false;
  recognition.maxAlternatives = 1;

  let finalText = '';
  let lastText = '';
  let heardSound = false;
  let done = false;
  let browserEnded = false; // o próprio navegador já encerrou (onend)
  const timers = {};
  const clear = (name) => {
    clearTimeout(timers[name]);
    delete timers[name];
  };

  function finish({ code, silent = false } = {}) {
    if (done) return;
    done = true;
    Object.keys(timers).forEach(clear);
    removePageListeners();
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    recognition.onaudiostart = null;
    recognition.onsoundstart = null;
    recognition.onspeechstart = null;
    // Se o navegador ainda não encerrou, encerra à força para soltar o microfone.
    // Se já encerrou, não mexe: no Safari, chamar abort depois do fim é um comando
    // a mais na sessão de áudio que acabou de fechar.
    if (!browserEnded) {
      try {
        recognition.abort();
      } catch {
        /* já parado */
      }
    }
    setAudioSessionType('playback'); // solta o microfone no iPhone
    if (silent) return onEnd({ silent: true });
    if (code) return onEnd({ code });
    const text = (finalText || lastText).trim();
    if (!text) return onEnd({ code: heardSound ? 'no-speech' : 'no-sound' });
    return onEnd({ text });
  }

  // Pede para parar e, se o navegador não responder, fecha mesmo assim
  function stop() {
    if (done) return;
    try {
      recognition.stop();
    } catch {
      /* já parado */
    }
    if (!timers.grace) timers.grace = setTimeout(() => finish(), timeouts.endGrace);
  }

  const markSound = () => {
    heardSound = true;
  };
  recognition.onaudiostart = markSound;
  recognition.onsoundstart = markSound;
  recognition.onspeechstart = markSound;
  recognition.onresult = (event) => {
    markSound();
    let text = '';
    for (const result of event.results) {
      text += result[0].transcript;
      if (result.isFinal) finalText = text;
    }
    lastText = text;
    onInterim?.(text);
    clear('noSound');
    // Parou de falar: não espera o navegador decidir
    clear('afterWords');
    timers.afterWords = setTimeout(stop, timeouts.afterWords);
  };
  recognition.onerror = (event) => {
    if (event.error === 'aborted') return finish({ silent: true }); // cancelado de propósito
    if (event.error === 'no-speech') return finish(lastText ? {} : { code: 'no-speech' });
    return finish({ code: event.error || 'unknown' });
  };
  recognition.onend = () => {
    browserEnded = true;
    finish();
  };

  // Saiu do app, trocou de aba ou bloqueou a tela: para de ouvir na hora
  const onHide = () => {
    if (document.visibilityState === 'hidden') finish({ silent: true });
  };
  const onPageHide = () => finish({ silent: true });
  function removePageListeners() {
    if (typeof window === 'undefined') return;
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', onPageHide);
  }

  setAudioSessionType('auto'); // libera gravar de novo
  recognition.start(); // pode lançar: quem chama trata
  if (typeof window !== 'undefined') {
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
  }
  // Sem nenhuma palavra em alguns segundos: pede para parar (stop, não abort).
  // O Safari do iPhone muitas vezes só entrega a frase no fim, então abortar aqui jogaria a fala fora.
  // Se nem assim vier nada, o prazo de stop() fecha e explica (microfone negado às vezes não avisa).
  timers.noSound = setTimeout(() => {
    if (!lastText) stop();
  }, timeouts.noSound);
  timers.max = setTimeout(stop, timeouts.max);

  return { stop, cancel: () => finish({ silent: true }) };
}

// Qual voz usar neste aparelho:
// - 'recorder': grava alguns segundos e o servidor transcreve (iPhone, e navegadores sem voz)
// - 'browser': reconhecimento de voz do próprio navegador (Chrome, Android)
// No iPhone a voz do Safari segura o microfone aceso e não funciona no app instalado.
// A demo não tem servidor, então fica com a voz do navegador.
export function voiceEngine() {
  const browser = Boolean(getRecognition());
  const recorder = canRecordVoice();
  if (isDemo()) return browser ? 'browser' : null;
  if (isAppleMobile() && recorder) return 'recorder';
  if (browser) return 'browser';
  return recorder ? 'recorder' : null;
}

// onResult(texto) é chamado uma vez, com a frase final.
// Se devolver um texto, ele vira o aviso de erro (ex.: "não entendi o valor").
export function useSpeech(onResult) {
  const [listening, setListening] = useState(false);
  const phaseRef = useRef('');
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const sessionRef = useRef(null);
  const onResultRef = useRef(onResult);
  const startingRef = useRef(false);

  useEffect(() => {
    onResultRef.current = onResult;
  });

  // Fechou a tela no meio da fala: para de ouvir, sem aviso
  useEffect(() => () => sessionRef.current?.cancel(), []);

  function handleEnd(session) {
    return (result) => {
      if (sessionRef.current === session.current) sessionRef.current = null;
      phaseRef.current = '';
      setListening(false);
      setInterim('');
      if (result.silent) return;
      // A mensagem do servidor vem em português: nos outros idiomas vale a do código
      if (result.code) return setError((getLang() === 'pt' && result.message) || speechErrorMessage(result.code));
      const message = onResultRef.current?.(result.text);
      if (typeof message === 'string') setError(message);
      return undefined;
    };
  }

  function startRecorder() {
    const holder = { current: null };
    setListening(true);
    // Criado aqui, ainda dentro do toque: no iPhone um AudioContext criado depois
    // nasce suspenso e o medidor de volume só lê silêncio
    let audioContext = null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        audioContext = new Ctx();
        audioContext.resume?.().catch(() => {});
      }
    } catch {
      audioContext = null;
    }
    holder.current = createRecorderSession(
      {
        audioContext,
        getUserMedia: (c) => navigator.mediaDevices.getUserMedia(c),
        MediaRecorder: window.MediaRecorder,
        AudioContext: window.AudioContext || window.webkitAudioContext,
        // carregado só quando grava: mantém este arquivo leve e testável sem o cliente HTTP
        upload: (blob, signal) => import('../services/voice').then((m) => m.transcribeVoice(blob, signal)),
      },
      {
        onPhase: (phase) => {
          phaseRef.current = phase;
          setInterim(phase === 'transcribing' ? t('Entendendo o que você disse…') : '');
        },
        onEnd: handleEnd(holder),
      },
    );
    sessionRef.current = holder.current;
  }

  function startBrowser(Recognition) {
    const holder = { current: null };
    let ended = false;
    const onEnd = handleEnd(holder);
    try {
      holder.current = createSpeechSession(Recognition, {
        onInterim: setInterim,
        onEnd: (result) => {
          ended = true;
          onEnd(result);
        },
      });
    } catch {
      setError(speechErrorMessage('unknown'));
      return;
    }
    if (ended) return; // o navegador recusou na hora
    sessionRef.current = holder.current;
    setListening(true);
  }

  function start() {
    if (sessionRef.current || startingRef.current) return;
    const engine = voiceEngine();
    if (!engine) return;
    setError('');
    setInterim('');
    if (engine === 'browser') return startBrowser(getRecognition());
    // Gravação: no primeiro uso, a pessoa vê para onde vai a fala antes de gravar
    if (voiceNoticeAccepted()) return startRecorder();
    startingRef.current = true;
    requestVoiceConsent().then((ok) => {
      startingRef.current = false;
      if (ok) startRecorder();
    });
    return undefined;
  }

  function stop() {
    // Já gravou e está esperando o texto: tocar em Parar desiste do envio
    if (phaseRef.current === 'transcribing') sessionRef.current?.cancel();
    else sessionRef.current?.stop();
  }

  function cancel() {
    sessionRef.current?.cancel();
  }

  return { listening, interim, error, setError, start, stop, cancel };
}
