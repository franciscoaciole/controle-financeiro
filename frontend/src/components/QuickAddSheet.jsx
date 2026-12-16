import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Delete, Mic, Square, Plus, Check } from 'lucide-react';
import Modal from './Modal';
import { createTransaction, deleteTransaction } from '../services/transactions';
import { CategoryIcon } from '../lib/categoryIcons';
import { formatCurrency } from '../lib/format';
import { toISODate } from '../lib/dates';
import { showToast, getErrorMessage } from '../lib/toast';
import {
  pressKey,
  amountFromText,
  textFromAmount,
  frequentAmounts,
  rankCategories,
  entryFromSpeech,
} from '../lib/quickAdd';
import { useSpeech, isSpeechSupported } from '../hooks/useSpeech';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'back'];

// Toque curto no celular confirma que a tecla pegou (onde o aparelho deixa)
function tap() {
  navigator.vibrate?.(8);
}

// "1234,5" -> "1.234,5": separa os milhares enquanto a pessoa toca
function displayAmount(text) {
  if (!text) return '0';
  const [integer, decimals] = text.split(',');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return decimals === undefined ? grouped : `${grouped},${decimals}`;
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return toISODate(d);
}

const DATE_OPTIONS = [
  { label: 'Hoje', offset: 0 },
  { label: 'Ontem', offset: 1 },
  { label: 'Anteontem', offset: 2 },
];

