import { useSyncExternalStore } from 'react';
import { canInstall, subscribe } from '../lib/pwa';

// true quando o navegador deixa instalar o Finan+ como app
export function useInstallPrompt() {
  return useSyncExternalStore(subscribe, canInstall, () => false);
}
