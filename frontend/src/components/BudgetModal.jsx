import { useState } from 'react';
import Modal from './Modal';
import AmountPad from './inputs/AmountPad';
import { amountFromText, textFromAmount } from '../lib/quickAdd';
import { limitSuggestions } from '../lib/tapInputs';
import { t } from '../i18n/idioma';

// Define ou muda o limite mensal de uma categoria de despesa
function BudgetModal({ target, ...props }) {
  if (!target) return null;
  return <BudgetForm key={target.category.id} target={target} {...props} />;
}

// Sem digitar: valores redondos num toque (e o gasto do mês arredondado, quando tem)
// ou o teclado do próprio app para um valor exato.
function BudgetForm({ target, onClose, onSave, onRemove }) {
  const { category, budget } = target;
  const [amountText, setAmountText] = useState(budget ? textFromAmount(budget.limit) : '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const amount = amountFromText(amountText);

  async function run(action) {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await action();
    } finally {
      setIsSubmitting(false);
    }
  }

  function save() {
    if (amount > 0) run(() => onSave(category.id, amount));
  }

  return (
    <Modal
      title={t('Limite de {nome}', { nome: category.name })}
      onClose={onClose}
      variant="sheet"
      className="max-w-md px-5 pt-5 sm:p-6"
      headerClassName="mb-3"
    >
      <p className="text-[12.5px] text-muted mb-4">
        {t('Quanto você quer gastar por mês. Vale para todos os meses até você mudar.')}
      </p>
      <AmountPad
        label={t('Limite')}
        value={amountText}
        onChange={setAmountText}
        quick={limitSuggestions(budget)}
        onEnter={save}
      />

      <div className="flex gap-2 mt-4">
        {budget && (
          <button
            type="button"
            disabled={isSubmitting}
            onClick={() => run(() => onRemove(category.id))}
            className="h-14 px-5 rounded-[14px] border border-panel-border text-[13px] font-medium text-muted hover:text-neg transition disabled:opacity-50"
          >
            {t('Tirar limite')}
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={isSubmitting || amount <= 0}
          className="h-14 flex-1 rounded-[14px] bg-lime text-bg text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
        >
          {isSubmitting ? t('Salvando…') : t('Salvar limite')}
        </button>
      </div>
    </Modal>
  );
}

export default BudgetModal;
