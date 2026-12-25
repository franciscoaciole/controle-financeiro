import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, X } from 'lucide-react';
import { t } from '../i18n/idioma';

const KEY = 'payPromptDismissed';

function dismissed() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return true;
  }
}

// Convite único pra dizer quando o dinheiro entra. Quem dispensa não vê de novo
// (o ajuste fica em Mais > Perfil). Aparece embaixo do número do dia, sem competir com ele.
function PayDayPrompt() {
  const [hidden, setHidden] = useState(dismissed);
  if (hidden) return null;

  function close() {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      // sem armazenamento: some só nesta visita
    }
    setHidden(true);
  }

  return (
    <aside aria-labelledby="payprompt-title" className="mt-4 rounded-[14px] border border-panel-border p-4 relative">
      <button
        type="button"
        onClick={close}
        aria-label={t('Dispensar')}
        className="absolute top-1 right-1 h-11 w-11 flex items-center justify-center text-muted hover:text-text rounded-[10px]"
      >
        <X size={16} aria-hidden="true" />
      </button>
      <div className="flex gap-3 pr-8">
        <CalendarDays size={18} className="text-lime shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h2 id="payprompt-title" className="text-[14px] font-medium">
            {t('Quando seu dinheiro entra?')}
          </h2>
          <p className="text-[12.5px] text-muted mt-1">
            {t('Aí eu conto o "pode gastar hoje" até o próximo pagamento, não só até o fim do mês.')}
          </p>
        </div>
      </div>
      <div className="flex gap-2 mt-3 pl-[30px]">
        <Link
          to="/perfil?abrir=pagamento"
          className="min-h-11 inline-flex items-center px-4 rounded-[12px] bg-lime text-bg text-[13px] font-semibold"
        >
          {t('Escolher o dia')}
        </Link>
        <button type="button" onClick={close} className="min-h-11 px-3 text-[13px] text-muted hover:text-text">
          {t('Varia pra mim')}
        </button>
      </div>
    </aside>
  );
}

export default PayDayPrompt;
