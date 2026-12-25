import { useState } from 'react';
import { useInstallPrompt } from './useInstallPrompt';
import { installPlatform } from '../lib/installPlatform';
import { isInstalled, promptInstall } from '../lib/pwa';
import { showToast } from '../lib/toast';
import { t } from '../i18n/idioma';

// Junta tudo que a tela precisa: em que caso a pessoa está, instalar com um toque
// onde der, e abrir o passo a passo onde o navegador não tem botão de instalar.
export function useInstall() {
  const canPrompt = useInstallPrompt();
  const [guideOpen, setGuideOpen] = useState(false);
  const platform = installPlatform({
    ua: typeof navigator === 'undefined' ? '' : navigator.userAgent,
    touchPoints: typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints,
    standalone: isInstalled(),
    canPrompt,
  });

  async function install() {
    if (platform === 'prompt') {
      if (await promptInstall()) showToast(t('Finan+ instalado. Ele abre direto da tela inicial.'), 'success');
      return;
    }
    setGuideOpen(true);
  }

  return { platform, install, guideOpen, closeGuide: () => setGuideOpen(false) };
}
