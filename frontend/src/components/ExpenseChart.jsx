import { useState } from 'react';
import { AreaChart, Area, XAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { formatCurrency } from '../lib/format';
import { t, msg, locale } from '../i18n/idioma';

// label e text marcados com msg: traduzidos com t(...) ao desenhar
const PERIODS = [
  { key: '1M', label: '1M', months: 1, text: msg('no último mês') },
  { key: '3M', label: '3M', months: 3, text: msg('nos últimos 3 meses') },
  { key: '6M', label: '6M', months: 6, text: msg('nos últimos 6 meses') },
  { key: '1A', label: msg('1A'), months: 12, text: msg('no último ano') },
];

// "2026-12-16" -> "16/12" (em inglês "12/16")
function shortDate(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit', timeZone: 'UTC' });
}

// Data de corte (AAAA-MM-DD) pelo relógio local, N meses atrás
function cutoffDate(months) {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

// Tooltip do gráfico: dia por extenso, saldo e o que entrou e saiu no dia
function DayTooltip({ active, payload, dayTotals }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  const totals = dayTotals?.[point.date];
  const [y, m, d] = point.date.split('-').map(Number);
  const label = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(locale(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });

  return (
    <div className="bg-[#15151b]/95 backdrop-blur-xl border border-white/10 rounded-[10px] px-3 py-2.5 text-[12px] min-w-[160px] shadow-lg">
      <p className="text-muted text-[11px] mb-1.5 first-letter:uppercase">{label}</p>
      <div className="flex justify-between gap-4">
        <span className="text-[#D9D8D3]">{t('Saldo')}</span>
        <span className="money num font-semibold">{formatCurrency(point.balance)}</span>
      </div>
      {totals?.income > 0 && (
        <div className="flex justify-between gap-4 mt-1">
          <span className="text-muted">{t('Entrou')}</span>
          <span className="money num text-pos">+{formatCurrency(totals.income)}</span>
        </div>
      )}
      {totals?.expense > 0 && (
        <div className="flex justify-between gap-4 mt-1">
          <span className="text-muted">{t('Saiu')}</span>
          <span className="money num">-{formatCurrency(totals.expense)}</span>
        </div>
      )}
    </div>
  );
}

function ExpenseChart({ data, dayTotals }) {
  const [period, setPeriod] = useState('3M');

  const current = PERIODS.find((p) => p.key === period);
  const cutoff = cutoffDate(current.months);

  // As datas vêm como AAAA-MM-DD e já ordenadas, então a comparação de texto funciona
  const inRange = data.filter((item) => item.date >= cutoff);
  const before = data.filter((item) => item.date < cutoff);

  // Saldo no começo da janela = último saldo antes dela (ou 0 se não houver)
  const baseline = before.length ? before[before.length - 1].balance : 0;
  const last = inRange.length ? inRange[inRange.length - 1].balance : baseline;
  const change = last - baseline;

  const formattedData = inRange.map((item) => ({
    ...item,
    displayDate: shortDate(item.date),
  }));

  return (
    <div className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-6 min-w-0 flex flex-1 flex-col min-h-[300px]">
      <div className="flex flex-wrap items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-[13px] font-semibold">{t('Evolução do saldo')}</p>
          <p className="text-[11px] text-muted mt-0.5">
            {t('Variação {periodo}:', { periodo: t(current.text) })}{' '}
            <span className={`money num font-medium ${change >= 0 ? 'text-pos' : 'text-neg'}`}>
              {change >= 0 ? '+' : '-'}
              {formatCurrency(Math.abs(change))}
            </span>
          </p>
        </div>

        <div className="flex gap-1.5">
          {PERIODS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => setPeriod(p.key)}
              aria-pressed={period === p.key}
              className={`text-[11.5px] md:text-[10.5px] px-3 py-1.5 md:px-2.5 md:py-1 rounded-full transition ${
                period === p.key
                  ? 'bg-panel-strong text-text'
                  : 'text-muted hover:text-text'
              }`}
            >
              {t(p.label)}
            </button>
          ))}
        </div>
      </div>

      {formattedData.length < 2 ? (
        <p className="text-muted text-[12.5px] py-10 text-center">
          {t('Poucas movimentações {periodo} para desenhar o gráfico.', { periodo: t(current.text) })}
        </p>
      ) : (
        // Altura fixa: com height="100%" dentro de um flex-1 sem altura definida o
        // ResponsiveContainer media 0 e o gráfico sumia
        <div className="h-[240px] w-full min-w-0">
          <ResponsiveContainer width="100%" height={240}>
            <AreaChart data={formattedData} margin={{ top: 16, right: 4, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="colorBalance" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#EDEAE0" stopOpacity={0.2} />
                  <stop offset="95%" stopColor="#EDEAE0" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.06)" vertical={false} />
              <XAxis
                dataKey="displayDate"
                stroke="#59585F"
                fontSize={10.5}
                tickLine={false}
                axisLine={false}
                interval="preserveStartEnd"
                minTickGap={28}
              />
              <Tooltip
                content={<DayTooltip dayTotals={dayTotals} />}
                cursor={{ stroke: 'rgba(237,234,224,0.25)', strokeDasharray: '3 3' }}
              />
              <Area
                type="monotone"
                dataKey="balance"
                stroke="#EDEAE0"
                strokeWidth={2}
                fill="url(#colorBalance)"
                activeDot={{ r: 4, fill: '#EDEAE0', stroke: '#08080C', strokeWidth: 2 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

export default ExpenseChart;
