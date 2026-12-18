import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { getTransactions } from '../services/transactions';
import { getBills } from '../services/bills';
import AllowanceCard from '../components/AllowanceCard';
import InstallCard from '../components/InstallCard';
import Avatar from '../components/Avatar';
import GoalCard from '../components/GoalCard';
import PayDayPrompt from '../components/PayDayPrompt';
import { GoalCreateSheet, GoalDepositSheet } from '../components/GoalSheets';
import { useAuth } from '../context/useAuth';
import { useProfile } from '../hooks/useProfile';
import { getGoals } from '../services/goals';
import { payCycle, nextPaydayLabel } from '../lib/payCycle';
import { greetingFor, displayName } from '../lib/greeting';
import { dailyAllowance } from '../lib/dailyAllowance';
import { todayLocal } from '../lib/dates';
import { isDemo } from '../lib/demo/session';
import { Skeleton } from '../components/Skeleton';
import { CategoryIcon } from '../lib/categoryIcons';
import { formatCurrency } from '../lib/format';
import { dueLabel, nextBill, pendingBefore } from '../lib/bills';
import { dayKeyOf, dayLabel } from '../lib/transactionGroups';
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
// O número do dia manda; abaixo, a próxima conta, a meta e os 3 últimos lançamentos.
function Dashboard() {
  const { user } = useAuth();
  const { profile, loaded: profileLoaded } = useProfile();
  // Só o período do pagamento (para o valor do dia) e os 3 últimos, nunca o histórico todo
  const [transactions, setTransactions] = useState(null);
  const [latest, setLatest] = useState(null);
  const [bills, setBills] = useState(null);
  const [goals, setGoals] = useState(null);
  const [sheet, setSheet] = useState(null); // 'create' | 'deposit'
  const [refreshKey, setRefreshKey] = useState(0);

  const today = todayLocal();
  const pay = profile?.pay;
  // Ciclo do pagamento: sem perfil (ou "varia"), conta pelo mês como antes
  const cycle = useMemo(() => payCycle(pay, today), [pay, today]);
  const byCycle = cycle.mode !== 'MONTH';
  const range = byCycle ? { from: cycle.incomeFrom, to: cycle.lastDay } : { month: today.slice(0, 7) };
  const rangeKey = JSON.stringify(range);

  // Registrar pelo + de qualquer tela recarrega o Hoje
  useEffect(() => onDataChanged(() => setRefreshKey((k) => k + 1)), []);

  useEffect(() => {
    // Espera o perfil (do aparelho ou do servidor) para não buscar o mês e logo depois o ciclo
    if (!profileLoaded) return undefined;
    let alive = true;
    Promise.all([getTransactions(JSON.parse(rangeKey)), getTransactions({ limit: 3 })])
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
    // Guardado na meta desde o começo do período sai do "pode gastar hoje"
    getGoals(byCycle ? cycle.start : `${today.slice(0, 7)}-01`)
      .then((data) => alive && setGoals(data))
      .catch(() => alive && setGoals([]));
    return () => {
      alive = false;
    };
  }, [refreshKey, profileLoaded, rangeKey, byCycle, cycle.start, today]);

  const loading = transactions === null || latest === null || bills === null || goals === null;
  const pendingBills = bills
    ? byCycle
      ? pendingBefore(bills.items, cycle.end)
      : Number(bills.totals?.pendingTotal) || 0
    : null;
  const bill = bills ? nextBill(bills.items) : null;
  const goal = goals?.[0] || null;
  const saved = goals ? goals.reduce((sum, g) => sum + (Number(g.savedSince) || 0), 0) : 0;
  const nextPay = byCycle ? nextPaydayLabel(cycle, today) : '';
  const name = displayName(profile, user);
  // A sobra de hoje alimenta o atalho "Sobra de hoje" do Guardar
  const leftToday = loading
    ? 0
    : dailyAllowance({ transactions, pendingBills, today, cycle: byCycle ? cycle : null, saved }).leftToday;

  return (
    <div className="flex flex-1 flex-col w-full max-w-[760px]">
      {/* Saudação com o nome que a pessoa escolheu; o avatar leva ao perfil */}
      <div className="flex items-center justify-between gap-3 mb-5 md:mb-6">
        <div className="min-w-0">
          <p className="text-muted text-[12.5px] first-letter:uppercase">{todayLabel()}</p>
          <h1 className="font-display text-[22px] font-semibold tracking-tight truncate">
            {name ? `${greetingFor(new Date().getHours())}, ${name}` : 'Hoje'}
          </h1>
        </div>
        <Link
          to="/perfil"
          aria-label="Seu perfil"
          className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 shrink-0"
        >
          <Avatar name={profile?.nickname || user?.name || ''} version={profile?.avatarUpdatedAt} size={44} />
        </Link>
      </div>

      <AllowanceCard
        transactions={transactions || []}
        pendingBills={loading ? null : pendingBills}
        onAddIncome={() => openQuickAdd('INCOME')}
        cycle={byCycle ? cycle : null}
        nextPay={nextPay}
        saved={saved}
      />

      {profileLoaded && profile && pay?.mode === 'MONTH' && <PayDayPrompt />}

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

      {!loading && (
        <GoalCard goal={goal} onSave={() => setSheet('deposit')} onCreate={() => setSheet('create')} />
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

      {sheet === 'create' && (
        <GoalCreateSheet onClose={() => setSheet(null)} onCreated={() => setRefreshKey((k) => k + 1)} />
      )}
      {sheet === 'deposit' && goal && (
        <GoalDepositSheet
          goal={goal}
          leftToday={leftToday}
          onClose={() => setSheet(null)}
          onSaved={() => setRefreshKey((k) => k + 1)}
        />
      )}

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
