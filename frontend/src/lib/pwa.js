// PWA: registra o service worker e guarda o convite de instalação do Chrome.
//
// O Chrome dispara "beforeinstallprompt" uma vez, logo na abertura, quando o
// site pode ser instalado. Guardamos o evento para mostrar "Instalar o app"
// na aba Mais, na hora que a pessoa quiser, em vez de um pop-up do nada.
const listeners = new Set();
let deferredPrompt = null;

function notify() {
  listeners.forEach((listener) => listener());
}

// Já está rodando como app instalado (ou dentro do app Android)
export function isInstalled() {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

export function canInstall() {
  return Boolean(deferredPrompt) && !isInstalled();
}

// Abre a janela de instalação do navegador. Devolve true se a pessoa aceitou.
export async function promptInstall() {
  if (!deferredPrompt) return false;
  const event = deferredPrompt;
  deferredPrompt = null; // o evento só pode ser usado uma vez
  notify();
  event.prompt();
  const { outcome } = await event.userChoice;
  return outcome === 'accepted';
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setupPwa() {
  if (typeof window === 'undefined') return;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault(); // sem o mini-banner automático
    deferredPrompt = event;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notify();
  });

  // Só no site publicado: em desenvolvimento o SW atrapalharia o recarregar do Vite
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // sem SW o site funciona igual, só não tem a tela offline
      });
    });
  }
}
