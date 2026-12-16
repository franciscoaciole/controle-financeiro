import { useEffect, useState } from 'react';
import { Pencil, Plus, Target } from 'lucide-react';
import { getCategories } from '../../services/categories';
import { getBudgets, saveBudget, deleteBudget } from '../../services/budgets';
import { STATUS_STYLE, budgetMessage, projectionMessage, mergeBudgets } from '../../lib/budget';
import { formatCurrency } from '../../lib/format';
import { showToast, getErrorMessage } from '../../lib/toast';
import BudgetBar from '../BudgetBar';
import BudgetModal from '../BudgetModal';
import { Skeleton } from '../Skeleton';
import SectionHeader from './SectionHeader';

function BudgetSection({ compact = false } = {}) {
  const [rows, setRows] = useState(null);
  const [totals, setTotals] = useState(null);
  const [editing, setEditing] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const [categories, report] = await Promise.all([getCategories(), getBudgets()]);
        if (ignore) return;
        setRows(mergeBudgets(categories, report));
        setTotals(report.items.length > 0 ? report.totals : null);
      } catch (error) {
        if (ignore) return;
        showToast(getErrorMessage(error, 'Não foi possível carregar o orçamento.'));
        setRows([]);
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  async function handleSave(categoryId, amount) {
    try {
      await saveBudget(categoryId, amount);
      setEditing(null);
      showToast('Limite salvo.', 'success');
      reload();
    } catch (error) {
      showToast(getErrorMessage(error, 'Não foi possível salvar o limite.'));
    }
  }

  async function handleRemove(categoryId) {
    try {
      await deleteBudget(categoryId);
      setEditing(null);
      showToast('Limite removido.', 'success');
      reload();
    } catch (error) {
      showToast(getErrorMessage(error, 'Não foi possível remover o limite.'));
    }
  }

  return (
    <section aria-labelledby="orcamento" className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[24px_28px]">
      <SectionHeader
        compact={compact}
        id="orcamento"
        icon={Target}
        title="Orçamento por categoria"
        description="Um limite por mês para cada tipo de gasto. A barra fica amarela a partir de 80% e vermelha quando passa."
      >
        {totals && (
          <p className="text-[12px] text-muted text-right">
            <span className="money num text-text text-[15px] font-semibold block">
              {formatCurrency(totals.remaining)}
            </span>
            {totals.remaining >= 0 ? 'livres no mês' : 'acima do total'}
          </p>
        )}
      </SectionHeader>

      {!rows ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-muted text-[12.5px]">Crie uma categoria de despesa para definir limites.</p>
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-1">
          {rows.map(({ category, budget }) => (
            <li key={category.id} className="border-t border-panel-border first:border-t-0 lg:[&:nth-child(2)]:border-t-0 py-3.5">
              {budget ? (
                <button
                  type="button"
                  onClick={() => setEditing({ category, budget })}
                  className="w-full text-left group flex flex-col gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-lg"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[13px] font-medium truncate flex items-center gap-1.5">
                      {category.name}
                      <Pencil size={11} className="text-muted opacity-0 group-hover:opacity-100 transition" aria-hidden="true" />
                    </span>
                    <span className="money num text-[12px] text-muted shrink-0">
                      {formatCurrency(budget.spent)} / {formatCurrency(budget.limit)}
                    </span>
                  </div>
                  <BudgetBar percent={budget.percent} status={budget.status} label={`Orçamento de ${category.name}`} />
                  <div className="flex justify-between gap-3 text-[11px]">
                    <span className={`money ${STATUS_STYLE[budget.status].text}`}>{budgetMessage(budget)}</span>
                    {projectionMessage(budget) && (
                      <span className="money text-warn text-right">{projectionMessage(budget)}</span>
                    )}
                  </div>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setEditing({ category, budget: null })}
                  className="w-full flex items-center justify-between gap-3 text-left text-[13px] text-muted hover:text-text transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-lg"
                >
                  <span className="truncate">{category.name}</span>
                  <span className="flex items-center gap-1 text-[11.5px] shrink-0">
                    <Plus size={13} /> Definir limite
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      <BudgetModal
        target={editing}
        onClose={() => setEditing(null)}
        onSave={handleSave}
        onRemove={handleRemove}
      />
    </section>
  );
}

export default BudgetSection;
