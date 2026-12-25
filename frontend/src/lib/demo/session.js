// Modo demonstração: a conta "Visitante" vive só nesta aba do navegador.
// Nada vai para o servidor: os dados ficam no sessionStorage e somem ao fechar a aba.

import { t } from '../../i18n/idioma.js';

const FLAG_KEY = 'finan-demo';
export const DB_KEY = 'finan-demo-db';

export const DEMO_USER = Object.freeze({
  id: 'demo',
  // Nome no idioma da hora em que a tela lê
  get name() {
    return t('Visitante');
  },
  email: 'demo@finan.plus',
  demo: true,
});

function storage() {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null;
  } catch {
    return null;
  }
}

export function isDemo() {
  return storage()?.getItem(FLAG_KEY) === '1';
}

export function startDemoSession() {
  const s = storage();
  if (!s) return false;
  s.setItem(FLAG_KEY, '1');
  s.removeItem(DB_KEY); // cada demo começa com os dados de exemplo
  return true;
}

export function endDemoSession() {
  const s = storage();
  s?.removeItem(FLAG_KEY);
  s?.removeItem(DB_KEY);
  s?.removeItem('profile'); // perfil da demo (ver profileStore): a próxima demo começa do zero
}

// Troca de idioma no meio da demo: os dados de exemplo voltam ao começo, já no
// idioma novo (sem isso, as categorias ficariam no idioma em que a demo abriu)
export function restartDemoData() {
  const s = storage();
  s?.removeItem(DB_KEY);
  s?.removeItem('profile');
}
