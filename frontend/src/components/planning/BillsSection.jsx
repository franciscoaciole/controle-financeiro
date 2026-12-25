import { useEffect, useState } from 'react';
import { CalendarClock, Check, Plus, Undo2 } from 'lucide-react';
import { getCategories } from '../../services/categories';
import { getBills, createBill, updateBill, deleteBill, unpayBill } from '../../services/bills';
import { BILL_TONE, dueLabel } from '../../lib/bills';
import { formatCurrency } from '../../lib/format';
import { showToast, getErrorMessage } from '../../lib/toast';
import BillModal from '../BillModal';
import { payWithUndo } from '../billActions';
import { Skeleton } from '../Skeleton';
import SectionHeader from './SectionHeader';
import { t } from '../../i18n/idioma';

function BillsSection({ compact = false } = {}) {
  const [overview, setOverview] = useState(null);
  const [categories, setCategories] = useState([]);
  const [modal, setModal] = useState(null); // { bill } ou { bill: null } para nova
  const [busy, setBusy] = useState(null);

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  useEffect(() => {
    let ignore = false;

    async function load() {
      try {
        const [cats, data] = await Promise.all([getCategories(), getBills()]);
        if (ignore) return;
        setCategories(cats);
        setOverview(data);
      } catch (error) {
        if (ignore) return;
        showToast(getErrorMessage(error, t('Não foi possível carregar as contas fixas.')));
        setOverview({ items: [], totals: null });
      }
    }

    load();
    return () => {
      ignore = true;
    };
  }, [reloadKey]);

  async function handleSave(data) {
    try {
      if (modal.bill) await updateBill(modal.bill.id, data);
      else await createBill(data);
      setModal(null);
      showToast(modal.bill ? t('Conta atualizada.') : t('Conta fixa cadastrada.'), 'success');
      reload();
    } catch (error) {
      showToast(getErrorMessage(error, t('Não foi possível salvar a conta.')));
    }
  }

  async function handleDelete(bill) {
    try {
      await deleteBill(bill.id);
      setModal(null);
      showToast(t('Conta apagada. Os pagamentos já lançados continuam nas transações.'), 'success');
      reload();
    } catch (error) {
      showToast(getErrorMessage(error, t('Não foi possível apagar a conta.')));
    }
  }

  async function handlePay(item) {
    setBusy(item.id);
    await payWithUndo(item, reload);
    setBusy(null);
  }

  async function handleUnpay(item) {
    setBusy(item.id);
    try {
      await unpayBill(item.id, overview.today.slice(0, 7));
      showToast(t('Pagamento desfeito. A transação foi apagada.'), 'success');
      reload();
    } catch (error) {
      showToast(getErrorMessage(error, t('Não foi possível desfazer o pagamento.')));
    } finally {
      setBusy(null);
    }
  }

  const totals = overview?.totals;
  const items = overview?.items || [];
  // O valor em aberto fica num span à parte (cor e esconder valores)
  const [beforeOpen, afterOpen] = totals
    ? t('{pagas} de {total} pagas · {valor} em aberto', { pagas: totals.paidCount, total: totals.monthCount }).split('{valor}')
    : ['', ''];

  return (
    <section aria-labelledby="contas" className="md:bg-panel md:border md:border-panel-border md:rounded-[18px] md:backdrop-blur-xl md:p-[24px_28px] scroll-mt-6">
      <SectionHeader
        compact={compact}
        id="contas"
        icon={CalendarClock}
        title={t('Contas fixas')}
        description={t('Aluguel, internet, assinaturas. Você vê o que vence na semana e, ao marcar como paga, a despesa entra sozinha nas transações.')}
      >
        <button
          type="button"
          onClick={() => setModal({ bill: null })}
          className="min-h-11 flex items-center gap-1.5 bg-accent text-bg rounded-[10px] px-3.5 text-[12px] font-semibold hover:opacity-90 transition"
        >
          <Plus size={14} aria-hidden="true" /> {t('Nova conta')}
        </button>
      </SectionHeader>

      {compact && totals && totals.monthCount > 0 && (
        <p className="text-[13.5px] text-muted mb-3">
          {beforeOpen}
          <span className={`money num ${totals.overdueCount > 0 ? 'text-neg' : 'text-text'}`}>
            {formatCurrency(totals.pendingTotal)}
          </span>
          {afterOpen}
        </p>
      )}

      {!compact && totals && totals.monthCount > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-5">
          {[
            [t('No mês'), totals.monthTotal, 'text-text'],
            [t('Pago'), totals.paidTotal, 'text-pos'],
            [t('Em aberto'), totals.pendingTotal, totals.overdueCount > 0 ? 'text-neg' : 'text-warn'],
          ].map(([label, value, tone]) => (
            <div key={label} className="bg-panel-strong border border-panel-border rounded-xl px-3.5 py-3 min-w-0">
              <p className="text-[11px] text-muted">{label}</p>
              <p className={`money num text-[15px] font-semibold truncate ${tone}`}>{formatCurrency(value)}</p>
            </div>
          ))}
        </div>
      )}

      {!overview ? (
        <div className="flex flex-col gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-12 w-full" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="text-muted text-[12.5px]">
          {t('Nenhuma conta fixa ainda. Cadastre a primeira e o painel passa a avisar quando ela estiver para vencer.')}
        </p>
      ) : (
        <ul className="flex flex-col">
          {items.map((item) => {
            const paid = item.paidThisMonth && item.countsThisMonth;
            return (
              <li key={item.id} className="flex items-center gap-3 py-3 border-t border-panel-border first:border-t-0">
                <button
                  type="button"
                  onClick={() => setModal({ bill: item })}
                  className="min-w-0 flex-1 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-lg"
                >
                  <p className={`text-[13px] font-medium truncate ${item.active ? '' : 'text-muted'}`}>{item.description}</p>
                  {/* Paga: uma linha curta. Em aberto: quando vence, que é o que importa agora */}
                  {paid ? (
                    <p className="text-[11px] text-pos mt-0.5 flex items-center gap-1">
                      <Check size={11} aria-hidden="true" /> {t('Paga · volta dia {dia}', { dia: item.dueDay })}
                    </p>
                  ) : (
                    <p className="text-[11px] text-muted mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span>{t('Todo dia {dia}', { dia: item.dueDay })}</span>
                      {item.category && <span>· {item.category.name}</span>}
                      <span className={`text-[10.5px] px-1.5 py-0.5 rounded-md border ${BILL_TONE[item.status]}`}>
                        {dueLabel(item)}
                      </span>
                    </p>
                  )}
                </button>
                <span className={`money num text-[13px] shrink-0 ${paid ? 'text-muted' : ''}`}>{formatCurrency(item.amount)}</span>
                {item.active &&
                  (paid ? (
                    <button
                      type="button"
                      onClick={() => handleUnpay(item)}
                      disabled={busy === item.id}
                      aria-label={t('Desfazer o pagamento de {nome}', { nome: item.description })}
                      title={t('Desfazer pagamento')}
                      className="shrink-0 h-11 w-[72px] inline-flex items-center justify-center text-muted hover:text-text rounded-lg transition disabled:opacity-50"
                    >
                      <Undo2 size={16} aria-hidden="true" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handlePay(item)}
                      disabled={busy === item.id}
                      aria-label={t('Marcar {nome} como paga', { nome: item.description })}
                      className="shrink-0 min-h-11 w-[72px] text-[11.5px] font-medium rounded-lg border border-panel-border hover:border-pos/50 hover:text-pos transition disabled:opacity-50"
                    >
                      {t('Paguei')}
                    </button>
                  ))}
              </li>
            );
          })}
        </ul>
      )}

      <BillModal
        isOpen={!!modal}
        bill={modal?.bill}
        categories={categories}
        bills={items}
        onClose={() => setModal(null)}
        onSave={handleSave}
        onDelete={handleDelete}
      />
    </section>
  );
}

export default BillsSection;