// Registro sem digitar, em três passos curtos:
// 1. valor (teclado de botões, valores mais usados ou voz)
// 2. categoria (botões com ícone, as mais usadas primeiro)
// 3. confirmação (um cartão com tudo, antes de salvar)
function QuickAddSheet({
  initialType = 'EXPENSE',
  startWithVoice = false,
  categories = [],
  transactions = [],
  onClose,
  onSaved,
}) {
  const [step, setStep] = useState('amount');
  const [type, setType] = useState(initialType);
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(() => daysAgo(0));
  const [description, setDescription] = useState('');
  const [showDescription, setShowDescription] = useState(false);
  const [heard, setHeard] = useState('');
  const [saving, setSaving] = useState(false);

  function handleSpeech(text) {
    const result = entryFromSpeech(text, categories);
    if (!result.ok) return result.message; // vira o aviso embaixo do valor
    const entry = result.entry;
    setHeard(text);
    setType(entry.type);
    setAmountText(textFromAmount(entry.amount));
    setDate(entry.date);
    setDescription(entry.description);
    setShowDescription(Boolean(entry.description));
    setCategoryId(entry.categoryId);
    setStep(entry.categoryId ? 'confirm' : 'category');
    return undefined;
  }

  const speech = useSpeech(handleSpeech);
  const canSpeak = isSpeechSupported();

  const amount = amountFromText(amountText);
  const isExpense = type === 'EXPENSE';
  const noun = isExpense ? 'gasto' : 'receita';
  const quickAmounts = useMemo(() => frequentAmounts(transactions, type), [transactions, type]);
  const ranked = useMemo(
    () => rankCategories(categories, transactions, type),
    [categories, transactions, type]
  );
  const category = categories.find((c) => c.id === categoryId);

  // Aberto pelo botão do microfone: já começa ouvindo
  useEffect(() => {
    if (startWithVoice && canSpeak) speech.start();
    // só na abertura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Teclado físico também funciona no passo do valor (computador)
  useEffect(() => {
    if (step !== 'amount') return undefined;
    function onKeyDown(e) {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^\d$/.test(e.key)) setAmountText((t) => pressKey(t, e.key));
      else if (e.key === ',' || e.key === '.') setAmountText((t) => pressKey(t, ','));
      else if (e.key === 'Backspace') setAmountText((t) => pressKey(t, 'back'));
      else if (e.key === 'Enter' && amountFromText(amountText) > 0) {
        e.preventDefault();
        setStep('category');
        return;
      } else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [step, amountText]);

  function changeType(next) {
    if (next === type) return;
    setType(next);
    setCategoryId('');
  }

  function press(key) {
    tap();
    speech.setError('');
    setAmountText((t) => pressKey(t, key));
  }

  function pickAmount(value) {
    tap();
    setAmountText(textFromAmount(value));
    setStep(categoryId ? 'confirm' : 'category');
  }

  function pickCategory(id) {
    tap();
    setCategoryId(id);
    setStep('confirm');
  }

  async function save() {
    if (!category || amount <= 0 || saving) return;
    setSaving(true);
    try {
      const created = await createTransaction({
        description: description.trim() || category.name,
        amount,
        date,
        categoryId,
      });
      tap();
      showToast(
        `${isExpense ? 'Gasto' : 'Receita'} de ${formatCurrency(amount)} salvo${isExpense ? '' : 'a'}.`,
        'success',
        {
          action: created?.id
            ? {
                label: 'Desfazer',
                onClick: async () => {
                  try {
                    await deleteTransaction(created.id);
                    onSaved?.();
                  } catch (error) {
                    showToast(getErrorMessage(error, 'Não foi possível desfazer.'));
                  }
                },
              }
            : undefined,
          duration: 6000,
        }
      );
      onSaved?.();
      onClose();
    } catch (error) {
      setSaving(false);
      showToast(getErrorMessage(error, `Não foi possível salvar ${isExpense ? 'o gasto' : 'a receita'}.`));
    }
  }

  const title = step === 'amount' ? (isExpense ? 'Novo gasto' : 'Nova receita') : step === 'category' ? 'Escolha a categoria' : 'Confira antes de salvar';

  return (
    <Modal title={title} onClose={onClose} variant="sheet" className="max-w-md px-5 pt-5 sm:p-6" headerClassName="mb-4">
      {step === 'amount' && (
        <div>
          {/* Gasto ou receita */}
          <div role="radiogroup" aria-label="Tipo" className="grid grid-cols-2 gap-1 p-1 rounded-[12px] bg-white/[0.04] border border-panel-border mb-5">
            {[
              ['EXPENSE', 'Gasto'],
              ['INCOME', 'Receita'],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={type === value}
                onClick={() => changeType(value)}
                className={`min-h-11 rounded-[9px] text-[13px] font-semibold transition ${
                  type === value ? 'bg-accent text-bg' : 'text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Valor ou o que está sendo ouvido */}
          <div className="text-center min-h-[96px] flex flex-col items-center justify-center mb-4" aria-live="polite">
            {speech.listening ? (
              <>
                <p className="text-[13px] text-muted mb-2">Ouvindo…</p>
                <p className="text-[17px] font-medium min-h-[26px] px-2">
                  {speech.interim || 'Fale algo como “gastei 25 no mercado”'}
                </p>
              </>
            ) : (
              <p className={`money num font-semibold tracking-tight leading-none ${amountText ? 'text-text' : 'text-muted'}`}>
                <span className="text-[20px] align-top mr-1.5">R$</span>
                <span className="text-[48px]">{displayAmount(amountText)}</span>
                <span className="sr-only">{` ${formatCurrency(amount)}`}</span>
              </p>
            )}
            {speech.error && !speech.listening && (
              <p role="alert" className="text-[12.5px] text-warn mt-3 max-w-[300px]">
                {speech.error}
              </p>
            )}
          </div>

          {/* Valores mais usados: um toque e já vai para a categoria */}
          <div className="grid grid-cols-4 gap-2 mb-3">
            {quickAmounts.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => pickAmount(value)}
                aria-label={`Usar ${formatCurrency(value)}`}
                className="min-h-11 rounded-full border border-panel-border bg-white/[0.03] text-[12.5px] font-semibold num active:scale-95 transition hover:border-accent/50"
              >
                {formatCurrency(value).replace(',00', '')}
              </button>
            ))}
          </div>

          {/* Teclado de botões */}
          <div className="grid grid-cols-3 gap-2 mb-4">
            {KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => press(key)}
                aria-label={key === 'back' ? 'Apagar último número' : key === ',' ? 'Vírgula' : key}
                className="h-14 rounded-[14px] bg-white/[0.045] text-[22px] font-medium num flex items-center justify-center active:scale-95 active:bg-white/10 transition select-none"
              >
                {key === 'back' ? <Delete size={22} aria-hidden="true" /> : key}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            {canSpeak && (
              <button
                type="button"
                onClick={() => (speech.listening ? speech.stop() : speech.start())}
                aria-label={speech.listening ? 'Parar de ouvir' : 'Falar o valor'}
                aria-pressed={speech.listening}
                className={`h-14 w-14 shrink-0 rounded-full flex items-center justify-center transition active:scale-95 ${
                  speech.listening ? 'bg-neg text-bg mic-pulse' : 'bg-white/[0.06] text-text border border-panel-border'
                }`}
              >
                {speech.listening ? <Square size={18} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setStep(categoryId ? 'confirm' : 'category')}
              disabled={amount <= 0 || speech.listening}
              className="h-14 flex-1 rounded-[14px] bg-accent text-bg text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-35 disabled:active:scale-100"
            >
              Continuar
            </button>
          </div>
        </div>
      )}

      {step === 'category' && (
        <div>
          <button
            type="button"
            onClick={() => setStep('amount')}
            className="flex items-center gap-2 min-h-11 -ml-1 px-1 mb-3 text-[13px] text-muted hover:text-text"
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>
              <span className="money num text-text font-semibold">{formatCurrency(amount)}</span> · trocar valor
            </span>
          </button>

          {ranked.length === 0 ? (
            <p className="text-[13px] text-muted py-6 text-center">
              Você ainda não tem categorias de {noun}. Crie uma na página Categorias.
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              {ranked.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => pickCategory(c.id)}
                  aria-pressed={c.id === categoryId}
                  className={`min-h-[84px] rounded-[14px] border flex flex-col items-center justify-center gap-2 px-1.5 py-3 transition active:scale-95 ${
                    c.id === categoryId
                      ? 'border-accent bg-accent/10'
                      : 'border-panel-border bg-white/[0.03] hover:border-accent/40'
                  }`}
                >
                  <span className="w-9 h-9 rounded-full bg-white/[0.06] flex items-center justify-center">
                    <CategoryIcon name={c.name} size={18} aria-hidden="true" />
                  </span>
                  <span className="text-[12px] leading-tight text-center line-clamp-2">{c.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 'confirm' && category && (
        <div>
          <div className="rounded-[16px] border border-panel-border bg-white/[0.03] p-5 mb-4">
            <div className="flex items-center gap-3 mb-4">
              <span className="w-11 h-11 rounded-full bg-white/[0.06] flex items-center justify-center shrink-0">
                <CategoryIcon name={category.name} size={20} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[12px] text-muted">{isExpense ? 'Gasto' : 'Receita'} em</p>
                <p className="text-[15px] font-semibold truncate">{category.name}</p>
              </div>
            </div>
            <p className={`money num text-[40px] font-semibold tracking-tight leading-none ${isExpense ? 'text-text' : 'text-pos'}`}>
              {isExpense ? '' : '+ '}
              {formatCurrency(amount)}
            </p>
            {heard && (
              <p className="text-[12px] text-muted mt-3">
                Você disse: “{heard}”
              </p>
            )}
          </div>

          <p className="text-[12px] text-muted mb-2" id="quick-date-label">Quando</p>
          <div role="radiogroup" aria-labelledby="quick-date-label" className="flex flex-wrap gap-2 mb-4">
            {DATE_OPTIONS.map(({ label, offset }) => {
              const value = daysAgo(offset);
              return (
                <button
                  key={label}
                  type="button"
                  role="radio"
                  aria-checked={date === value}
                  onClick={() => setDate(value)}
                  className={`min-h-11 px-4 rounded-full border text-[13px] font-medium transition ${
                    date === value
                      ? 'border-accent bg-accent text-bg'
                      : 'border-panel-border text-muted hover:text-text'
                  }`}
                >
                  {label}
                </button>
              );
            })}
            {!DATE_OPTIONS.some(({ offset }) => daysAgo(offset) === date) && (
              <span className="min-h-11 px-4 rounded-full border border-accent bg-accent text-bg text-[13px] font-medium inline-flex items-center">
                {date.split('-').reverse().slice(0, 2).join('/')}
              </span>
            )}
          </div>

          {showDescription ? (
            <div className="mb-5">
              <label htmlFor="quick-description" className="block text-[12px] text-muted mb-2">
                Descrição (opcional)
              </label>
              <input
                id="quick-description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                maxLength={100}
                placeholder={category.name}
                className="w-full min-h-11 rounded-[12px] bg-white/[0.04] border border-panel-border px-3.5 text-[14px] outline-none focus:border-accent/60"
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setShowDescription(true)}
              className="flex items-center gap-1.5 min-h-11 mb-3 text-[13px] text-muted hover:text-text"
            >
              <Plus size={15} aria-hidden="true" />
              Adicionar descrição (opcional)
            </button>
          )}

          <div className="grid grid-cols-[auto_1fr] gap-2">
            <button
              type="button"
              onClick={() => setStep('amount')}
              className="h-14 px-5 rounded-[14px] border border-panel-border text-[14px] font-semibold text-text transition hover:border-accent/50"
            >
              Corrigir
            </button>
            <button
              type="button"
              onClick={save}
              disabled={saving}
              className="h-14 rounded-[14px] bg-accent text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
            >
              <Check size={18} aria-hidden="true" />
              {saving ? 'Salvando…' : `Salvar ${noun}`}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default QuickAddSheet;
