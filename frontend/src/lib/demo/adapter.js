// Adaptador do axios para o modo demo: em vez de ir à rede, a requisição
// é respondida por handleDemoRequest com os dados guardados nesta aba.
import { AxiosError } from 'axios';
import { handleDemoRequest } from './store.js';
import { DB_KEY } from './session.js';
import { t } from '../../i18n/idioma.js';

function loadDb() {
  try {
    const raw = window.sessionStorage.getItem(DB_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function saveDb(db) {
  try {
    window.sessionStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // sem armazenamento a demo continua, só não guarda as mudanças
  }
}

// Usada também fora do axios (exclusão ao fechar a aba)
export function runDemoRequest(request) {
  const result = handleDemoRequest(loadDb(), request);
  saveDb(result.db);
  return result;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function demoAdapter(config) {
  // Uma pausa curta: telas de carregamento e "Desfazer" se comportam como de verdade
  await pause(config.url?.includes('/insights') ? 700 : 120);

  const { status, data } = runDemoRequest({
    method: config.method,
    url: config.url,
    params: config.params,
    data: config.data,
  });

  const response = { data, status, statusText: String(status), headers: {}, config, request: {} };
  if (status >= 200 && status < 300) return response;

  throw new AxiosError(
    data?.error || t('Erro na demonstração'),
    status >= 500 ? AxiosError.ERR_BAD_RESPONSE : AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response,
  );
}
