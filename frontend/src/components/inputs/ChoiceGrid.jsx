import { CategoryIcon } from '../../lib/categoryIcons';
import { tap } from '../../lib/tapInputs';
import { t } from '../../i18n/idioma';

// Grade de categorias com ícone: um toque escolhe. Alvos de 84px de altura,
// três por linha, para o polegar acertar sem mirar.
function ChoiceGrid({ items, value, onChange, label = t('Categoria'), disabled = false, empty = t('Nada para escolher.') }) {
  if (items.length === 0) {
    return <p className="text-[13px] text-muted py-4 text-center">{empty}</p>;
  }
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-3 gap-2">
      {items.map((c) => (
        <button
          key={c.id}
          type="button"
          role="radio"
          aria-checked={c.id === value}
          disabled={disabled}
          onClick={() => {
            tap();
            onChange(c.id);
          }}
          className={`min-h-[84px] rounded-[12px] border flex flex-col items-center justify-center gap-2.5 px-1.5 py-3 transition active:bg-white/[0.05] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
            c.id === value ? 'border-accent text-text bg-accent/[0.06]' : 'border-panel-border hover:border-accent/40'
          }`}
        >
          <CategoryIcon name={c.name} size={20} aria-hidden="true" />
          <span className="text-[12px] leading-tight text-center line-clamp-2">{c.name}</span>
        </button>
      ))}
    </div>
  );
}

export default ChoiceGrid;
