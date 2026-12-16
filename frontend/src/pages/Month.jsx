import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getSummary, getTransactions } from '../services/transactions';
import BudgetSection from '../components/planning/BudgetSection';
import BillsSection from '../components/planning/BillsSection';
import MonthInsight from '../components/MonthInsight';
import CategoryDonut from '../components/CategoryDonut';
import ExpenseChart from '../components/ExpenseChart';
import { Skeleton } from '../components/Skeleton';
import { formatCurrency } from '../lib/format';
import { monthKeyOf, currentMonthKey } from '../lib/months';
import { dailyTotals } from '../lib/transactionGroups';
import { onDataChanged } from '../lib/quickAddEvents';
import { showToast, getErrorMessage } from '../lib/toast';

const TABS = [
  { id: 'orcamento', label: 'Orçamento' },
  { id: 'contas', label: 'Contas' },
  { id: 'analise', label: 'Análise' },
];

// Análise: resumo de duas linhas, para onde foi o dinheiro e o gasto por dia
function Analysis({ refreshKey }) {
  const [data, setData] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([getSummary(), getTransactions()])
      .then(([summary, transactions]) => alive && setData({ summary, transactions }))
      .catch((error) => {
        if (!alive) return;
        setData({ summary: null, transactions: [] });
        showToast(getErrorMessage(error, 'Não foi possível carregar a análise.'));
      });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (!data) {
    return (
      <div className="flex flex-col gap-3" aria-busy="true">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const monthKey = currentMonthKey();
  const monthTransactions = data.transactions.filter((t) => monthKeyOf(t.date) === monthKey);
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long' });

  return (
    <div className="flex flex-col gap-4">
      <MonthInsight transactions={data.transactions} compact />
      <CategoryDonut transactions={monthTransactions} periodLabel={monthLabel} monthKey={monthKey} />
      <ExpenseChart data={data.summary?.dailyData || []} dayTotals={dailyTotals(data.transactions)} />
    </div>
  );
}

// Mês: o que olha para o mês inteiro, dividido em três abas curtas
// em vez de tudo empilhado numa página longa.
function Month() {
  const [searchParams, setSearchParams] = useSearchParams();
  const active = TABS.some((t) => t.id === searchParams.get('aba')) ? searchParams.get('aba') : 'orcamento';
  const [balance, setBalance] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const tabRefs = useRef({});

  useEffect(() => onDataChanged(() => setRefreshKey((k) => k + 1)), []);

  useEffect(() => {
    let alive = true;
    getSummary()
      .then((s) => alive && setBalance(s?.balance ?? null))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  function select(id) {
    setSearchParams({ aba: id }, { replace: true });
  }

  // Setas trocam de aba, como o padrão de abas do WAI-ARIA
  function handleKeyDown(e) {
    const i = TABS.findIndex((t) => t.id === active);
    let next = null;
    if (e.key === 'ArrowRight') next = TABS[(i + 1) % TABS.length];
    if (e.key === 'ArrowLeft') next = TABS[(i - 1 + TABS.length) % TABS.length];
    if (e.key === 'Home') next = TABS[0];
    if (e.key === 'End') next = TABS[TABS.length - 1];
    if (!next) return;
    e.preventDefault();
    select(next.id);
    tabRefs.current[next.id]?.focus();
  }

  const monthName = new Date().toLocaleDateString('pt-BR', { month: 'long' });
  const title = monthName.charAt(0).toUpperCase() + monthName.slice(1);

  return (
    <div className="flex flex-1 flex-col w-full max-w-[760px]">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">{title}</h1>
        {balance !== null && (
          <p className="text-muted text-[12.5px]">
            Saldo total <span className="money num text-text">{formatCurrency(balance)}</span>
          </p>
        )}
      </div>

      <div role="tablist" aria-label="Partes do mês" onKeyDown={handleKeyDown} className="flex gap-6 border-b border-panel-border mb-4">
        {TABS.map((tab) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(el) => (tabRefs.current[tab.id] = el)}
              type="button"
              role="tab"
              id={`tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`painel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(tab.id)}
              className={`min-h-11 -mb-px border-b-2 text-[14px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-t ${
                selected ? 'border-accent text-text font-semibold' : 'border-transparent text-muted hover:text-text'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div role="tabpanel" id={`painel-${active}`} aria-labelledby={`tab-${active}`} key={`${active}-${refreshKey}`}>
        {active === 'orcamento' && <BudgetSection compact />}
        {active === 'contas' && <BillsSection compact />}
        {active === 'analise' && <Analysis refreshKey={refreshKey} />}
      </div>
    </div>
  );
}

export default Month;
