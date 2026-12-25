import { useId, useState } from 'react';
import { Check, Keyboard, Mic, Square, X } from 'lucide-react';
import { useSpeech, isSpeechSupported } from '../../hooks/useSpeech';
import { CategoryIcon } from '../../lib/categoryIcons';
import { spokenText, tap } from '../../lib/tapInputs';
import { t } from '../../i18n/idioma';

// Texto sem digitar: sugestões em botões (do histórico ou nomes prontos) e a voz.
// "Digitar" fica escondido como saída de emergência: aparelho sem reconhecimento
// de voz (Firefox), lugar barulhento ou quem não pode falar. É o último recurso,
// não o caminho principal.
// withIcons: mostra o ícone da categoria em cada sugestão (nomes de categoria).
function SpokenText({
  label,
  value,
  onChange,
  suggestions = [],
  maxLength = 100,
  withIcons = false,
  speakHint: speakHintProp,
  allowClear = false,
}) {
  const speakHint = speakHintProp ?? t('Fale o nome');
  const inputId = useId();
  const [typing, setTyping] = useState(false);
  const [draft, setDraft] = useState(value);
  const canSpeak = isSpeechSupported();

  const speech = useSpeech((text) => {
    const clean = spokenText(text, maxLength);
    if (!clean) return t('Não entendi. Toque no microfone e fale de novo.');
    onChange(clean);
    return undefined;
  });

  const custom = value && !suggestions.some((s) => s === value);
  const chips = custom ? [value, ...suggestions] : suggestions;

  function pick(text) {
    tap();
    speech.setError('');
    onChange(text === value && allowClear ? '' : text);
  }

  function finishTyping() {
    const clean = spokenText(draft, maxLength);
    if (clean) onChange(clean);
    setTyping(false);
  }

  return (
    <div>
      {chips.length > 0 && (
        <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-2 mb-3">
          {chips.map((text) => (
            <button
              key={text}
              type="button"
              role="radio"
              aria-checked={text === value}
              onClick={() => pick(text)}
              className={`inline-flex items-center gap-1.5 min-h-11 max-w-full rounded-full border px-3.5 text-[13px] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                text === value
                  ? 'border-accent bg-accent/[0.08] text-text font-semibold'
                  : 'border-panel-border text-muted hover:text-text hover:border-accent/40'
              }`}
            >
              {withIcons && <CategoryIcon name={text} size={14} aria-hidden="true" />}
              <span className="truncate">{text}</span>
            </button>
          ))}
        </div>
      )}

      {speech.listening && (
        <p className="text-[14px] font-medium min-h-[22px] mb-2" aria-live="polite">
          {speech.interim || `${speakHint}…`}
        </p>
      )}
      {speech.error && !speech.listening && (
        <p role="alert" className="text-[12.5px] text-warn mb-2">
          {speech.error}
        </p>
      )}

      {typing ? (
        <div className="flex gap-2">
          <label className="sr-only" htmlFor={inputId}>
            {label}
          </label>
          <input
            id={inputId}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                finishTyping();
              }
            }}
            maxLength={maxLength}
            autoFocus
            enterKeyHint="done"
            className="flex-1 min-w-0 min-h-11 bg-panel-strong border border-panel-border rounded-[10px] px-3 text-[14px] text-text outline-none focus:border-accent/60"
          />
          <button
            type="button"
            onClick={finishTyping}
            aria-label={t('Pronto')}
            className="h-11 w-11 shrink-0 rounded-[10px] bg-lime text-bg flex items-center justify-center"
          >
            <Check size={18} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {canSpeak && (
            <button
              type="button"
              onClick={() => (speech.listening ? speech.stop() : speech.start())}
              aria-pressed={speech.listening}
              aria-label={speech.listening ? t('Parar de ouvir') : t('Falar {campo}', { campo: label.toLowerCase() })}
              className={`inline-flex items-center gap-2 min-h-11 rounded-[12px] border-[1.5px] border-accent px-4 text-[13px] font-semibold text-accent transition active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
                speech.listening ? 'bg-accent/10 mic-pulse' : ''
              }`}
            >
              {speech.listening ? <Square size={14} aria-hidden="true" /> : <Mic size={16} aria-hidden="true" />}
              {speech.listening ? t('Parar') : t('Falar')}
            </button>
          )}
          {!speech.listening && (
            <button
              type="button"
              onClick={() => {
                setDraft(value);
                setTyping(true);
              }}
              className="inline-flex items-center gap-1.5 min-h-11 px-2 text-[12.5px] text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-[8px]"
            >
              <Keyboard size={14} aria-hidden="true" />
              {canSpeak ? t('Digitar') : t('Digitar {campo}', { campo: label.toLowerCase() })}
            </button>
          )}
          {allowClear && value && !speech.listening && (
            <button
              type="button"
              onClick={() => onChange('')}
              className="ml-auto inline-flex items-center gap-1 min-h-11 px-2 text-[12.5px] text-muted hover:text-text rounded-[8px]"
            >
              <X size={14} aria-hidden="true" />
              {t('Limpar')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default SpokenText;
