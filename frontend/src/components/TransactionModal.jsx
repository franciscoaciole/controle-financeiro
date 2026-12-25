import { useMemo, useState } from 'react';
import { Check, Sparkles } from 'lucide-react';
import Modal from './Modal';
import AmountPad from './inputs/AmountPad';
import ChoiceGrid from './inputs/ChoiceGrid';
import DateChips from './inputs/DateChips';
import EditRow from './inputs/EditRow';
import SpokenText from './inputs/SpokenText';
import { suggestCategory } from '../lib/categorySuggestion';
import { todayLocal } from '../lib/dates';
import { formatCurrency } from '../lib/format';
import { amountFromText, rankCategories, textFromAmount } from '../lib/quickAdd';
import { descriptionSuggestions } from '../lib/tapInputs';
import { t } from '../i18n/idioma';

// O formulário é remontado a cada abertura (key), então o estado inicial
// vem direto das props e não precisa de useEffect para "resetar".
function TransactionModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <TransactionForm key={props.transaction?.id ?? 'new'} {...props} />;
}

// Edição sem digitar: cada linha mostra o que está salvo e abre a escolha no lugar.
// Valor no teclado do app, categoria em grade com ícone, data em botões
// e descrição por sugestão ou voz.
function TransactionForm({ onClose, onSave, onDelete, categories, transactions = [], transaction }) {
  const initialCategory = categories.find((c) => c.id === transaction?.categoryId);
  const [type, setType] = useState(initialCategory?.type ?? 'EXPENSE');
  const [description, setDescription] = useState(transaction?.description ?? '');
  const [amountText, setAmountText] = useState(transaction ? textFromAmount(transaction.amount) : '');
  const [date, setDate] = useState(transaction ? transaction.date.split('T')[0] : todayLocal());
  const [categoryId, setCategoryId] = useState(transaction?.categoryId ?? '');
  // Nova: começa pelo valor. Edição: tudo fechado, a pessoa abre o que quer mudar.
  const [open, setOpen] = useState(transaction ? null : 'amount');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(Boolean(transaction));
  const [wasSuggested, setWasSuggested] = useState(false);

  const amount = amountFromText(amountText);
  const category = categories.find((c) => c.id === categoryId);
  const ranked = useMemo(() => rankCategories(categories, transactions, type), [categories, transactions, type]);
  // Na edição, a descrição original continua como opção, mesmo depois de trocar
  const originalDescription = transaction?.description?.trim() || '';
  const suggestions = useMemo(() => {
    const list = descriptionSuggestions(transactions, { categoryId, exclude: [category?.name] });
    if (originalDescription && !list.includes(originalDescription)) list.unshift(originalDescription);
    return list;
  }, [transactions, categoryId, category?.name, originalDescription]);
  const ready = amount > 0 && Boolean(category);

  function toggle(row) {
    setOpen((current) => (current === row ? null : row));
  }

  function changeDescription(text) {
    setDescription(text);
    if (categoryTouched) return;
    const suggestedId = suggestCategory(text, categories);
    if (suggestedId) {
      setCategoryId(suggestedId);
      setType(categories.find((c) => c.id === suggestedId)?.type ?? type);
      setWasSuggested(true);
    }
  }

  function pickCategory(id) {
    setCategoryId(id);
    setCategoryTouched(true);
    setWasSuggested(false);
    setOpen(null);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting || !ready) return;
    setIsSubmitting(true);
    try {
      await onSave({ description: description.trim() || category.name, amount, date, categoryId });
    } finally {
      setIsSubmitting(false);
    }
  }

  const missing = !amount ? t('Falta o valor') : !category ? t('Falta a categoria') : '';
  const isIncome = category?.type === 'INCOME';
  const amountDone = () => amount > 0 && setOpen(category ? null : 'category');

  return (
    <Modal
      title={transaction ? t('Editar lançamento') : t('Novo lançamento')}
      onClose={onClose}
      variant="sheet"
      className="max-w-md px-5 pt-5 sm:p-6"
      headerClassName="mb-4"
    >
      <form onSubmit={handleSubmit}>
        <div className="border-t border-panel-border">
          <EditRow
            label={t('Valor')}
            value={amount > 0 ? `${isIncome ? '+ ' : ''}${formatCurrency(amount)}` : ''}
            placeholder={t('Tocar para pôr')}
            missing
            open={open === 'amount'}
            onToggle={() => toggle('amount')}
          >
            <AmountPad value={amountText} onChange={setAmountText} size="small" onEnter={amountDone} />
            <button
              type="button"
              onClick={amountDone}
              disabled={amount <= 0}
              className="mt-3 h-12 w-full rounded-[12px] border border-panel-border text-[13px] font-semibold transition hover:border-accent/50 disabled:opacity-40"
            >
              {t('OK')}
            </button>
          </EditRow>

          <EditRow
            label={t('Categoria')}
            value={category?.name}
            placeholder={t('Escolher')}
            missing
            open={open === 'category'}
            onToggle={() => toggle('category')}
          >
            {/* Gasto ou receita: troca a grade, como no registro rápido */}
            <div role="radiogroup" aria-label={t('Tipo')} className="flex gap-6 mb-3">
              {[
                ['EXPENSE', t('Gasto')],
                ['INCOME', t('Receita')],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={type === value}
                  onClick={() => setType(value)}
                  className={`min-h-11 border-b-2 text-[14px] transition ${
                    type === value ? 'border-accent text-text font-semibold' : 'border-transparent text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <ChoiceGrid
              items={ranked}
              value={categoryId}
              onChange={pickCategory}
              empty={
                type === 'EXPENSE'
                  ? t('Sem categorias de gasto. Crie uma em Categorias.')
                  : t('Sem categorias de receita. Crie uma em Categorias.')
              }
            />
          </EditRow>
          {wasSuggested && open !== 'category' && (
            <p className="flex items-center gap-1.5 text-[11.5px] text-lime pt-2">
              <Sparkles size={12} aria-hidden="true" />
              {t('Categoria escolhida pela descrição. Toque em Categoria para trocar.')}
            </p>
          )}

          <div className="flex flex-col gap-2 py-3 border-b border-panel-border">
            <span className="text-[13px] text-muted">{t('Quando')}</span>
            <DateChips date={date} onChange={setDate} />
          </div>

          <EditRow
            label={t('Descrição')}
            value={description}
            placeholder={category ? t('{categoria} (padrão)', { categoria: category.name }) : t('Opcional')}
            open={open === 'description'}
            onToggle={() => toggle('description')}
          >
            <SpokenText
              label={t('Descrição')}
              value={description}
              onChange={changeDescription}
              suggestions={suggestions}
              speakHint={t('Fale algo como “mercado do mês”')}
              allowClear
            />
          </EditRow>
        </div>

        <button
          type="submit"
          disabled={isSubmitting || !ready}
          className="mt-5 h-14 w-full rounded-[14px] bg-lime text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-40"
        >
          <Check size={18} aria-hidden="true" />
          {isSubmitting ? t('Salvando…') : ready ? t('Salvar') : missing}
        </button>
        {/* No celular a linha do extrato abre esta tela: excluir fica aqui, com Desfazer */}
        {transaction && onDelete && (
          <button
            type="button"
            onClick={() => onDelete(transaction.id)}
            className="mt-2 w-full min-h-11 rounded-[10px] text-[13px] font-medium text-muted hover:text-neg transition"
          >
            {t('Excluir lançamento')}
          </button>
        )}
      </form>
    </Modal>
  );
}

export default TransactionModal;
