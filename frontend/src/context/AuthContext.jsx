import { useState, useEffect, useCallback } from 'react';
import api, { setUnauthorizedHandler } from '../services/api';
import { contracts, checkInput, checkResponse } from '../services/contracts';
import { showToast } from '../lib/toast';
import { flushDeletes } from '../lib/pendingDeletes';
import { AuthContext } from './authContextObject';
import { isDemo, startDemoSession, endDemoSession, DEMO_USER } from '../lib/demo/session';
import { tokenExpired } from '../lib/token';
import { clearCachedProfile } from '../lib/profileStore';
import { t } from '../i18n/idioma';

function clearSession() {
  try {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  } catch {
    // armazenamento indisponível: nada a limpar
  }
  // perfil é de quem está logado: sai junto
  clearCachedProfile();
}

// Lê o usuário salvo sem quebrar o app se o conteúdo estiver corrompido
function readStoredUser() {
  try {
    const raw = localStorage.getItem('user');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && parsed.id ? parsed : null;
  } catch {
    return null;
  }
}

function readToken() {
  try {
    return localStorage.getItem('token');
  } catch {
    return null;
  }
}

// Só aceita a sessão salva se token e usuário estiverem íntegros
function readInitialSession() {
  // Demo aberta nesta aba vale mais que uma sessão salva
  if (isDemo()) return DEMO_USER;
  const storedUser = readStoredUser();
  // Sessão vencida não leva ao app: abre o site/login direto, sem passar por uma tela que expulsa
  const token = readToken();
  if (token && storedUser && !tokenExpired(token)) return storedUser;
  clearSession();
  return null;
}

export function AuthProvider({ children }) {
  // Sessão lida direto na criação do estado: não há "carregando" a esperar
  const [user, setUser] = useState(readInitialSession);

  useEffect(() => {
    // Qualquer resposta 401 (token expirado ou inválido) encerra a sessão
    setUnauthorizedHandler(() => {
      // Várias requisições podem falhar juntas: só a primeira avisa
      if (!readToken()) return;

      clearSession();
      setUser(null);
      showToast(t('Sua sessão expirou. Entre novamente.'));
    });

    return () => setUnauthorizedHandler(null);
  }, []);

  async function login(email, password) {
    const response = await api.post('/auth/login', { email, password });
    const { token, user } = checkResponse(contracts.response.login, response.data, 'login');

    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
    setUser(user);
  }

  // Entra na conta de demonstração: nada vai ao servidor, nenhuma senha envolvida
  const startDemo = useCallback(() => {
    if (!startDemoSession()) return false;
    setUser(DEMO_USER);
    return true;
  }, []);

  async function register(name, email, password) {
    checkInput(contracts.input.register, { name, email, password });
    await api.post('/auth/register', { name, email, password });
  }

  async function logout() {
    // Exclusões no prazo do "Desfazer" vão antes, enquanto o token ainda existe
    await flushDeletes();
    if (isDemo()) {
      // sai da demo sem apagar uma sessão real que esteja salva
      endDemoSession();
      setUser(readInitialSession());
      return;
    }
    clearSession();
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, login, register, logout, startDemo }}>
      {children}
    </AuthContext.Provider>
  );
}
