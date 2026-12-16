import { STATUS_STYLE, barWidth } from '../lib/budget';

// Barra do orçamento: verde até 80%, amarela perto do limite, vermelha acima
function BudgetBar({ percent, status, label }) {
  const style = STATUS_STYLE[status] || STATUS_STYLE.ok;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(barWidth(percent))}
      aria-label={label}
      aria-valuetext={`${Math.round(percent)}% do limite. ${style.label}.`}
      className="h-1.5 w-full rounded-full bg-white/[0.06] overflow-hidden"
    >
      <div
        className={`h-full rounded-full ${style.bar} transition-[width] duration-500 ease-out`}
        style={{ width: `${barWidth(percent)}%` }}
      />
    </div>
  );
}

export default BudgetBar;
