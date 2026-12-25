import { useServerStatus } from '../hooks/useServerStatus';
import { msg, t } from '../i18n/idioma';

const COPY = {
  checking: { dot: 'bg-muted', text: msg('Conectando ao servidor…') },
  waking: {
    dot: 'bg-amber-300 animate-pulse',
    text: msg('O servidor gratuito está acordando. Pode levar até 1 minuto na primeira vez.'),
  },
  ready: { dot: 'bg-pos', text: msg('Servidor pronto.') },
  offline: {
    dot: 'bg-neg',
    text: msg('O servidor não respondeu. Tente de novo em instantes ou use a demonstração.'),
  },
};

// Aviso discreto nas telas de login e cadastro sobre o estado do servidor
function ServerStatus({ showDemoHint = false }) {
  const status = useServerStatus();
  const copy = COPY[status];
  // Quando está tudo bem, o aviso some depois de aparecer uma vez
  if (status === 'ready') {
    return (
      <p role="status" className="flex items-center gap-2 text-[11.5px] text-muted mb-6">
        <span className={`w-1.5 h-1.5 rounded-full ${copy.dot}`} aria-hidden="true" />
        {t(copy.text)}
      </p>
    );
  }
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-start gap-2.5 text-[12px] leading-relaxed text-muted bg-panel border border-panel-border rounded-[12px] px-3.5 py-3 mb-6"
    >
      <span className={`mt-[6px] w-1.5 h-1.5 rounded-full shrink-0 ${copy.dot}`} aria-hidden="true" />
      <span>
        {t(copy.text)}
        {showDemoHint && status !== 'checking' && (
          <> {t('A demonstração abre na hora, sem depender dele.')}</>
        )}
      </span>
    </div>
  );
}

export default ServerStatus;
