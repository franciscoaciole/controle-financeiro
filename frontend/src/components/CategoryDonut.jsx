import { Link, useNavigate } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { formatCurrency } from '../lib/format';
import { t } from '../i18n/idioma';

// Tons da própria paleta, do mais claro (maior gasto) ao mais escuro, com degraus
// grandes de luminosidade pra dar pra separar sem trazer cores novas: no Finan+ a cor
// fica reservada pra estado (passou do limite, perto do limite) e pro destaque lima.
const PALETTE = ['#EDEAE0', '#B8B6AC', '#87868F', '#5F5E66', '#3F3E45'];
const MAX_SLICES = 4; // o resto vira "Outros", então a soma da legenda bate com o total

// Cada categoria do donut leva à tela de Transações já filtrada por ela e pelo mês
function linkFor(categoryId, monthKey) {
  const params = new URLSearchParams({ category: categoryId });
  if (monthKey) params.set('month', monthKey);
  return `/transactions?${params}`;
}

function CategoryDonut({ transactions, periodLabel, monthKey }) {
  const navigate = useNavigate();
  const expenses = transactions.filter((t) => t.category.type === 'EXPENSE');
  const totalExpense = expenses.reduce((sum, t) => sum + Number(t.amount), 0);

  // Agrupa pelo id (duas categorias podem ter o mesmo nome)
  const byCategory = {};
  for (const t of expenses) {
    const { id, name } = t.category;
    byCategory[id] ??= { id, name, value: 0 };
    byCategory[id].value += Number(t.amount);
  }

  const sorted = Object.values(byCategory).sort((a, b) => b.value - a.value);
  const grouped = sorted.length > MAX_SLICES + 1 ? sorted.slice(0, MAX_SLICES) : sorted;
  if (grouped.length < sorted.length) {
    const rest = sorted.slice(MAX_SLICES);
    grouped.push({
      id: null,
      name: t('Outros'),
      count: rest.length,
      value: rest.reduce((sum, item) => sum + item.value, 0),
    });
  }

  const items = grouped.map((item, i) => ({
    ...item,
    pct: totalExpense > 0 ? (item.value / totalExpense) * 100 : 0,
    color: PALETTE[i % PALETTE.length],
  }));

  // Um respiro entre as fatias deixa cada uma visível mesmo com tons parecidos
  const circumference = 2 * Math.PI * 50;
  const gap = items.length > 1 ? 2 : 0;
  const segments = items.map((item, i) => {
    const full = (item.pct / 100) * circumference;
    const before = items
      .slice(0, i)
      .reduce((sum, prev) => sum + (prev.pct / 100) * circumference, 0);
    return { ...item, length: Math.max(full - gap, 0.5), offset: -before };
  });

  const topItem = items[0];
  // O valor fica num span à parte (some quando a pessoa esconde os valores)
  const [beforeTotal, afterTotal] = t('{valor} em {periodo}', { periodo: periodLabel }).split('{valor}');

  return (
    <div className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[22px_24px] flex flex-col min-w-0">
      <p className="text-[13px] font-semibold mb-0.5">{t('Gastos por categoria')}</p>
      <p className="text-[11px] text-muted mb-[18px]">
        {beforeTotal}
        <span className="money">{formatCurrency(totalExpense)}</span>
        {afterTotal}
      </p>

      {items.length === 0 ? (
        <p className="text-muted text-sm">{t('Nenhuma despesa em {periodo}.', { periodo: periodLabel })}</p>
      ) : (
        <div className="flex items-center gap-4 sm:gap-5 flex-1">
          <div className="relative w-[104px] h-[104px] flex-shrink-0">
            {/* Os segmentos também levam à lista; o teclado usa a legenda ao lado */}
            <svg width="104" height="104" viewBox="0 0 120 120" className="-rotate-90" aria-hidden="true">
              <circle cx="60" cy="60" r="50" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="14" />
              {segments.map((seg) => (
                <circle
                  key={seg.id ?? 'outros'}
                  cx="60"
                  cy="60"
                  r="50"
                  fill="none"
                  stroke={seg.color}
                  strokeWidth="14"
                  strokeDasharray={`${seg.length} ${circumference}`}
                  strokeDashoffset={seg.offset}
                  className={seg.id ? 'cursor-pointer transition-opacity hover:opacity-80' : undefined}
                  onClick={seg.id ? () => navigate(linkFor(seg.id, monthKey)) : undefined}
                >
                  <title>{seg.name}</title>
                </circle>
              ))}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <span className="num text-sm font-semibold">{topItem?.pct.toFixed(0)}%</span>
              <span className="text-[10px] text-[#B8B6AC] mt-0.5 max-w-[64px] truncate">{topItem?.name}</span>
            </div>
          </div>

          <ul className="flex-1 min-w-0 flex flex-col gap-1">
            {items.map((item) => {
              const row = (
                <>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-[8px] h-[8px] rounded-full flex-shrink-0"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[#D9D8D3] truncate">
                      {item.name}
                      {item.count ? <span className="text-muted"> ({item.count})</span> : null}
                    </span>
                    {item.id && (
                      <ChevronRight
                        size={12}
                        aria-hidden="true"
                        className="ml-auto text-muted opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity"
                      />
                    )}
                  </div>
                  <div className="num flex items-center justify-between gap-2 pl-[16px] text-[10.5px]">
                    <span className="money text-muted">{formatCurrency(item.value)}</span>
                    <span className="text-[#B8B6AC]">{item.pct.toFixed(0)}%</span>
                  </div>
                </>
              );
              return (
                <li key={item.id ?? 'outros'}>
                  {item.id ? (
                    <Link
                      to={linkFor(item.id, monthKey)}
                      className="group block min-w-0 text-[11.5px] rounded-lg px-2 py-1 -mx-2 hover:bg-panel-strong transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className="block min-w-0 text-[11.5px] px-2 py-1 -mx-2">{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

export default CategoryDonut;
