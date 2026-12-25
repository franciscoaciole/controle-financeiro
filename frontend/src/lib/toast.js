// Mini "central de avisos": qualquer tela chama showToast(...)
// e o componente Toaster, montado uma vez no app, desenha o aviso.
import { t } from '../i18n/idioma.js';

const listeners = new Set();
let nextId = 1;

function emit(event) {
  listeners.forEach((listener) => listener(event));
}

// options.action: { label, onClick } mostra um botão no aviso (ex.: "Desfazer")
// options.actions: lista de botões, quando são mais de um
// options.duration: tempo na tela, em ms. Devolve o id do aviso.
export function showToast(message, type = 'error', options = {}) {
  const toast = {
    id: nextId++,
    message,
    type,
    action: options.action || null,
    actions: options.actions?.length ? options.actions : null,
    duration: options.duration ?? 4500,
  };
  emit({ kind: 'show', toast });
  return toast.id;
}

export function dismissToast(id) {
  emit({ kind: 'dismiss', id });
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// Transforma o erro do axios em uma frase que a pessoa entende
export function getErrorMessage(error, fallback) {
  if (!error?.response) {
    if (error?.code === 'ECONNABORTED' || error?.code === 'ETIMEDOUT') {
      return t('O servidor demorou demais pra responder. Tente de novo em instantes.');
    }
    return t('Sem conexão com o servidor. Verifique sua internet e tente de novo.');
  }
  // O servidor responde em português: as frases fixas dele estão em i18n/*/servidor.js
  const serverMessage = error.response.data?.error;
  if (serverMessage) return t(serverMessage);
  return fallback === undefined ? t('Algo deu errado. Tente novamente.') : t(fallback);
}
