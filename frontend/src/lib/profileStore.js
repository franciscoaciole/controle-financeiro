// Perfil guardado no aparelho (sem a foto): a saudação e o ciclo do pagamento
// aparecem na hora ao abrir o app, sem esperar o servidor acordar.
// Telas que mudam o perfil avisam as outras pelo subscribe.
import { isDemo } from './demo/session';

const KEY = 'profile';
// Na demo o perfil é da aba (como os dados de exemplo) e não mistura com uma conta de verdade
const store = () => (isDemo() ? sessionStorage : localStorage);
const listeners = new Set();

export function readCachedProfile() {
  try {
    const raw = store().getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed && typeof parsed === 'object' && parsed.pay ? parsed : null;
  } catch {
    return null;
  }
}

export function cacheProfile(profile) {
  try {
    if (profile) store().setItem(KEY, JSON.stringify(profile));
    else store().removeItem(KEY);
  } catch {
    // sem armazenamento: o app só busca de novo
  }
  listeners.forEach((fn) => fn(profile));
}

// Sobe a cada saída da conta: uma busca do perfil que começou antes de sair
// não pode ser guardada como perfil de quem entrou depois.
let generation = 0;
export const profileGeneration = () => generation;

export function clearCachedProfile() {
  generation += 1;
  try {
    localStorage.removeItem(KEY);
    localStorage.removeItem('payPromptDismissed');
    sessionStorage.removeItem(KEY); // perfil da demonstração
  } catch {
    // nada a limpar
  }
}

export function subscribeProfile(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
