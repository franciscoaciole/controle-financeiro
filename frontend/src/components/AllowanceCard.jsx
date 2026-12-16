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

// Barra em 10 blocos: cada bloco é um décimo do valor do dia já gasto
const SEGMENTS = 10;

// "R$ 1.234,56" -> "1.234,56": o "R$" vai menor, ao lado, para o número mandar na tela
function amountOnly(value) {
  return formatCurrency(value).replace(/^R\$\s*/, '');
}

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
        className="bg-[#111115] border border-panel-border rounded-[14px] mb-4 md:mb-[18px] min-h-[240px] animate-pulse"
        aria-busy="true"
        aria-label="Calculando quanto você pode gastar hoje"
      />
    );
  }

  const today = todayLocal();
  const result = dailyAllowance({ transactions, pendingBills, today });
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long' });

  // Rodapé do cartão: o creme fica só na ação principal; falar é a segunda opção, em contorno
  const actions = (
    <div className={`grid border-t border-panel-border ${canSpeak ? 'grid-cols-2' : 'grid-cols-1'}`}>
      <button
        type="button"
        onClick={() => onAdd('EXPENSE', false)}
        className="min-h-[52px] bg-accent text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:opacity-85"
      >
        <Plus size={17} aria-hidden="true" />
        Registrar
      </button>
      {canSpeak && (
        <button
          type="button"
          onClick={() => onAdd('EXPENSE', true)}
          aria-label="Falar o gasto"
          className="min-h-[52px] text-text text-[14px] font-medium flex items-center justify-center gap-2 transition hover:bg-white/[0.03] active:bg-white/[0.05]"
        >
          <Mic size={17} aria-hidden="true" />
          Falar
        </button>
      )}
    </div>
  );

  const label = (
    <p id="allowance-title" className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted mb-3.5">
      Pode gastar hoje
    </p>
  );

  // Sem receita no mês, zero assustaria: pede a receita
  if (result.status === 'no-income') {
    return (
      <section
        aria-labelledby="allowance-title"
        className="bg-[#111115] border border-panel-border rounded-[14px] overflow-hidden mb-4 md:mb-[18px]"
      >
        <div className="p-5 md:p-[24px_26px]">
          {label}
          <p className="font-display text-[24px] md:text-[28px] font-medium tracking-tight leading-tight">
            Quanto entrou em {monthLabel}?
          </p>
          <p className="text-muted text-[13px] mt-2 max-w-[420px]">
            Lance sua receita do mês e eu calculo quanto dá para gastar por dia até o fim do mês.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onAdd('INCOME', false)}
          className="w-full min-h-[52px] border-t border-panel-border bg-accent text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:opacity-85"
        >
          <Plus size={17} aria-hidden="true" />
          Lançar receita do mês
        </button>
      </section>
    );
  }

  const tone = TONE[result.status];
  const monthInRed = result.perDay <= 0;
  const usedShare = result.perDay > 0 ? Math.min(1, result.spentToday / result.perDay) : 1;
  const usedSegments = result.spentToday > 0 ? Math.max(1, Math.round(usedShare * SEGMENTS)) : 0;

  let detail = null;
  if (monthInRed) {
    detail = `As saídas e contas de ${monthLabel} já passam das receitas em ${formatCurrency(
      -result.monthLeft
    )}. Segure o que der até entrar mais dinheiro.`;
  } else if (result.leftToday < 0) {
    detail = `Você passou ${formatCurrency(-result.leftToday)} do valor de hoje. Amanhã o valor por dia se ajusta.`;
  } else if (result.status === 'warning') {
    detail = 'Quase no limite de hoje.';
  }

  const big = Math.max(result.leftToday, 0);

  return (
    <section
      aria-labelledby="allowance-title"
      className="bg-[#111115] border border-panel-border rounded-[14px] overflow-hidden mb-4 md:mb-[18px]"
    >
      <div className="p-5 md:p-[24px_26px]">
        {label}

        {monthInRed ? (
          <p className="value-pop font-display text-[30px] md:text-[36px] font-medium tracking-tight leading-none text-neg" aria-live="polite">
            Mês no vermelho
          </p>
        ) : (
          <p
            key={result.leftToday}
            className={`value-pop money num font-medium tracking-[-0.04em] leading-[0.95] ${tone.text}`}
            aria-live="polite"
          >
            <span className="text-[20px] md:text-[22px] tracking-normal align-top mr-1 text-muted">R$</span>
            <span className="text-[52px] md:text-[60px]">{amountOnly(big)}</span>
          </p>
        )}

        {detail && <p className="text-muted text-[13px] mt-3 max-w-[460px] money">{detail}</p>}

        {!monthInRed && (
          <div className="flex gap-[3px] mt-5" aria-hidden="true">
            {Array.from({ length: SEGMENTS }, (_, i) => (
              <span
                key={i}
                className={`h-1 flex-1 transition-colors duration-500 ${i < usedSegments ? tone.bar : 'bg-white/[0.07]'}`}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowHow((v) => !v)}
          aria-expanded={showHow}
          className="mt-3 min-h-11 -mb-3 inline-flex items-center gap-1 text-[12px] text-muted hover:text-text"
        >
          Como eu calculo
          <ChevronDown size={14} aria-hidden="true" className={`transition ${showHow ? 'rotate-180' : ''}`} />
        </button>
        {showHow && (
          <p className="text-[12.5px] text-muted mt-3 max-w-[520px] money">
            Receitas de {monthLabel} ({formatCurrency(result.income)}), menos o que já saiu e as contas
            fixas que ainda vão vencer ({formatCurrency(result.pendingBills)}), dividido pelos{' '}
            {result.daysLeft} {result.daysLeft === 1 ? 'dia que falta' : 'dias que faltam'}, contando
            hoje. Uso só o que entrou no mês, para a sua reserva não parecer dinheiro livre.
          </p>
        )}
      </div>

      {/* Os três números que explicam o valor do dia, separados por linhas finas */}
      {!monthInRed && (
        <dl className="grid grid-cols-3 border-t border-panel-border">
          {[
            ['Por dia', formatCurrency(result.perDay)],
            ['Saiu hoje', formatCurrency(result.spentToday)],
            ['Faltam', `${result.daysLeft} ${result.daysLeft === 1 ? 'dia' : 'dias'}`],
          ].map(([term, value], i) => (
            <div key={term} className={`px-3.5 py-3 md:px-5 ${i < 2 ? 'border-r border-panel-border' : ''}`}>
              <dt className="text-[11px] text-muted mb-0.5">{term}</dt>
              <dd className="money num text-[14px] md:text-[15px] text-text truncate">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {actions}
    </section>
  );
}

export default AllowanceCard;
