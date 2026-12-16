import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Target } from 'lucide-react';
import { getBudgets } from '../services/budgets';
import { STATUS_STYLE, budgetMessage, projectionMessage } from '../lib/budget';
import { formatCurrency } from '../lib/format';
import BudgetBar from './BudgetBar';
import { Skeleton } from './Skeleton';

const MAX_ITEMS = 4;

// Cartão do painel: as categorias mais perto de estourar o limite do mês
function BudgetCard({ monthLabel, refreshKey }) {
  const [report, setReport] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let ignore = false;
    getBudgets()
      .then((data) => !ignore && setReport(data))
      .catch(() => !ignore && setFailed(true));
    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  if (failed) return null;

  const items = report?.items || [];
  const totals = report?.totals;

  return (
    <section className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[22px_24px] flex flex-col min-w-0">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold flex items-center gap-2">
            <Target size={14} className="text-accent" aria-hidden="true" />
            Orçamento de {monthLabel}
          </h2>
          {totals && items.length > 0 && (
            <p className="text-[11px] text-muted mt-0.5">
              <span className="money">{formatCurrency(totals.spent)}</span> de{' '}
              <span className="money">{formatCurrency(totals.limit)}</span>
              {totals.overCount > 0 && (
                <span className="text-neg">
                  {' '}
                  · {totals.overCount} acima do limite
                </span>
              )}
            </p>
          )}
        </div>
        <Link
          to="/planning"
          className="text-[11.5px] text-muted hover:text-text flex items-center gap-0.5 shrink-0"
        >
          Ajustar <ChevronRight size={13} />
        </Link>
      </div>

      {!report ? (
        <div className="flex flex-col gap-4">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col gap-3">
          <p className="text-muted text-[12.5px]">
            Defina quanto quer gastar em cada categoria e veja aqui quanto ainda falta no mês.
          </p>
          <Link
            to="/planning"
            className="self-start bg-panel-strong border border-panel-border px-3.5 py-2 rounded-[10px] text-[12px] font-medium hover:border-accent/40 transition"
          >
            Definir limites
          </Link>
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {items.slice(0, MAX_ITEMS).map((item) => {
            const style = STATUS_STYLE[item.status];
            const projection = projectionMessage(item);
            return (
              <li key={item.categoryId} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-3 text-[12.5px]">
                  <span className="font-medium truncate">{item.categoryName}</span>
                  <span className={`money num text-[12px] shrink-0 ${style.text}`}>
                    {budgetMessage(item)}
                  </span>
                </div>
                <BudgetBar percent={item.percent} status={item.status} label={`Orçamento de ${item.categoryName}`} />
                {projection && <p className="money text-[10.5px] text-warn">{projection}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export default BudgetCard;
