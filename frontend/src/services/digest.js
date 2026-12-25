import api from './api';
import { getLang } from '../i18n/idioma';

export async function getDigestSettings() {
  const response = await api.get('/digest/settings');
  return response.data;
}

export async function saveDigestSettings(weeklyDigest) {
  const response = await api.put('/digest/settings', { weeklyDigest });
  return response.data;
}

export async function getDigestPreview() {
  const response = await api.get('/digest/preview', { params: { lang: getLang() } });
  return response.data;
}

// Não precisa de login: a pessoa chega pelo link do e-mail
export async function unsubscribeDigest(token) {
  const response = await api.post('/digest/unsubscribe', { token });
  return response.data;
}
