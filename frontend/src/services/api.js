import axios from 'axios';
import { isDemo } from '../lib/demo/session';
import { demoAdapter } from '../lib/demo/adapter';
import { renewedToken, isStaleRequest } from '../lib/token';
import { translateCategoryNames } from '../lib/categoryNames';

// Sem limite, uma requisição presa deixava a tela carregando pra sempre.
// 65 s cobre o servidor acordando (Render grátis leva até ~50 s).
export const REQUEST_TIMEOUT_MS = 65000;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  timeout: REQUEST_TIMEOUT_MS,
});

api.interceptors.request.use((config) => {
  // Modo demo: a resposta vem dos dados de exemplo desta aba, sem rede
  if (isDemo()) {
    config.adapter = demoAdapter;
    return config;
  }

  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
    // Guarda com que token o pedido saiu, para a resposta saber se ainda é desta sessão
    config.sentToken = token;
  }
  return config;
});

// O AuthContext registra aqui o que fazer quando a sessão expira.
let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// Sessão longa: o servidor renova o token enquanto a pessoa usa o app
// Token que está saindo (troca de senha em andamento): ver isStaleRequest
let leavingToken = null;
export function beginTokenChange() {
  leavingToken = currentToken();
  return () => {
    leavingToken = null;
  };
}

function keepRenewedToken(response) {
  if (isDemo()) return;
  try {
    if (isStaleRequest(response.config?.sentToken, localStorage.getItem('token'), leavingToken)) return;
    const fresh = renewedToken(localStorage.getItem('token'), response.headers?.['x-session-token']);
    if (fresh) localStorage.setItem('token', fresh);
  } catch {
    // armazenamento indisponível: segue com o token atual
  }
}

api.interceptors.response.use(
  (response) => {
    keepRenewedToken(response);
    // Categorias padrão (salvas em português) aparecem no idioma do app
    translateCategoryNames(response.data);
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthRoute = url.includes('/auth/login') || url.includes('/auth/register');

    // 401 fora das telas de login/cadastro: o token expirou ou é inválido
    // Pedido que saiu com o token antigo (ex.: logo antes de trocar a senha) não derruba a sessão nova
    const stale = isStaleRequest(error.config?.sentToken, currentToken(), leavingToken);
    if (status === 401 && !isAuthRoute && !stale && onUnauthorized) {
      onUnauthorized();
    }

    return Promise.reject(error);
  }
);

function currentToken() {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

export default api;
