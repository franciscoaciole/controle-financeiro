import api, { beginTokenChange } from './api';
import { flushDeletes } from '../lib/pendingDeletes';

// Trocar a senha encerra as sessões em todos os aparelhos. O servidor devolve
// um token novo para este, que fica logado.
export async function changePassword(currentPassword, newPassword) {
  // Pedidos que saíram com o token antigo voltam 401 assim que o servidor grava a
  // senha nova, antes desta resposta chegar: não podem tirar a pessoa da conta.
  const endChange = beginTokenChange();
  try {
    const response = await api.put('/account/password', { currentPassword, newPassword });
    const token = response.data?.token;
    if (token) localStorage.setItem('token', token);
  } finally {
    endChange();
  }
}

export async function deleteAccount(password) {
  await api.delete('/account', { data: { password } });
}

// Sai de todos os aparelhos, este incluído. As exclusões que ainda estão no
// prazo do "Desfazer" vão antes, enquanto o token vale.
export async function logoutEverywhere() {
  await flushDeletes();
  await api.post('/account/logout-all');
}

// Chave do atalho do iPhone (ver lib/shortcutKey.js)
export async function getShortcutKey() {
  const response = await api.get('/account/shortcut-key');
  return response.data?.key || '';
}

export async function rotateShortcutKey() {
  const response = await api.post('/account/shortcut-key');
  return response.data?.key || '';
}

// true só se o servidor confirmar. Erro de rede ou demo: false (abre o cartão de conferir).
export async function checkShortcutKey(key) {
  if (!key) return false;
  try {
    const response = await api.post('/account/shortcut-key/check', { key });
    return response.data?.valid === true;
  } catch {
    return false;
  }
}

// Idioma do app: o resumo do mês e o semanal por e-mail saem nele.
// Manda só quando muda (por pessoa), para não gastar requisição a cada tela.
// Falhar aqui não atrapalha nada (tenta de novo na próxima abertura).
const SAVED_KEY = 'finan-idioma-na-conta';

export async function saveLanguage(language, userId) {
  const mark = `${userId}:${language}`;
  try {
    if (localStorage.getItem(SAVED_KEY) === mark) return;
  } catch {
    // sem armazenamento: manda mesmo assim
  }
  try {
    await api.put('/account/language', { language });
    try {
      localStorage.setItem(SAVED_KEY, mark);
    } catch {
      // sem armazenamento
    }
  } catch {
    // sem conexão ou servidor acordando: fica para a próxima
  }
}
