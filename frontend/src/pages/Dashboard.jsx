import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { getTransactions } from '../services/transactions';
import { getBills } from '../services/bills';
import AllowanceCard from '../components/AllowanceCard';
import InstallCard from '../components/InstallCard';
import { isDemo } from '../lib/demo/session';
import { Skeleton } from '../components/Skeleton';
import { CategoryIcon } from '../lib/categoryIcons';
import { formatCurrency } from '../lib/format';
import { dueLabel, nextBill } from '../lib/bills';
import { dayKeyOf, dayLabel } from '../lib/transactionGroups';
import { currentMonthKey } from '../lib/months';
import { openQuickAdd, onDataChanged } from '../lib/quickAddEvents';
import { showToast, getErrorMessage } from '../lib/toast';

// "terça, 16 de dez." -> "terça, 16 de dez"
function todayLabel() {
  return new Date()
    .toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })
    .replace(/\.$/, '')
    .replace('-feira', '');
}

// Hoje: cabe numa tela de celular sem rolar.
// O número do dia manda; abaixo, só a próxima conta e os 3 últimos lançamentos.
function Dashboard() {
  // Só o mês corrente (para o valor do dia) e os 3 últimos, nunca o histórico todo
  const [transactions, setTransactions] = useState(null);
  const [latest, setLatest] = useState(null);
  const [bills, setBills] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  // Registrar pelo + de qualquer tela recarrega o Hoje
  useEffect(() => onDataChanged(() => setRefreshKey((k) => k + 1)), []);

  useEffect(() => {
    let alive = true;
    Promise.all([getTransactions({ month: currentMonthKey() }), getTransactions({ limit: 3 })])
      .then(([month, last]) => {
        if (!alive) return;
        setTransactions(month);
        setLatest(last.slice(0, 3));
      })
      .catch((error) => {
        if (!alive) return;
        setTransactions([]);
        setLatest([]);
        showToast(getErrorMessage(error, 'Não foi possível carregar o Hoje.'));
      });
    getBills()
      .then((data) => alive && setBills(data))
      // Sem as contas, o cálculo segue só com receitas e despesas
      .catch(() => alive && setBills({ items: [], totals: { pendingTotal: 0 } }));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  const loading = transactions === null || latest === null || bills === null;
  const pendingBills = bills ? Number(bills.totals?.pendingTotal) || 0 : null;
  const bill = bills ? nextBill(bills.items) : null;

  return (
    <div className="flex flex-1 flex-col w-full max-w-[760px]">
      <div className="flex items-baseline justify-between gap-3 mb-5 md:mb-6">
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Hoje</h1>
        <p className="text-muted text-[12.5px]">{todayLabel()}</p>
      </div>

      <AllowanceCard
        transactions={transactions || []}
        pendingBills={loading ? null : pendingBills}
        onAddIncome={() => openQuickAdd('INCOME')}
      />

      {/* Próxima conta: uma linha só, leva para Mês › Contas */}
      {bill && (
        <Link
          to="/month?aba=contas"
          className="mt-4 flex items-center gap-3 min-h-[52px] px-1 border-y border-panel-border text-[14px] hover:bg-white/[0.02] transition"
        >
          <CalendarClock
            size={17}
            aria-hidden="true"
            className={bill.status === 'overdue' ? 'text-neg' : bill.status === 'upcoming' ? 'text-muted' : 'text-warn'}
          />
          <span className="flex-1 min-w-0 truncate">
            {bill.description} <span className="text-muted">· {dueLabel(bill).toLowerCase()}</span>
          </span>
          <span className="money num">{formatCurrency(bill.amount)}</span>
        </Link>
      )}

      <section aria-labelledby="latest-title" className="mt-6">
        <h2 id="latest-title" className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted mb-1">
          Últimos lançamentos
        </h2>

        {loading ? (
          <div className="flex flex-col gap-2 mt-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        ) : (latest || []).length === 0 ? (
          <p className="text-muted text-[13px] py-4">Nada registrado ainda. Toque no + para lançar o primeiro gasto.</p>
        ) : (
          <ul>
            {latest.map((t) => {
              const income = t.category?.type === 'INCOME';
              return (
                <li key={t.id} className="flex items-center gap-3 py-3 border-b border-panel-border">
                  <CategoryIcon name={t.category?.name} size={18} className="text-muted shrink-0" aria-hidden="true" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[14px] truncate">{t.description || t.category?.name}</p>
                    <p className="text-[12px] text-muted">{dayLabel(dayKeyOf(t.date))}</p>
                  </div>
                  <span className={`money num text-[14px] ${income ? 'text-pos' : 'text-text'}`}>
                    {income ? '+ ' : ''}
                    {formatCurrency(t.amount)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <Link
          to="/transactions"
          className="min-h-11 inline-flex items-center gap-1 text-[13.5px] text-text hover:text-lime transition"
        >
          Ver tudo no Extrato <ChevronRight size={15} aria-hidden="true" />
        </Link>
      </section>

      {/* Por último, para não disputar com o valor do dia: some se já instalou ou dispensou */}
      {!isDemo() && (
        <div className="mt-6">
          <InstallCard />
        </div>
      )}
    </div>
  );
}

export default Dashboard;
