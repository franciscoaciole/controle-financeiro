import { useState } from 'react';
import { Plus, ChevronDown } from 'lucide-react';
import { dailyAllowance } from '../lib/dailyAllowance';
import { formatCurrency } from '../lib/format';
import { todayLocal } from '../lib/dates';
import { amountSizeClass } from '../lib/quickAdd';

const TONE = {
  ok: { text: 'text-lime', bar: 'bg-pos' },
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
// pendingBills: total das contas fixas que ainda vão vencer (null enquanto carrega)
// cycle: ciclo do pagamento (lib/payCycle.js) ou null para contar pelo mês.
// nextPay: "ter, 5 de jan" ou "amanhã". saved: guardado na meta neste período.
function AllowanceCard({ transactions, pendingBills, onAddIncome, cycle = null, nextPay = '', saved = 0 }) {
  const [showHow, setShowHow] = useState(false);

  if (pendingBills === null) {
    return (
      <div
        className="bg-[#111115] border border-panel-border rounded-[14px] min-h-[220px] animate-pulse"
        aria-busy="true"
        aria-label="Calculando quanto você pode gastar hoje"
      />
    );
  }

  const today = todayLocal();
  const byCycle = Boolean(cycle && cycle.mode !== 'MONTH');
  const result = dailyAllowance({ transactions, pendingBills, today, cycle: byCycle ? cycle : null, saved });
  const monthLabel = new Date().toLocaleDateString('pt-BR', { month: 'long' });
  // Como a tela chama o período: "o mês" ou "até o pagamento"
  const period = byCycle ? 'até o pagamento' : `de ${monthLabel}`;

  const label = (
    <p id="allowance-title" className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted mb-3.5">
      Pode gastar hoje
    </p>
  );

  // Sem receita no período, zero assustaria: pede a receita.
  // No dia do pagamento, a pergunta é se o salário já entrou.
  if (result.status === 'no-income' || result.status === 'payday') {
    const payday = result.status === 'payday';
    return (
      <section
        aria-labelledby="allowance-title"
        className="bg-[#111115] border border-panel-border rounded-[14px] overflow-hidden"
      >
        <div className="p-5 md:p-[24px_26px]">
          {label}
          <p className="font-display text-[24px] md:text-[28px] font-medium tracking-tight leading-tight">
            {payday ? 'Seu pagamento cai hoje. Já entrou?' : byCycle ? 'Quanto entrou neste pagamento?' : `Quanto entrou em ${monthLabel}?`}
          </p>
          <p className="text-muted text-[13px] mt-2 max-w-[420px]">
            {byCycle
              ? `Lance o que entrou e eu divido por dia até o próximo pagamento (${nextPay}).`
              : 'Lance sua receita do mês e eu calculo quanto dá para gastar por dia até o fim do mês.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddIncome}
          className="w-full min-h-[52px] border-t border-panel-border bg-lime text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:opacity-85"
        >
          <Plus size={17} aria-hidden="true" />
          {byCycle ? 'Lançar o que entrou' : 'Lançar receita do mês'}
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
    detail = `As saídas e contas ${period} já passam das receitas em ${formatCurrency(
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
      className="bg-[#111115] border border-panel-border rounded-[14px] overflow-hidden"
    >
      <div className="p-5 md:p-[24px_26px]">
        {label}

        {monthInRed ? (
          <p className="value-pop font-display text-[30px] md:text-[36px] font-medium tracking-tight leading-none text-neg" aria-live="polite">
            {byCycle ? 'No vermelho até o pagamento' : 'Mês no vermelho'}
          </p>
        ) : (
          <p
            key={result.leftToday}
            className={`value-pop money num font-medium tracking-[-0.04em] leading-[0.95] ${tone.text}`}
            aria-live="polite"
          >
            <span className="text-[20px] md:text-[22px] tracking-normal align-top mr-1 text-muted">R$</span>
            {/* Valor longo encolhe para caber no celular (ver amountSizeClass) */}
            <span className={`whitespace-nowrap ${amountOnly(big).length > 9 ? amountSizeClass(amountOnly(big)) : 'text-[52px] md:text-[60px]'}`}>
              {amountOnly(big)}
            </span>
          </p>
        )}

        {!monthInRed && (
          <p className="text-muted text-[13.5px] mt-3 money">
            {/* Sem gasto hoje o número grande já é o valor do dia: não repete */}
            {result.spentToday > 0 ? `de ${formatCurrency(result.perDay)} por dia · ` : ''}
            {byCycle
              ? result.daysLeft === 1
                ? 'pagamento amanhã'
                : `faltam ${result.daysLeft} dias até o pagamento (${nextPay})`
              : result.daysLeft === 1
                ? 'último dia do mês'
                : `faltam ${result.daysLeft} dias no mês`}
          </p>
        )}

        {detail && <p className="text-muted text-[13px] mt-2 max-w-[460px] money">{detail}</p>}

        {!monthInRed && (
          <div className="mt-5">
            <div className="flex gap-[3px]" aria-hidden="true">
              {Array.from({ length: SEGMENTS }, (_, i) => (
                <span
                  key={i}
                  className={`h-1 flex-1 transition-colors duration-500 ${i < usedSegments ? tone.bar : 'bg-white/[0.07]'}`}
                />
              ))}
            </div>
            {/* A barra sozinha não diz o que mede: a legenda dá a conta em reais */}
            <p className="flex justify-between gap-3 text-[11.5px] text-muted mt-2 money">
              {result.spentToday > 0 ? (
                <>
                  <span>Gasto hoje: {formatCurrency(result.spentToday)}</span>
                  <span>{Math.round(usedShare * 100)}% do dia</span>
                </>
              ) : (
                <span>Nada gasto hoje</span>
              )}
            </p>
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
            {byCycle ? 'O que entrou desde o último pagamento' : `Receitas de ${monthLabel}`} (
            {formatCurrency(result.income)}), menos o que já saiu
            {result.saved > 0 ? `, o que você guardou na meta (${formatCurrency(result.saved)})` : ''} e as contas
            fixas que vencem {byCycle ? 'antes do próximo pagamento' : 'até o fim do mês'} (
            {formatCurrency(result.pendingBills)}), dividido pelos {result.daysLeft}{' '}
            {result.daysLeft === 1 ? 'dia que falta' : 'dias que faltam'}, contando hoje.{' '}
            {byCycle
              ? 'Salário que entra até 3 dias antes do pagamento já conta para o próximo período.'
              : 'Uso só o que entrou no mês, para a sua reserva não parecer dinheiro livre.'}
          </p>
        )}
      </div>

    </section>
  );
}

export default AllowanceCard;
