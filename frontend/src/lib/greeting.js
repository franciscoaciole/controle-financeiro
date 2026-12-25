// Como o app chama a pessoa: apelido do perfil, senão o primeiro nome do cadastro.
import { t } from '../i18n/idioma.js';

const capitalize = (w) => (w ? w.charAt(0).toLocaleUpperCase('pt-BR') + w.slice(1) : '');
const words = (name) => (typeof name === 'string' ? name.trim().split(/\s+/).filter(Boolean) : []);
// "dos", "da", "de" não entram nas iniciais
const CONNECTORS = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);

export function greetingFor(hour) {
  if (hour >= 5 && hour < 12) return t('Bom dia');
  if (hour >= 12 && hour < 18) return t('Boa tarde');
  return t('Boa noite');
}

export function displayName(profile, user) {
  if (profile?.nickname) return profile.nickname;
  return capitalize(words(user?.name)[0] || '');
}

// Primeira letra do primeiro e do último nome (sem "dos", "da")
export function initialsOf(name) {
  const parts = words(name).filter((w) => !CONNECTORS.has(w.toLowerCase()));
  if (parts.length === 0) return '?';
  const first = parts[0].charAt(0);
  const last = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + last).toLocaleUpperCase('pt-BR');
}

// Toques prontos para o apelido: primeiro nome e primeiro nome + inicial
export function nicknameSuggestions(name) {
  const parts = words(name).filter((w) => !CONNECTORS.has(w.toLowerCase()));
  if (parts.length === 0) return [];
  const first = capitalize(parts[0]);
  if (parts.length === 1) return [first];
  return [first, `${first} ${parts[1].charAt(0).toLocaleUpperCase('pt-BR')}.`];
}
