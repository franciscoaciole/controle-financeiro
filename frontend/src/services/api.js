import axios from 'axios';
import { isDemo } from '../lib/demo/session';
import { demoAdapter } from '../lib/demo/adapter';
import { renewedToken } from '../lib/token';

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
  }
  return config;
});

// O AuthContext registra aqui o que fazer quando a sessão expira.
let onUnauthorized = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// Sessão longa: o servidor renova o token enquanto a pessoa usa o app
function keepRenewedToken(response) {
  if (isDemo()) return;
  try {
    const fresh = renewedToken(localStorage.getItem('token'), response.headers?.['x-session-token']);
    if (fresh) localStorage.setItem('token', fresh);
  } catch {
    // armazenamento indisponível: segue com o token atual
  }
}

api.interceptors.response.use(
  (response) => {
    keepRenewedToken(response);
    return response;
  },
  (error) => {
    const status = error.response?.status;
    const url = error.config?.url || '';
    const isAuthRoute = url.includes('/auth/login') || url.includes('/auth/register');

    // 401 fora das telas de login/cadastro: o token expirou ou é inválido
    if (status === 401 && !isAuthRoute && onUnauthorized) {
      onUnauthorized();
    }

    return Promise.reject(error);
  }
);

export default api;
