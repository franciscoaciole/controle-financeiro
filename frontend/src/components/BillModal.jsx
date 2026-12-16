import { useState } from 'react';
import Modal from './Modal';

const inputClass =
  'w-full bg-panel-strong border border-panel-border rounded-[10px] px-4 py-3 text-[13px] text-text placeholder:text-muted outline-none transition focus:border-accent/60';
const numberClass = `${inputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`;

// Cadastro e edição de conta fixa (aluguel, internet, assinatura)
function BillModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <BillForm key={props.bill?.id ?? 'new'} {...props} />;
}

function BillForm({ bill, categories, onClose, onSave, onDelete }) {
  const expenseCategories = categories.filter((c) => c.type === 'EXPENSE');
  const [description, setDescription] = useState(bill?.description ?? '');
  const [amount, setAmount] = useState(bill ? String(bill.amount) : '');
  const [dueDay, setDueDay] = useState(bill ? String(bill.dueDay) : '');
  const [categoryId, setCategoryId] = useState(
    bill?.category?.id ?? expenseCategories.find((c) => c.name === 'Moradia')?.id ?? expenseCategories[0]?.id ?? '',
  );
  const [active, setActive] = useState(bill?.active ?? true);
  const [isSubmitting, setIsSubmitting] = useState(false);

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
    const data = { description, amount: Number(amount), dueDay: Number(dueDay), categoryId };
    if (bill) data.active = active;
    run(() => onSave(data));
  }

  return (
    <Modal title={bill ? 'Editar conta fixa' : 'Nova conta fixa'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted">Descrição</span>
          <input
            type="text"
            maxLength={100}
            placeholder="Ex.: Aluguel, Internet, Academia"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={inputClass}
            required
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] text-muted">Valor</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              min="0.01"
              placeholder="0,00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={numberClass}
              required
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] text-muted">Vence todo dia</span>
            <input
              type="number"
              inputMode="numeric"
              min="1"
              max="31"
              step="1"
              placeholder="1 a 31"
              value={dueDay}
              onChange={(e) => setDueDay(e.target.value)}
              className={numberClass}
              required
            />
          </label>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted">Categoria</span>
          <select
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            className={inputClass}
            required
          >
            {expenseCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <span className="text-[11px] text-muted">
            Ao marcar como paga, a despesa entra nesta categoria.
          </span>
        </label>

        {bill && (
          <label className="flex items-center justify-between gap-3 text-[12.5px] cursor-pointer">
            <span>
              Avisar sobre o vencimento
              <span className="block text-[11px] text-muted">Desligue para pausar a conta sem apagar.</span>
            </span>
            <input
              type="checkbox"
              checked={active}
              onChange={(e) => setActive(e.target.checked)}
              className="w-4 h-4 accent-[#C8F031]"
            />
          </label>
        )}

        <div className="flex gap-3 mt-2">
          {bill && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => run(() => onDelete(bill))}
              className="flex-1 rounded-[10px] py-3 text-[13px] font-medium border border-panel-border text-muted hover:text-neg transition disabled:opacity-50"
            >
              Apagar
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting || expenseCategories.length === 0}
            className="flex-1 bg-accent text-bg rounded-[10px] py-3 text-[13px] font-semibold transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default BillModal;
