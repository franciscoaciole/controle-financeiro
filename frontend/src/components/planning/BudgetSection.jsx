import { useEffect, useState } from 'react';
import { Pencil, Plus, Target } from 'lucide-react';
import { getCategories } from '../../services/categories';
import { getBudgets, saveBudget, deleteBudget } from '../../services/budgets';
import { RISK, budgetNote, budgetRisk, mergeBudgets, projectedWidth, riskCounts } from '../../lib/budget';
import { formatCurrency } from '../../lib/format';
import { showToast, getErrorMessage } from '../../lib/toast';
import BudgetBar from '../BudgetBar';
import BudgetModal from '../BudgetModal';
import { Skeleton } from '../Skeleton';
import SectionHeader from './SectionHeader';

function BudgetSection({ compact = false } = {}) {
  const [rows, setRows] = useState(null);
  const [totals, setTotals] = useState(null);
  const [counts, setCounts] = useState({ over: 0, soon: 0 });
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
        setCounts(riskCounts(report.items));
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

  const withLimit = rows ? rows.filter((r) => r.budget) : [];
  const withoutLimit = rows ? rows.filter((r) => !r.budget) : [];

  return (
    <section aria-labelledby="orcamento" className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[24px_28px]">
      <SectionHeader
        compact={compact}
        id="orcamento"
        icon={Target}
        title="Orçamento por categoria"
        description="Um limite por mês para cada tipo de gasto. O tracejado mostra onde o mês fecha no ritmo atual."
      />

      {totals && (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 mb-5">
          <div>
            <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-muted">
              {totals.remaining >= 0 ? 'Livre no mês' : 'Acima do total'}
            </p>
            <p className={`money num text-[30px] md:text-[34px] font-semibold leading-none mt-2 ${totals.remaining >= 0 ? 'text-text' : 'text-neg'}`}>
              {formatCurrency(Math.abs(totals.remaining))}
            </p>
            <p className="text-[12px] text-muted mt-2">
              de <span className="money">{formatCurrency(totals.limit)}</span> em limites
            </p>
          </div>
          {(counts.over > 0 || counts.soon > 0) && (
            <ul className="flex flex-wrap gap-2 text-[12px]" aria-label="Resumo dos alertas">
              {counts.over > 0 && (
                <li className="inline-flex items-center gap-1.5 rounded-full border border-neg/30 bg-neg/10 px-2.5 py-1 text-neg">
                  <span className="h-1.5 w-1.5 rounded-full bg-neg" aria-hidden="true" />
                  {counts.over} {counts.over === 1 ? 'passou' : 'passaram'}
                </li>
              )}
              {counts.soon > 0 && (
                <li className="inline-flex items-center gap-1.5 rounded-full border border-warn/30 bg-warn/10 px-2.5 py-1 text-warn">
                  <span className="h-1.5 w-1.5 rounded-full bg-warn" aria-hidden="true" />
                  {counts.soon} {counts.soon === 1 ? 'vai passar' : 'vão passar'}
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {!rows ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <p className="text-muted text-[12.5px]">Crie uma categoria de despesa para definir limites.</p>
      ) : (
        <>
          {withLimit.length === 0 && (
            <p className="text-muted text-[12.5px] mb-1">Defina um limite e eu mostro quanto ainda dá pra gastar em cada categoria.</p>
          )}
          {withLimit.length > 0 && (
            <ul className="grid grid-cols-1 lg:grid-cols-2 gap-x-8">
              {withLimit.map(({ category, budget }) => {
                const risk = budgetRisk(budget);
                const note = budgetNote(budget);
                const style = RISK[risk];
                const projected = projectedWidth(budget);
                const valueText =
                  `${formatCurrency(budget.spent)} de ${formatCurrency(budget.limit)}. ${style.label}.` +
                  (budget.projected != null ? ` No ritmo atual, fecha o mês em ${formatCurrency(budget.projected)}.` : '');
                return (
                  <li key={category.id} className="border-t border-panel-border first:border-t-0 lg:[&:nth-child(2)]:border-t-0">
                    <button
                      type="button"
                      onClick={() => setEditing({ category, budget })}
                      className="w-full min-h-[44px] py-3.5 text-left group flex flex-col gap-2.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-lg"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="text-[14px] font-medium truncate flex items-center gap-1.5">
                          {category.name}
                          <Pencil size={11} className="text-muted opacity-0 group-hover:opacity-100 transition" aria-hidden="true" />
                        </span>
                        <span className={`money text-[12.5px] shrink-0 ${style.text}`}>
                          {note.lead}
                          {note.amount != null && (
                            <span className={`num font-semibold ${risk === 'calm' ? 'text-text' : ''}`}> {formatCurrency(note.amount)}</span>
                          )}
                        </span>
                      </div>
                      <BudgetBar
                        percent={budget.percent}
                        risk={risk}
                        projected={projected}
                        label={`Orçamento de ${category.name}`}
                        valueText={valueText}
                      />
                      <p className="money num text-[11.5px] text-muted">
                        {formatCurrency(budget.spent)} de {formatCurrency(budget.limit)}
                      </p>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {withoutLimit.length > 0 && (
            <div className="mt-2 pt-3.5 border-t border-panel-border flex flex-wrap items-center gap-2">
              <span className="text-[12.5px] text-muted mr-1">
                {withoutLimit.length} {withoutLimit.length === 1 ? 'categoria sem limite' : 'categorias sem limite'}
              </span>
              {withoutLimit.map(({ category }) => (
                <button
                  key={category.id}
                  type="button"
                  onClick={() => setEditing({ category, budget: null })}
                  aria-label={`Definir limite de ${category.name}`}
                  className="inline-flex items-center gap-1 min-h-[36px] rounded-full border border-white/10 px-3 text-[12.5px] text-muted hover:text-text hover:border-white/25 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                >
                  <Plus size={13} aria-hidden="true" /> {category.name}
                </button>
              ))}
            </div>
          )}
        </>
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
