import { useState } from 'react';
import { Check } from 'lucide-react';
import Modal from './Modal';
import AmountPad from './inputs/AmountPad';
import ChoiceGrid from './inputs/ChoiceGrid';
import DayGrid from './inputs/DayGrid';
import EditRow from './inputs/EditRow';
import SpokenText from './inputs/SpokenText';
import Switch from './inputs/Switch';
import { suggestCategory } from '../lib/categorySuggestion';
import { formatCurrency } from '../lib/format';
import { amountFromText, textFromAmount } from '../lib/quickAdd';
import { billPresets } from '../lib/tapInputs';
import { t } from '../i18n/idioma';

// Cadastro e edição de conta fixa (aluguel, internet, assinatura)
function BillModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <BillForm key={props.bill?.id ?? 'new'} {...props} />;
}

// Sem digitar, numa ordem guiada: nome (pronto ou falado) -> valor no teclado do app
// -> dia na grade do mês. Cada passo concluído abre o próximo; na edição tudo
// começa fechado e a pessoa abre só o que quer mudar.
function BillForm({ bill, bills = [], categories, onClose, onSave, onDelete }) {
  const expenseCategories = categories.filter((c) => c.type === 'EXPENSE');
  const [description, setDescription] = useState(bill?.description ?? '');
  const [amountText, setAmountText] = useState(bill ? textFromAmount(bill.amount) : '');
  const [dueDay, setDueDay] = useState(bill?.dueDay ?? null);
  const [categoryId, setCategoryId] = useState(
    bill?.category?.id ?? expenseCategories.find((c) => c.name === 'Moradia' || c.name === t('Moradia'))?.id ?? expenseCategories[0]?.id ?? '',
  );
  const [categoryTouched, setCategoryTouched] = useState(Boolean(bill));
  const [active, setActive] = useState(bill?.active ?? true);
  const [open, setOpen] = useState(bill ? null : 'description');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const amount = amountFromText(amountText);
  const category = expenseCategories.find((c) => c.id === categoryId);
  const presets = billPresets(bills.filter((b) => b.id !== bill?.id));
  const ready = Boolean(description.trim()) && amount > 0 && Boolean(dueDay) && Boolean(category);
  const missing = !description.trim()
    ? t('Falta o nome')
    : !(amount > 0)
      ? t('Falta o valor')
      : !dueDay
        ? t('Falta o dia')
        : !category
          ? t('Falta a categoria')
          : '';

  function toggle(row) {
    setOpen((current) => (current === row ? null : row));
  }

  // Próximo passo que ainda falta (só no cadastro novo)
  function next(after) {
    if (bill) return setOpen(null);
    const order = ['description', 'amount', 'day'];
    const done = { description: Boolean(description.trim()), amount: amount > 0, day: Boolean(dueDay) };
    const rest = order.slice(order.indexOf(after) + 1).find((row) => !done[row]);
    setOpen(rest || null);
  }

  function changeDescription(text) {
    setDescription(text);
    // "Internet" já leva para Moradia, "Netflix" para Assinaturas
    if (!categoryTouched) {
      const suggested = suggestCategory(text, expenseCategories);
      if (suggested) setCategoryId(suggested);
    }
    if (text && !bill) {
      const done = { amount: amount > 0, day: Boolean(dueDay) };
      setOpen(!done.amount ? 'amount' : !done.day ? 'day' : null);
    }
  }

  async function run(action) {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await action();
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    if (!ready) return;
    const data = { description: description.trim(), amount, dueDay, categoryId };
    if (bill) data.active = active;
    run(() => onSave(data));
  }

  return (
    <Modal
      title={bill ? t('Editar conta fixa') : t('Nova conta fixa')}
      onClose={onClose}
      variant="sheet"
      className="max-w-md px-5 pt-5 sm:p-6"
      headerClassName="mb-4"
    >
      <form onSubmit={handleSubmit}>
        <div className="border-t border-panel-border">
          <EditRow
            label={t('Conta fixa')}
            value={description}
            placeholder={t('Escolher')}
            missing
            open={open === 'description'}
            onToggle={() => toggle('description')}
          >
            <SpokenText
              label={t('Nome da conta')}
              value={description}
              onChange={changeDescription}
              suggestions={presets}
              speakHint={t('Fale o nome, como “Faculdade”')}
            />
          </EditRow>

          <EditRow
            label={t('Valor')}
            value={amount > 0 ? formatCurrency(amount) : ''}
            placeholder={t('Tocar para pôr')}
            missing
            open={open === 'amount'}
            onToggle={() => toggle('amount')}
          >
            <AmountPad value={amountText} onChange={setAmountText} size="small" onEnter={() => amount > 0 && next('amount')} />
            <button
              type="button"
              onClick={() => next('amount')}
              disabled={amount <= 0}
              className="mt-3 h-12 w-full rounded-[12px] border border-panel-border text-[13px] font-semibold transition hover:border-accent/50 disabled:opacity-40"
            >
              OK
            </button>
          </EditRow>

          <EditRow
            label={t('Vence todo dia')}
            value={dueDay ? String(dueDay) : ''}
            placeholder={t('Escolher')}
            missing
            open={open === 'day'}
            onToggle={() => toggle('day')}
          >
            <DayGrid
              value={dueDay}
              onChange={(day) => {
                setDueDay(day);
                setOpen(null);
              }}
            />
          </EditRow>

          <EditRow
            label={t('Categoria')}
            value={category?.name}
            placeholder={t('Escolher')}
            missing
            open={open === 'category'}
            onToggle={() => toggle('category')}
          >
            <p className="text-[11.5px] text-muted mb-3">{t('Ao marcar como paga, a despesa entra nesta categoria.')}</p>
            <ChoiceGrid
              items={expenseCategories}
              value={categoryId}
              onChange={(id) => {
                setCategoryId(id);
                setCategoryTouched(true);
                setOpen(null);
              }}
              empty={t('Crie uma categoria de despesa primeiro.')}
            />
          </EditRow>

          {bill && (
            <div className="border-b border-panel-border">
              <Switch
                checked={active}
                onChange={setActive}
                label={t('Avisar sobre o vencimento')}
                hint={t('Desligue para pausar a conta sem apagar.')}
              />
            </div>
          )}
        </div>

        <div className="flex gap-2 mt-5">
          {bill && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => run(() => onDelete(bill))}
              className="h-14 px-5 rounded-[14px] border border-panel-border text-[13px] font-medium text-muted hover:text-neg transition disabled:opacity-50"
            >
              {t('Apagar')}
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting || !ready}
            className="h-14 flex-1 rounded-[14px] bg-lime text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-40"
          >
            <Check size={18} aria-hidden="true" />
            {isSubmitting ? t('Salvando…') : ready ? t('Salvar conta') : missing}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default BillModal;
