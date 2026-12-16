import { useEffect, useRef, useState } from 'react';

// Voz pelo próprio navegador (Web Speech API): grátis e sem servidor.
// Chrome, Edge e Safari têm; Firefox não, e aí o botão do microfone some.
function getRecognition() {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

const ERROR_MESSAGES = {
  'not-allowed': 'Libere o microfone nas permissões do navegador para falar o valor.',
  'service-not-allowed': 'Libere o microfone nas permissões do navegador para falar o valor.',
  'no-speech': 'Não ouvi nada. Toque no microfone e fale de novo.',
  'audio-capture': 'Não encontrei um microfone neste aparelho.',
  network: 'A voz precisa de internet. Tente de novo ou use os botões.',
};

export function isSpeechSupported() {
  return Boolean(getRecognition());
}

// onResult(texto) é chamado uma vez, com a frase final.
// Se devolver um texto, ele vira o aviso de erro (ex.: "não entendi o valor").
export function useSpeech(onResult) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);
  const onResultRef = useRef(onResult);

  useEffect(() => {
    onResultRef.current = onResult;
  });

  // Fechou a tela no meio da fala: para de ouvir
  useEffect(() => () => recognitionRef.current?.abort(), []);

  function start() {
    const Recognition = getRecognition();
    if (!Recognition || recognitionRef.current) return;

    const recognition = new Recognition();
    recognition.lang = 'pt-BR';
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    let finalText = '';
    let failed = false;

    recognition.onresult = (event) => {
      let text = '';
      for (const result of event.results) {
        text += result[0].transcript;
        if (result.isFinal) finalText = text;
      }
      setInterim(text);
    };
    recognition.onerror = (event) => {
      failed = true;
      if (event.error === 'aborted') return; // cancelado de propósito: sem aviso
      setError(ERROR_MESSAGES[event.error] || 'Não deu para ouvir agora. Use os botões.');
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setListening(false);
      setInterim('');
      if (!failed && finalText.trim()) {
        const message = onResultRef.current?.(finalText.trim());
        if (typeof message === 'string') setError(message);
      }
      else if (!failed && !finalText.trim()) setError(ERROR_MESSAGES['no-speech']);
    };

    setError('');
    setInterim('');
    try {
      recognition.start();
      recognitionRef.current = recognition;
      setListening(true);
    } catch {
      setError('Não deu para ouvir agora. Use os botões.');
    }
  }

  function stop() {
    recognitionRef.current?.stop();
  }

  function cancel() {
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setListening(false);
    setInterim('');
  }

  return { listening, interim, error, setError, start, stop, cancel };
}
