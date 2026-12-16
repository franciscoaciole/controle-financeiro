import { useState } from 'react';
import Modal from './Modal';

const inputClass =
  'w-full bg-panel-strong border border-panel-border rounded-[10px] px-4 py-3 text-[13px] text-text placeholder:text-muted outline-none transition focus:border-accent/60';

// Define ou muda o limite mensal de uma categoria de despesa
function BudgetModal({ target, ...props }) {
  if (!target) return null;
  return <BudgetForm key={target.category.id} target={target} {...props} />;
}

function BudgetForm({ target, onClose, onSave, onRemove }) {
  const { category, budget } = target;
  const [amount, setAmount] = useState(budget ? String(budget.limit) : '');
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
    run(() => onSave(category.id, Number(amount)));
  }

  return (
    <Modal title={`Limite de ${category.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted">Quanto você quer gastar por mês</span>
          <input
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            placeholder="Ex.: 800"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`${inputClass} [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
            required
          />
          <span className="text-[11px] text-muted">
            O limite vale para todos os meses até você mudar.
          </span>
        </label>

        <div className="flex gap-3 mt-2">
          {budget && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => run(() => onRemove(category.id))}
              className="flex-1 rounded-[10px] py-3 text-[13px] font-medium border border-panel-border text-muted hover:text-neg transition disabled:opacity-50"
            >
              Tirar limite
            </button>
          )}
          <button
            type="submit"
            disabled={isSubmitting}
            className="flex-1 bg-accent text-bg rounded-[10px] py-3 text-[13px] font-semibold transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSubmitting ? 'Salvando...' : 'Salvar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

export default BudgetModal;
