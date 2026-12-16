import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { getSummary, getTransactions } from '../services/transactions';
import { getCategories } from '../services/categories';
import AllowanceCard from '../components/AllowanceCard';
import QuickAddSheet from '../components/QuickAddSheet';
import ExpenseChart from '../components/ExpenseChart';
import CategoryDonut from '../components/CategoryDonut';
import MonthInsight from '../components/MonthInsight';
import BudgetCard from '../components/BudgetCard';
import BillsDueCard from '../components/BillsDueCard';
import { formatCurrency } from '../lib/format';
import { DashboardSkeleton } from '../components/Skeleton';
import { monthKeyOf, currentMonthKey } from '../lib/months';
import { dailyTotals } from '../lib/transactionGroups';
import { showToast, getErrorMessage } from '../lib/toast';

// As datas são guardadas como dia de calendário (UTC), então o mês
// da transação é lido em UTC e comparado com o mês de hoje.
function isCurrentMonth(dateValue) {
  return monthKeyOf(dateValue) === currentMonthKey();
}

function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  // Registro rápido aberto: { type: 'EXPENSE' | 'INCOME', voice: boolean }
  const [quickAdd, setQuickAdd] = useState(null);
  // Pagar uma conta pelo painel cria uma transação: recarrega números e cartões
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = () => setRefreshKey((k) => k + 1);

  useEffect(() => {
    async function loadData() {
      try {
        const [summaryData, transactionsData, categoriesData] = await Promise.all([
          getSummary(),
          getTransactions(),
          getCategories(),
        ]);
        setSummary(summaryData);
        setTransactions(transactionsData);
        setCategories(categoriesData);
      } catch (error) {
        console.error('Erro ao carregar dados.');
        showToast(getErrorMessage(error, 'Não foi possível carregar o painel.'));
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [refreshKey]);

  if (loading) {
    return <DashboardSkeleton />;
  }

  const monthTransactions = transactions.filter((t) => isCurrentMonth(t.date));
  const monthIncome = monthTransactions
    .filter((t) => t.category.type === 'INCOME')
    .reduce((sum, t) => sum + Number(t.amount), 0);
  const monthExpense = monthTransactions
    .filter((t) => t.category.type === 'EXPENSE')
    .reduce((sum, t) => sum + Number(t.amount), 0);

  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long' });

  return (
    <div className="flex flex-1 flex-col">
      <div className="mb-6 md:mb-8">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">
          Visão geral
        </h1>
        <p className="text-muted text-[12.5px] mt-1">
          Acompanhe suas finanças em um só lugar
        </p>
      </div>

      <AllowanceCard
        transactions={transactions}
        refreshKey={refreshKey}
        onAdd={(type, voice) => setQuickAdd({ type, voice })}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[1.3fr_0.9fr] gap-4 md:gap-[18px] mb-4 md:mb-[18px]">
        <div className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[26px_28px] flex flex-col justify-between min-w-0 lg:min-h-[250px]">
          <div>
            <p className="text-muted text-xs mb-2.5">Saldo total</p>
            <p className="money num text-[32px] sm:text-[38px] md:text-[44px] font-semibold tracking-tight leading-none">
              {formatCurrency(summary?.balance)}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 mt-6">
            <div className="border-t border-panel-border pt-3 min-w-0">
              <p className="text-[10.5px] text-muted mb-1">
                Receitas de {monthLabel}
              </p>
              <p className="money num text-[15px] md:text-[16.5px] font-semibold text-pos truncate">
                {formatCurrency(monthIncome)}
              </p>
            </div>
            <div className="border-t border-panel-border pt-3 min-w-0">
              <p className="text-[10.5px] text-muted mb-1">
                Despesas de {monthLabel}
              </p>
              <p className="money num text-[15px] md:text-[16.5px] font-semibold truncate">
                {formatCurrency(monthExpense)}
              </p>
            </div>
          </div>
        </div>

        <CategoryDonut
          transactions={monthTransactions}
          periodLabel={monthLabel}
          monthKey={currentMonthKey()}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-[18px] mb-4 md:mb-[18px]">
        <BudgetCard monthLabel={monthLabel} refreshKey={refreshKey} />
        <BillsDueCard refreshKey={refreshKey} onChange={refresh} />
      </div>

      <ExpenseChart data={summary?.dailyData || []} dayTotals={dailyTotals(transactions)} />

      <MonthInsight transactions={transactions} />

      {/* Espaço para o botão flutuante não cobrir o fim da página */}
      <div className="md:hidden h-12" aria-hidden="true" />

      {/* No celular o cartão some ao rolar: o botão fica sempre ao alcance do polegar */}
      <button
        type="button"
        onClick={() => setQuickAdd({ type: 'EXPENSE', voice: false })}
        aria-label="Registrar gasto"
        className="md:hidden fixed right-4 z-30 w-14 h-14 rounded-full bg-accent text-bg shadow-[0_8px_24px_rgba(0,0,0,0.45)] flex items-center justify-center transition active:scale-95"
        style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
      >
        <Plus size={24} aria-hidden="true" />
      </button>

      {quickAdd && (
        <QuickAddSheet
          initialType={quickAdd.type}
          startWithVoice={quickAdd.voice}
          categories={categories}
          transactions={transactions}
          onClose={() => setQuickAdd(null)}
          onSaved={refresh}
        />
      )}
    </div>
  );
}

export default Dashboard;
