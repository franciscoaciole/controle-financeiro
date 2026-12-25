import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { t } from '../i18n/idioma';

const inputClass =
  'w-full bg-panel-strong border border-panel-border rounded-[10px] pl-4 pr-12 py-3 text-base sm:text-[13px] text-text placeholder:text-muted outline-none transition focus:border-accent/60';

// Campo de senha com o "olhinho" para conferir o que foi digitado.
// - Botão de 44x44 px (alvo de toque confortável no celular), com nome falado
//   que muda conforme o estado e aria-pressed para leitores de tela.
// - Sem maiúscula automática nem corretor: com a senha visível (campo de texto),
//   o iPhone colocava a primeira letra em maiúscula e a senha salva saía diferente.
// - aside: espaço à direita do rótulo (ex.: link "Esqueci a senha").
function PasswordField({
  label = t('Senha'),
  aside,
  value,
  onChange,
  placeholder,
  autoComplete,
  minLength,
  maxLength,
}) {
  const [visible, setVisible] = useState(false);
  const inputId = useId();

  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between text-[11px] text-muted">
        <label htmlFor={inputId}>{label}</label>
        {aside}
      </span>
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={placeholder}
          value={value}
          onChange={onChange}
          minLength={minLength}
          maxLength={maxLength}
          className={inputClass}
          required
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t('Esconder senha') : t('Mostrar senha')}
          aria-pressed={visible}
          aria-controls={inputId}
          title={visible ? t('Esconder senha') : t('Mostrar senha')}
          className="absolute right-0.5 top-1/2 -translate-y-1/2 flex h-11 w-11 items-center justify-center rounded-[10px] text-muted transition hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          {visible ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

export default PasswordField;
