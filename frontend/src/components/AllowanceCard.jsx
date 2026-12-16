import { useEffect, useState } from 'react';
import { Plus, Mic, ChevronDown } from 'lucide-react';
import { getBills } from '../services/bills';
import { dailyAllowance } from '../lib/dailyAllowance';
import { formatCurrency } from '../lib/format';
import { todayLocal } from '../lib/dates';
import { isSpeechSupported } from '../hooks/useSpeech';

const TONE = {
  ok: { text: 'text-text', bar: 'bg-pos' },
  warning: { text: 'text-warn', bar: 'bg-warn' },
  over: { text: 'text-neg', bar: 'bg-neg' },
};

// O número do dia é o primeiro que a pessoa vê ao abrir o app:
// diz quanto ainda dá para gastar hoje sem apertar o resto do mês.
function AllowanceCard({ transactions, refreshKey, onAdd }) {
  const [pendingBills, setPendingBills] = useState(null);
  const [showHow, setShowHow] = useState(false);
  const canSpeak = isSpeechSupported();

  useEffect(() => {
    let alive = true;
    getBills()
      .then((data) => alive && setPendingBills(Number(data?.totals?.pendingTotal) || 0))
      // Sem as contas, o cálculo segue só com receitas e despesas
      .catch(() => alive && setPendingBills(0));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (pendingBills === null) {
    return (
      <div
        className="bg-panel border border-panel-border rounded-[18px] p-5 md:p-[26px_28px] mb-4 md:mb-[18px] min-h-[220px] animate-pulse"
        aria-busy="true"
        aria-label="Calculando quanto você pode gastar hoje"
      />
    );
  }

  const today = todayLocal();
  const result = dailyAllowance({ transactions, pendingBills, today });
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long' });

  const actions = (
    <div className="flex gap-2 mt-6">
      <button
        type="button"
        onClick={() => onAdd('EXPENSE', false)}
        className="flex-1 sm:flex-none min-h-12 px-5 rounded-[12px] bg-accent text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98]"
      >
        <Plus size={18} aria-hidden="true" />
        Registrar gasto
      </button>
      {canSpeak && (
        <button
          type="button"
          onClick={() => onAdd('EXPENSE', true)}
          aria-label="Falar o gasto"
          title="Falar o gasto"
          className="min-h-12 w-12 shrink-0 rounded-[12px] border border-panel-border bg-white/[0.04] flex items-center justify-center transition active:scale-95 hover:border-accent/50"
        >
          <Mic size={19} aria-hidden="true" />
        </button>
      )}
    </div>
  );

  // Sem receita no mês, zero assustaria: pede a receita
  if (result.status === 'no-income') {
    return (
      <section
        aria-labelledby="allowance-title"
        className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[26px_28px] mb-4 md:mb-[18px]"
      >
        <p id="allowance-title" className="text-muted text-xs mb-2.5">Pode gastar hoje</p>
        <p className="font-display text-[22px] md:text-[26px] font-semibold tracking-tight leading-tight">
          Quanto entrou em {monthLabel}?
        </p>
        <p className="text-muted text-[13px] mt-2 max-w-[420px]">
          Lance sua receita do mês e eu calculo quanto dá para gastar por dia até o fim do mês.
        </p>
        <button
          type="button"
          onClick={() => onAdd('INCOME', false)}
          className="mt-6 min-h-12 px-5 rounded-[12px] bg-accent text-bg text-[14px] font-semibold inline-flex items-center justify-center gap-2 transition active:scale-[0.98] w-full sm:w-auto"
        >
          <Plus size={18} aria-hidden="true" />
          Lançar receita do mês
        </button>
      </section>
    );
  }

  const tone = TONE[result.status];
  const monthInRed = result.perDay <= 0;
  const usedShare = result.perDay > 0 ? Math.min(1, result.spentToday / result.perDay) : 1;

  let headline;
  let detail;
  if (monthInRed) {
    headline = 'Mês no vermelho';
    detail = `As saídas e contas de ${monthLabel} já passam das receitas em ${formatCurrency(
      -result.monthLeft
    )}. Segure o que der até entrar mais dinheiro.`;
  } else if (result.leftToday < 0) {
    headline = formatCurrency(0);
    detail = `Você passou ${formatCurrency(-result.leftToday)} do valor de hoje. Amanhã o valor por dia se ajusta.`;
  } else {
    headline = formatCurrency(result.leftToday);
    detail =
      result.status === 'warning'
        ? `Quase no limite de hoje. O valor por dia é ${formatCurrency(result.perDay)}.`
        : `de ${formatCurrency(result.perDay)} por dia até o fim de ${monthLabel}.`;
  }

  return (
    <section
      aria-labelledby="allowance-title"
      className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[26px_28px] mb-4 md:mb-[18px]"
    >
      <div className="flex items-start justify-between gap-3">
        <p id="allowance-title" className="text-muted text-xs mb-2.5">
          Pode gastar hoje
        </p>
        {result.spentToday > 0 && (
          <p className="text-[11.5px] text-muted">
            Hoje: <span className="money num text-text">{formatCurrency(result.spentToday)}</span>
          </p>
        )}
      </div>

      <p
        key={`${result.leftToday}-${monthInRed}`}
        className={`value-pop ${monthInRed ? 'font-display text-[28px] md:text-[34px]' : 'money num text-[44px] md:text-[56px]'} font-semibold tracking-tight leading-none ${tone.text}`}
        aria-live="polite"
      >
        {headline}
      </p>
      <p className="text-muted text-[13px] mt-2.5 max-w-[460px]">
        <span className="money">{detail}</span>
      </p>

      {!monthInRed && (
        <div
          className="h-1.5 rounded-full bg-white/[0.06] mt-5 overflow-hidden"
          aria-hidden="true"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${tone.bar}`}
            style={{ width: `${Math.max(usedShare * 100, result.spentToday > 0 ? 3 : 0)}%` }}
          />
        </div>
      )}

      {actions}

      <button
        type="button"
        onClick={() => setShowHow((v) => !v)}
        aria-expanded={showHow}
        className="mt-4 min-h-11 -mb-2 inline-flex items-center gap-1 text-[12px] text-muted hover:text-text"
      >
        Como eu calculo
        <ChevronDown size={14} aria-hidden="true" className={`transition ${showHow ? 'rotate-180' : ''}`} />
      </button>
      {showHow && (
        <p className="text-[12.5px] text-muted mt-1 max-w-[520px] money">
          Receitas de {monthLabel} ({formatCurrency(result.income)}), menos o que já saiu e as contas
          fixas que ainda vão vencer ({formatCurrency(result.pendingBills)}), dividido pelos{' '}
          {result.daysLeft} {result.daysLeft === 1 ? 'dia que falta' : 'dias que faltam'}, contando
          hoje. Uso só o que entrou no mês, para a sua reserva não parecer dinheiro livre.
        </p>
      )}
    </section>
  );
}

export default AllowanceCard;
