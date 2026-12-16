import api from './api';
import { flushDeletes } from '../lib/pendingDeletes';

// Trocar a senha encerra as sessões em todos os aparelhos. O servidor devolve
// um token novo para este, que fica logado.
export async function changePassword(currentPassword, newPassword) {
  const response = await api.put('/account/password', { currentPassword, newPassword });
  const token = response.data?.token;
  if (token) localStorage.setItem('token', token);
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
