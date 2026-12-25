import { RISK, STATUS_STYLE, barWidth } from '../lib/budget';
import { t } from '../i18n/idioma';

// Barra do orçamento. A parte cheia é o que já saiu; o trecho tracejado vai até
// onde o mês deve fechar no ritmo atual. Cor só na exceção: vermelha quando
// passou, âmbar quando vai passar ou está perto, neutra quando está tranquila.
function BudgetBar({ percent, status, risk, projected, label, valueText }) {
  const style = (risk && RISK[risk]) || STATUS_STYLE[status] || STATUS_STYLE.ok;
  const filled = barWidth(percent);
  const showDash = projected != null && projected > filled;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(filled)}
      aria-label={label}
      aria-valuetext={valueText || t('{pct}% do limite. {estado}.', { pct: Math.round(percent), estado: t(style.label) })}
      className="relative h-2 w-full rounded-full bg-white/[0.06] overflow-hidden"
    >
      {showDash && (
        <div
          aria-hidden="true"
          className={`absolute inset-y-0 left-0 ${style.dash || 'text-text/40'} opacity-70`}
          style={{
            width: `${projected}%`,
            backgroundImage: 'repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 7px)',
          }}
        />
      )}
      <div
        className={`relative h-full rounded-full ${style.bar} transition-[width] duration-500 ease-out`}
        style={{ width: `${filled}%` }}
      />
    </div>
  );
}

export default BudgetBar;
