import { MONTH_DAYS, tap } from '../../lib/tapInputs';
import { t } from '../../i18n/idioma';

// Dia do vencimento numa grade de calendário (7 por linha, como a folhinha):
// um toque escolhe, sem teclado e sem número fora de 1 a 31.
function DayGrid({ value, onChange, label = t('Dia do vencimento') }) {
  return (
    <div>
      <div role="radiogroup" aria-label={label} className="grid grid-cols-7 gap-1">
        {MONTH_DAYS.map((day) => (
          <button
            key={day}
            type="button"
            role="radio"
            aria-checked={day === value}
            aria-label={t('Dia {dia}', { dia: day })}
            onClick={() => {
              tap();
              onChange(day);
            }}
            className={`min-h-11 rounded-[10px] text-[14px] num transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
              day === value ? 'bg-lime text-bg font-semibold' : 'text-text hover:bg-white/[0.05] active:bg-white/[0.08]'
            }`}
          >
            {day}
          </button>
        ))}
      </div>
      {value >= 29 && (
        <p className="text-[11.5px] text-muted mt-2">{t('Nos meses mais curtos, vence no último dia do mês.')}</p>
      )}
    </div>
  );
}

export default DayGrid;
