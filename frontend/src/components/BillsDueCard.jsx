import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Check, ChevronRight } from 'lucide-react';
import { getBills } from '../services/bills';
import { BILL_TONE, dueLabel, billsNeedingAttention } from '../lib/bills';
import { formatCurrency } from '../lib/format';
import { payWithUndo } from './billActions';
import { Skeleton } from './Skeleton';

// Cartão do painel: contas atrasadas, de hoje e dos próximos 7 dias
function BillsDueCard({ refreshKey, onChange }) {
  const [overview, setOverview] = useState(null);
  const [failed, setFailed] = useState(false);
  const [paying, setPaying] = useState(null);

  useEffect(() => {
    let ignore = false;
    getBills()
      .then((data) => !ignore && setOverview(data))
      .catch(() => !ignore && setFailed(true));
    return () => {
      ignore = true;
    };
  }, [refreshKey]);

  if (failed) return null;

  const due = billsNeedingAttention(overview?.items);
  const totals = overview?.totals;

  async function handlePay(item) {
    setPaying(item.id);
    await payWithUndo(item, onChange);
    setPaying(null);
  }

  return (
    <section className="bg-panel border border-panel-border rounded-[18px] backdrop-blur-xl p-5 md:p-[22px_24px] flex flex-col min-w-0">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold flex items-center gap-2">
            <CalendarClock size={14} className="text-accent" aria-hidden="true" />
            Vence esta semana
          </h2>
          {totals && totals.monthCount > 0 && (
            <p className="text-[11px] text-muted mt-0.5">
              {totals.paidCount} de {totals.monthCount} contas do mês pagas ·{' '}
              <span className="money">{formatCurrency(totals.pendingTotal)}</span> em aberto
            </p>
          )}
        </div>
        <Link
          to="/planning#contas"
          className="text-[11.5px] text-muted hover:text-text flex items-center gap-0.5 shrink-0"
        >
          Contas <ChevronRight size={13} />
        </Link>
      </div>

      {!overview ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : overview.items.length === 0 ? (
        <div className="flex flex-col gap-3">
          <p className="text-muted text-[12.5px]">
            Cadastre aluguel, internet e assinaturas para ser avisado antes de vencer.
          </p>
          <Link
            to="/planning#contas"
            className="self-start bg-panel-strong border border-panel-border px-3.5 py-2 rounded-[10px] text-[12px] font-medium hover:border-accent/40 transition"
          >
            Cadastrar contas fixas
          </Link>
        </div>
      ) : due.length === 0 ? (
        <p className="text-muted text-[12.5px] flex items-center gap-2">
          <Check size={14} className="text-pos" aria-hidden="true" />
          Nada vence nos próximos 7 dias.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-panel-border -my-2">
          {due.map((item) => (
            <li key={item.id} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-medium truncate">{item.description}</p>
                <span className={`inline-block mt-1 text-[10.5px] px-1.5 py-0.5 rounded-md border ${BILL_TONE[item.status]}`}>
                  {dueLabel(item)}
                </span>
              </div>
              <span className="money num text-[12.5px] shrink-0">{formatCurrency(item.amount)}</span>
              <button
                type="button"
                onClick={() => handlePay(item)}
                disabled={paying === item.id}
                className="shrink-0 text-[11.5px] font-medium px-2.5 py-1.5 rounded-lg border border-panel-border hover:border-pos/50 hover:text-pos transition disabled:opacity-50"
              >
                Paguei
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default BillsDueCard;
