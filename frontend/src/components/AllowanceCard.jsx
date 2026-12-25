import { useState } from 'react';
import { Plus, ChevronDown } from 'lucide-react';
import { dailyAllowance } from '../lib/dailyAllowance';
import { formatCurrency } from '../lib/format';
import { todayLocal } from '../lib/dates';
import { amountSizeClass } from '../lib/quickAdd';
import { t, locale } from '../i18n/idioma';

const TONE = {
  ok: { text: 'text-lime', bar: 'bg-pos' },
  warning: { text: 'text-warn', bar: 'bg-warn' },
  over: { text: 'text-neg', bar: 'bg-neg' },
};

// Barra em 10 blocos: cada bloco é um décimo do valor do dia já gasto
const SEGMENTS = 10;

// "R$ 1.234,56" -> "1.234,56": o "R$" vai menor, ao lado, para o número mandar na tela.
// Em espanhol o símbolo vem depois ("1.234,56 R$"), então tira de qualquer ponta.
function amountOnly(value) {
  return formatCurrency(value).replace(/\s*(R\$|BRL)\s*/, '');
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
        aria-label={t('Calculando quanto você pode gastar hoje')}
      />
    );
  }

  const today = todayLocal();
  const byCycle = Boolean(cycle && cycle.mode !== 'MONTH');
  const result = dailyAllowance({ transactions, pendingBills, today, cycle: byCycle ? cycle : null, saved });
  const monthLabel = new Date().toLocaleDateString(locale(), { month: 'long' });

  const label = (
    <p id="allowance-title" className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted mb-3.5">
      {t('Pode gastar hoje')}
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
            {payday
              ? t('Seu pagamento cai hoje. Já entrou?')
              : byCycle
                ? t('Quanto entrou neste pagamento?')
                : t('Quanto entrou em {mes}?', { mes: monthLabel })}
          </p>
          <p className="text-muted text-[13px] mt-2 max-w-[420px]">
            {byCycle
              ? t('Lance o que entrou e eu divido por dia até o próximo pagamento ({data}).', { data: nextPay })
              : t('Lance sua receita do mês e eu calculo quanto dá para gastar por dia até o fim do mês.')}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddIncome}
          className="w-full min-h-[52px] border-t border-panel-border bg-lime text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:opacity-85"
        >
          <Plus size={17} aria-hidden="true" />
          {byCycle ? t('Lançar o que entrou') : t('Lançar receita do mês')}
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
    const valor = formatCurrency(-result.monthLeft);
    detail = byCycle
      ? t('As saídas e contas até o pagamento já passam das receitas em {valor}. Segure o que der até entrar mais dinheiro.', { valor })
      : t('As saídas e contas de {mes} já passam das receitas em {valor}. Segure o que der até entrar mais dinheiro.', {
          mes: monthLabel,
          valor,
        });
  } else if (result.leftToday < 0) {
    detail = t('Você passou {valor} do valor de hoje. Amanhã o valor por dia se ajusta.', { valor: formatCurrency(-result.leftToday) });
  } else if (result.status === 'warning') {
    detail = t('Quase no limite de hoje.');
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
            {byCycle ? t('No vermelho até o pagamento') : t('Mês no vermelho')}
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
            {result.spentToday > 0 ? `${t('de {valor} por dia', { valor: formatCurrency(result.perDay) })} · ` : ''}
            {byCycle
              ? result.daysLeft === 1
                ? t('pagamento amanhã')
                : t('faltam {dias} dias até o pagamento ({data})', { dias: result.daysLeft, data: nextPay })
              : result.daysLeft === 1
                ? t('último dia do mês')
                : t('faltam {dias} dias no mês', { dias: result.daysLeft })}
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
                  <span>{t('Gasto hoje: {valor}', { valor: formatCurrency(result.spentToday) })}</span>
                  <span>{t('{pct}% do dia', { pct: Math.round(usedShare * 100) })}</span>
                </>
              ) : (
                <span>{t('Nada gasto hoje')}</span>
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
          {t('Como eu calculo')}
          <ChevronDown size={14} aria-hidden="true" className={`transition ${showHow ? 'rotate-180' : ''}`} />
        </button>
        {showHow && (
          <p className="text-[12.5px] text-muted mt-3 max-w-[520px] money">
            {/* Frases inteiras (a ordem das palavras muda de um idioma para outro) */}
            {[
              byCycle
                ? t('O que entrou desde o último pagamento ({receitas}), menos o que já saiu e as contas fixas que vencem antes do próximo pagamento ({contas}).', {
                    receitas: formatCurrency(result.income),
                    contas: formatCurrency(result.pendingBills),
                  })
                : t('Receitas de {mes} ({receitas}), menos o que já saiu e as contas fixas que vencem até o fim do mês ({contas}).', {
                    mes: monthLabel,
                    receitas: formatCurrency(result.income),
                    contas: formatCurrency(result.pendingBills),
                  }),
              result.saved > 0 ? t('Também desconto o que você guardou na meta ({guardado}).', { guardado: formatCurrency(result.saved) }) : '',
              result.daysLeft === 1
                ? t('Tudo dividido pelo dia que falta, contando hoje.')
                : t('Tudo dividido pelos {dias} dias que faltam, contando hoje.', { dias: result.daysLeft }),
              byCycle
                ? t('Salário que entra até 3 dias antes do pagamento já conta para o próximo período.')
                : t('Uso só o que entrou no mês, para a sua reserva não parecer dinheiro livre.'),
            ]
              .filter(Boolean)
              .join(' ')}
          </p>
        )}
      </div>

    </section>
  );
}

export default AllowanceCard;
