import { ChevronDown } from 'lucide-react';
import { useId } from 'react';
import { t } from '../../i18n/idioma';

// Linha de formulário que mostra o que está escolhido e abre a escolha no lugar
// (como os ajustes do celular). Uma aberta por vez: a tela fica curta e o foco num assunto só.
function EditRow({ label, value, placeholder = t('Escolher'), open, onToggle, missing = false, children }) {
  const panelId = useId();
  return (
    <div className="border-b border-panel-border">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center justify-between gap-3 min-h-[56px] text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-[8px]"
      >
        <span className="text-[13px] text-muted shrink-0">{label}</span>
        <span className="flex items-center gap-2 min-w-0">
          <span className={`text-[14px] truncate ${value ? 'text-text font-medium' : missing ? 'text-warn' : 'text-muted'}`}>
            {value || placeholder}
          </span>
          <ChevronDown size={16} aria-hidden="true" className={`shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
        </span>
      </button>
      {open && (
        <div id={panelId} className="pb-4">
          {children}
        </div>
      )}
    </div>
  );
}

export default EditRow;
