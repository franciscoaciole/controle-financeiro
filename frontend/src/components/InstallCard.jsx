import { useState } from 'react';
import { X } from 'lucide-react';
import InstallGuide from './InstallGuide';
import { useInstall } from '../hooks/useInstall';
import { worthOffering } from '../lib/installPlatform';
import { t } from '../i18n/idioma';

const DISMISS_KEY = 'finan:instalar-dispensado';

function wasDismissed() {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1';
  } catch {
    return false;
  }
}

// Aviso discreto no Hoje: uma linha, um botão e um X. Fechou, não volta
// (o caminho fica sempre em Mais > Instalar o app).
function InstallCard() {
  const { platform, install, guideOpen, closeGuide } = useInstall();
  const [dismissed, setDismissed] = useState(wasDismissed);

  if (dismissed || !worthOffering(platform)) return null;

  function dismiss() {
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      /* sem armazenamento: some só nesta visita */
    }
    setDismissed(true);
  }

  return (
    <>
      <div className="flex items-center gap-3 rounded-[14px] border border-panel-border px-3.5 py-2.5">
        <img src="/icon-192.png" alt="" width="32" height="32" className="rounded-[9px] shrink-0" />
        <p className="flex-1 min-w-0 text-[13px] leading-snug">
          {t('Ponha o Finan+ na tela de início')}
          <span className="block text-[11.5px] text-muted">{t('Abre em tela cheia, como app')}</span>
        </p>
        <button
          type="button"
          onClick={install}
          className="shrink-0 min-h-11 px-3.5 rounded-[10px] bg-panel-strong text-[12.5px] font-semibold transition hover:text-lime"
        >
          {t('Instalar')}
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t('Dispensar aviso de instalar')}
          className="shrink-0 -mr-1.5 h-11 w-9 flex items-center justify-center text-muted hover:text-text transition"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>
      {guideOpen && <InstallGuide platform={platform} onClose={closeGuide} />}
    </>
  );
}

export default InstallCard;
