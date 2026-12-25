import { useEffect, useId, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { LANGS, LANG_INFO, t } from '../i18n/idioma';
import { useIdioma } from '../i18n/useIdioma';

/**
 * Troca de idioma, como no portfólio e na Vitrine: a sigla (PT, EN, ES) no fim
 * do menu; ao tocar, abre a lista com Português, English e Español, cada um
 * escrito no próprio idioma (quem não lê o idioma atual ainda acha o seu).
 * Fecha com Esc, com toque fora ou ao rolar a página. A escolha fica guardada.
 */
export default function LanguageSwitch({ className = '', align = 'right', up = false }) {
  const { lang, setLang } = useIdioma();
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (event) => {
      if (!rootRef.current?.contains(event.target)) close();
    };
    const escape = (event) => {
      if (event.key === 'Escape') {
        close();
        buttonRef.current?.focus();
      }
    };
    const startY = window.scrollY;
    const scrolled = () => {
      if (Math.abs(window.scrollY - startY) > 40) close();
    };
    window.addEventListener('pointerdown', outside);
    window.addEventListener('focusin', outside);
    window.addEventListener('keydown', escape);
    window.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', outside);
      window.removeEventListener('focusin', outside);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('scroll', scrolled);
    };
  }, [open]);

  function choose(next) {
    setOpen(false);
    if (next !== lang) setLang(next);
  }

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`${t('Idioma')}: ${LANG_INFO[lang].name}`}
        onClick={() => setOpen(!open)}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-full px-2.5 text-[13px] font-semibold text-text transition hover:text-lime focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        {lang.toUpperCase()}
        <ChevronDown size={13} aria-hidden="true" className={`text-muted transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>
      <ul
        id={listId}
        hidden={!open}
        className={`absolute z-50 min-w-44 overflow-hidden rounded-2xl border border-panel-border bg-[#111115] py-1.5 shadow-2xl ${
          align === 'left' ? 'left-0' : 'right-0'
        } ${up ? 'bottom-[calc(100%+0.5rem)]' : 'top-[calc(100%+0.5rem)]'}`}
      >
        {LANGS.map((code) => (
          <li key={code}>
            <button
              type="button"
              lang={LANG_INFO[code].tag}
              aria-current={code === lang || undefined}
              onClick={() => choose(code)}
              className={`flex min-h-11 w-full items-center justify-between gap-4 px-4 text-left text-[14px] transition hover:text-text focus:outline-none focus-visible:bg-white/[0.04] ${
                code === lang ? 'font-semibold text-text' : 'text-muted'
              }`}
            >
              {LANG_INFO[code].name}
              {code === lang && <Check size={15} aria-hidden="true" className="text-lime" />}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Mesma escolha em forma de três botões grandes, para a aba Mais:
 * um toque troca, sem abrir lista (alvo de 44 px, idioma escrito nele mesmo).
 */
export function LanguageChoice({ className = '' }) {
  const { lang, setLang } = useIdioma();
  return (
    <div role="group" aria-label={t('Idioma')} className={`grid grid-cols-3 gap-2 ${className}`}>
      {LANGS.map((code) => (
        <button
          key={code}
          type="button"
          lang={LANG_INFO[code].tag}
          aria-pressed={code === lang}
          onClick={() => code !== lang && setLang(code)}
          className={`min-h-11 rounded-[10px] border text-[13.5px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
            code === lang
              ? 'border-lime/50 bg-lime/10 text-text font-semibold'
              : 'border-panel-border text-muted hover:text-text hover:bg-white/[0.03]'
          }`}
        >
          {LANG_INFO[code].name}
        </button>
      ))}
    </div>
  );
}
