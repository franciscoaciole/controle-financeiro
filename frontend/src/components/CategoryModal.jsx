import { useState } from 'react';
import Modal from './Modal';
import SpokenText from './inputs/SpokenText';
import { categoryPresets } from '../lib/tapInputs';
import { t } from '../i18n/idioma';

// Formulário remontado a cada abertura (key): estado inicial vem das props.
function CategoryModal({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <CategoryForm key={props.category?.id ?? 'new'} {...props} />;
}

// Sem digitar: primeiro o tipo (muda as sugestões), depois o nome num toque
// entre os mais comuns que a pessoa ainda não tem, ou falado.
function CategoryForm({ onClose, onSave, category, categories = [] }) {
  const [name, setName] = useState(category?.name ?? '');
  const [type, setType] = useState(category?.type ?? 'EXPENSE');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const others = categories.filter((c) => c.id !== category?.id);
  const presets = categoryPresets(type, others);

  async function handleSubmit(e) {
    e.preventDefault();
    if (isSubmitting || !name.trim()) return;
    setIsSubmitting(true);
    try {
      await onSave({ name: name.trim(), type });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Modal
      title={category ? t('Editar categoria') : t('Nova categoria')}
      onClose={onClose}
      variant="sheet"
      className="max-w-md px-5 pt-5 sm:p-6"
      headerClassName="mb-4"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] text-muted" id="category-type-label">{t('Tipo')}</span>
          <div role="radiogroup" aria-labelledby="category-type-label" className="flex gap-2">
            {[
              ['EXPENSE', t('Despesa'), 'bg-neg/15 text-neg border-neg/40'],
              ['INCOME', t('Receita'), 'bg-pos/15 text-pos border-pos/40'],
            ].map(([value, label, active]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={type === value}
                onClick={() => setType(value)}
                className={`flex-1 min-h-12 rounded-[12px] text-[13px] font-medium border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                  type === value ? active : 'bg-panel-strong text-muted border-panel-border hover:text-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {category && (
            <span className="text-[11.5px] text-muted">
              {t('O tipo só muda enquanto a categoria não tem lançamentos, limite ou conta fixa.')}
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[12px] text-muted">
            {t('Nome')}
            {name && <span className="text-text font-medium">: {name}</span>}
          </span>
          <SpokenText
            label={t('Nome')}
            value={name}
            onChange={setName}
            suggestions={presets}
            maxLength={40}
            withIcons
            speakHint={t('Fale o nome, como “Academia”')}
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting || !name.trim()}
          className="h-14 rounded-[14px] bg-lime text-bg text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-40"
        >
          {isSubmitting ? t('Salvando…') : name.trim() ? t('Salvar') : t('Escolha ou fale um nome')}
        </button>
      </form>
    </Modal>
  );
}

export default CategoryModal;
