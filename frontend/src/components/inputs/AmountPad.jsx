import { useEffect } from 'react';
import { Delete } from 'lucide-react';
import { pressKey, amountSizeClass } from '../../lib/quickAdd';
import { formatCurrency } from '../../lib/format';
import { tap, displayAmount, decimalKeyLabel } from '../../lib/tapInputs';
import { t } from '../../i18n/idioma';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

// Teclado numérico do próprio app, como o de calculadora. O valor fica como texto
// ("25,9") enquanto a pessoa toca. Sem teclado do celular: nada cobre a tela
// e não tem como digitar letra num campo de dinheiro.
// quick: valores prontos (um toque preenche). onEnter: tecla Enter do computador.
function AmountPad({ value, onChange, quick = [], onQuick, label: labelProp, size = 'large', listenKeys = true, onEnter }) {
  const label = labelProp ?? t('Valor');
  // Teclado físico também funciona (computador), menos quando a pessoa está num campo de texto
  useEffect(() => {
    if (!listenKeys) return undefined;
    function onKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target;
      if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      let key = null;
      if (/^\d$/.test(e.key)) key = e.key;
      else if (e.key === ',' || e.key === '.') key = ',';
      else if (e.key === 'Backspace') key = 'back';
      else if (e.key === 'Enter' && onEnter) {
        e.preventDefault();
        onEnter();
        return;
      }
      if (!key) return;
      e.preventDefault();
      onChange(pressKey(value, key));
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listenKeys, value, onChange, onEnter]);

  function press(key) {
    tap();
    onChange(pressKey(value, key));
  }

  const big = size === 'large';
  const amount = Number((value || '0').replace(',', '.'));

  return (
    <div>
      <p
        className={`money num font-medium tracking-[-0.04em] leading-none mb-4 ${value ? 'text-text' : 'text-muted'}`}
        aria-live="polite"
      >
        <span className="sr-only">{`${label}: `}</span>
        <span className={`${big ? 'text-[22px]' : 'text-[17px]'} tracking-normal align-top mr-1.5 text-muted`} aria-hidden="true">
          R$
        </span>
        <span
          className={`whitespace-nowrap ${big ? (displayAmount(value).length > 10 ? amountSizeClass(displayAmount(value)) : 'text-[48px]') : 'text-[36px]'}`}
          aria-hidden="true"
        >
          {displayAmount(value)}
        </span>
        <span className="sr-only">{formatCurrency(Number.isFinite(amount) ? amount : 0)}</span>
      </p>

      {quick.length > 0 && (
        <div className="grid grid-cols-4 gap-2 mb-3">
          {quick.map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => {
                tap();
                (onQuick || ((x) => onChange(String(x).replace('.', ','))))(v);
              }}
              aria-label={t('Usar {valor}', { valor: formatCurrency(v) })}
              className="min-h-11 rounded-[10px] border border-panel-border text-[14px] num transition active:bg-white/[0.05] hover:border-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              {formatCurrency(v).replace(/\s*R\$\s*/, '').replace(/[.,]00$/, '')}
            </button>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 border-b border-panel-border" role="group" aria-label={t('Teclado do {campo}', { campo: label.toLowerCase() })}>
        {KEYS.map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => press(key)}
            aria-label={key === 'back' ? t('Apagar último número') : key === ',' ? t('Vírgula') : key}
            className={`${big ? 'h-[58px]' : 'h-[52px]'} border-t border-panel-border text-[22px] num flex items-center justify-center transition active:bg-white/[0.06] select-none focus-visible:outline-none focus-visible:bg-white/[0.06]`}
          >
            {key === 'back' ? <Delete size={22} aria-hidden="true" /> : key === ',' ? decimalKeyLabel() : key}
          </button>
        ))}
      </div>
    </div>
  );
}

export default AmountPad;
