import api from './api';
import { contracts, checkInput } from './contracts';

// O servidor diz se o "Esqueci a senha" está ligado (precisa de e-mail com
// domínio próprio). Se a rede falhar, o link só não aparece.
export async function getPasswordResetStatus() {
  try {
    const { data } = await api.get('/auth/password-reset');
    return Boolean(data?.enabled);
  } catch {
    return false;
  }
}

export async function requestPasswordReset(email) {
  checkInput(contracts.input.forgotPassword, { email });
  const { data } = await api.post('/auth/forgot-password', { email });
  return data?.message;
}

export async function resetPassword(token, password) {
  checkInput(contracts.input.resetPassword, { token, password });
  await api.post('/auth/reset-password', { token, password });
}
