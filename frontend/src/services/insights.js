import api from './api';
import { getLang } from '../i18n/idioma';

// month no formato "AAAA-MM"; o resumo vem no idioma do app
export async function getMonthInsight(month) {
  const response = await api.post('/insights/month', { month, lang: getLang() });
  return response.data;
}
