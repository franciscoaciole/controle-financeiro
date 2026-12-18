// Aviso de privacidade da voz, uma vez só por aparelho.
// A fala gravada vai para o Google Gemini (plano grátis), que pode usar o áudio
// para melhorar os produtos dele. A pessoa decide antes do primeiro áudio sair.

const SEEN_KEY = 'finan:voz-aviso-aceito';

let pending = null; // { resolve }
const listeners = new Set();

function storage() {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function voiceNoticeAccepted() {
  return storage()?.getItem(SEEN_KEY) === '1';
}

// Abre o aviso (se ainda não aceito) e devolve true ou false
export function requestVoiceConsent() {
  if (voiceNoticeAccepted()) return Promise.resolve(true);
  if (pending) return pending.promise;
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  pending = { promise, resolve };
  listeners.forEach((fn) => fn(true));
  return promise;
}

export function answerVoiceNotice(accepted) {
  if (accepted) storage()?.setItem(SEEN_KEY, '1');
  const current = pending;
  pending = null;
  listeners.forEach((fn) => fn(false));
  current?.resolve(Boolean(accepted));
}

export function subscribeVoiceNotice(fn) {
  listeners.add(fn);
  fn(Boolean(pending));
  return () => listeners.delete(fn);
}
