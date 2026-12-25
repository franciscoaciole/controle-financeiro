import { Link } from 'react-router-dom';
import { Plus, PartyPopper, ChevronRight } from 'lucide-react';
import { GoalBadge } from './GoalSheets';
import { goalProgress, colorOf } from '../lib/goals';
import { formatCurrency } from '../lib/format';
import { todayLocal } from '../lib/dates';
import { t } from '../i18n/idioma';

// A meta no Hoje: ícone, quanto já juntou e o botão Guardar ao alcance do polegar.
// A barra tem role="progressbar" para o leitor de tela dizer a porcentagem.
function GoalCard({ goal, onSave, onCreate }) {
  if (!goal) {
    return (
      <button
        type="button"
        onClick={onCreate}
        className="mt-4 w-full flex items-center gap-3 min-h-[56px] px-4 rounded-[14px] border border-dashed border-panel-border text-left text-[14px] text-muted hover:text-text hover:border-accent/40 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <Plus size={18} aria-hidden="true" />
        <span className="flex-1">{t('Criar uma meta')}</span>
        <span className="text-[12px]">{t('viagem, reserva…')}</span>
      </button>
    );
  }

  const p = goalProgress(goal, todayLocal());
  const c = colorOf(goal.color);

  return (
    <section aria-labelledby="goal-title" className="mt-4 rounded-[14px] border border-panel-border bg-[#111115] p-4">
      <div className="flex items-center gap-3">
        <GoalBadge icon={goal.icon} color={goal.color} />
        <div className="flex-1 min-w-0">
          <Link to="/perfil?abrir=meta" className="inline-flex items-center gap-1 max-w-full hover:text-lime transition">
            <h2 id="goal-title" className="text-[14.5px] font-medium truncate">
              {goal.name}
            </h2>
            <ChevronRight size={14} className="text-muted shrink-0" aria-hidden="true" />
          </Link>
          <p className="text-[12.5px] text-muted money">
            {t('{valor} de {total}', { valor: formatCurrency(p.saved), total: formatCurrency(p.target) })}
          </p>
        </div>
        {p.done ? (
          <span className={`inline-flex items-center gap-1.5 text-[13px] font-semibold ${c.text}`}>
            <PartyPopper size={16} aria-hidden="true" /> {t('Batida!')}
          </span>
        ) : (
          <button
            type="button"
            onClick={onSave}
            className="min-h-11 px-4 rounded-[12px] bg-lime text-bg text-[13.5px] font-semibold transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            {t('Guardar')}
          </button>
        )}
      </div>

      <div
        role="progressbar"
        aria-label={t('Progresso de {nome}', { nome: goal.name })}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={p.percent}
        aria-valuetext={t('{pct}%, faltam {valor}', { pct: p.percent, valor: formatCurrency(p.left) })}
        className="mt-3 h-1.5 rounded-full bg-white/[0.07] overflow-hidden"
      >
        <div className={`h-full rounded-full ${c.bar} transition-[width] duration-700`} style={{ width: `${Math.max(p.percent, p.saved > 0 ? 2 : 0)}%` }} />
      </div>
      <p className="flex justify-between gap-3 text-[11.5px] text-muted mt-2 money">
        <span>{p.done ? t('Chegou lá. Bora pra próxima?') : t('Faltam {valor}', { valor: formatCurrency(p.left) })}</span>
        <span>{p.perMonth ? t('{valor}/mês até o prazo', { valor: formatCurrency(p.perMonth) }) : `${p.percent}%`}</span>
      </p>
    </section>
  );
}

export default GoalCard;
