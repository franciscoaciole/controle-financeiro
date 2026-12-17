import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Delete, Mic, Square, Plus, Check, CalendarDays, ScanText, Loader2, ClipboardPaste } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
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
  autoCategoryId,
  findSameEntry,
} from '../lib/quickAdd';
import { useSpeech, isSpeechSupported } from '../hooks/useSpeech';
import { entryFromReceiptText } from '../lib/receipt';
import { sampleReceiptText } from '../lib/receiptReader';
import { readReceiptFile, RECEIPT_ACCEPT } from '../lib/receiptFile';
import { isDemo } from '../lib/demo/session';
import { receiptDevice, receiptHint, iosShortcutUrl, cleanSharedText } from '../lib/sharedReceipt';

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

// Hoje, Ontem, Anteontem num toque; "Outro dia" abre o calendário do aparelho
// (é tocar, não digitar). O dia escolhido fora dos três aparece no próprio botão.
function DateChips({ date, onChange }) {
  const pickerRef = useRef(null);
  const today = daysAgo(0);
  const isPreset = DATE_OPTIONS.some(({ offset }) => daysAgo(offset) === date);
  const chip = (active) =>
    `min-h-11 px-3 rounded-[8px] text-[13px] whitespace-nowrap transition ${
      active ? 'bg-white/[0.07] text-text font-semibold' : 'text-muted hover:text-text'
    }`;

  function openPicker() {
    const input = pickerRef.current;
    if (!input) return;
    if (typeof input.showPicker === 'function') {
      try {
        input.showPicker();
        return;
      } catch {
        // alguns navegadores só abrem no toque direto no campo
      }
    }
    input.focus();
    input.click();
  }

  return (
    <div role="radiogroup" aria-label="Quando" className="flex flex-wrap gap-1">
      {DATE_OPTIONS.map(({ label, offset }) => {
        const value = daysAgo(offset);
        return (
          <button key={label} type="button" role="radio" aria-checked={date === value} onClick={() => onChange(value)} className={chip(date === value)}>
            {label}
          </button>
        );
      })}
      <span className="relative inline-flex">
        <button type="button" role="radio" aria-checked={!isPreset} onClick={openPicker} className={`${chip(!isPreset)} inline-flex items-center gap-1.5`}>
          <CalendarDays size={14} aria-hidden="true" />
          {isPreset ? 'Outro dia' : date.split('-').reverse().slice(0, 2).join('/')}
        </button>
        <input
          ref={pickerRef}
          type="date"
          max={today}
          value={date}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          tabIndex={-1}
          aria-hidden="true"
          className="absolute inset-0 opacity-0 pointer-events-none"
        />
      </span>
    </div>
  );
}

// Registro sem digitar, em dois toques:
// 1. valor (teclado de botões, valores mais usados ou voz)
// 2. categoria: o toque já salva, com "Desfazer" no aviso
// Pela voz o app interpretou uma frase, então aí vem um cartão para conferir antes.
function QuickAddSheet({
  initialType = 'EXPENSE',
  startWithVoice = false,
  initialReceipt = null,
  categories = [],
  transactions = [],
  onClose,
  onSaved,
}) {
  const navigate = useNavigate();
  const [step, setStep] = useState('amount');
  const [type, setType] = useState(initialType);
  const [amountText, setAmountText] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(() => daysAgo(0));
  const [description, setDescription] = useState('');
  const [showDescription, setShowDescription] = useState(false);
  // Só abre o teclado quando a pessoa toca em Adicionar; descrição vinda da voz ou do print não
  const [focusDescription, setFocusDescription] = useState(false);
  const [heard, setHeard] = useState('');
  // Veio de um comprovante: { source: 'print' | 'texto' | 'exemplo', unsure: { date, description } }
  const [receipt, setReceipt] = useState(null);
  const [reading, setReading] = useState(false); // false | 'baixando' | 'lendo'
  const [receiptError, setReceiptError] = useState('');
  // Veio do atalho do iPhone sem texto no endereço: oferece colar o que ele copiou
  const [offerPaste, setOfferPaste] = useState(Boolean(initialReceipt?.paste));
  const [saving, setSaving] = useState(false);

  function applyEntry(entry) {
    setType(entry.type);
    setAmountText(textFromAmount(entry.amount));
    setDate(entry.date);
    setDescription(entry.description);
    setShowDescription(Boolean(entry.description));
    setCategoryId(entry.categoryId);
    setStep(entry.categoryId ? 'confirm' : 'category');
  }

  // Salva e mostra o aviso com "Desfazer" (e "Editar", quando veio de um comprovante
  // salvo sozinho: o leitor pode errar o valor ou a categoria).
  async function saveEntry(entry, { fromReceipt = false } = {}) {
    const chosen = categories.find((c) => c.id === entry.categoryId);
    if (!chosen || !(entry.amount > 0) || saving) return false;
    const expense = entry.type === 'EXPENSE';
    setSaving(true);
    try {
      const created = await createTransaction({
        description: entry.description.trim() || chosen.name,
        amount: entry.amount,
        date: entry.date,
        categoryId: entry.categoryId,
      });
      tap();
      const undo = {
        label: 'Desfazer',
        onClick: async () => {
          try {
            await deleteTransaction(created.id);
            onSaved?.();
          } catch (error) {
            showToast(getErrorMessage(error, 'Não foi possível desfazer.'));
          }
        },
      };
      const edit = {
        label: 'Editar',
        onClick: () => navigate(`/transactions?month=${entry.date.slice(0, 7)}&editar=${created.id}`),
      };
      const what = `${expense ? 'Gasto' : 'Receita'} de ${formatCurrency(entry.amount)} salvo${expense ? '' : 'a'}`;
      showToast(fromReceipt ? `${what} em ${chosen.name}.` : `${what}.`, 'success', {
        actions: created?.id ? (fromReceipt ? [undo, edit] : [undo]) : undefined,
        duration: fromReceipt ? 9000 : 6000,
      });
      onSaved?.();
      onClose();
      return true;
    } catch (error) {
      setSaving(false);
      showToast(getErrorMessage(error, `Não foi possível salvar ${expense ? 'o gasto' : 'a receita'}.`));
      return false;
    }
  }

  // Print (ou texto compartilhado do app do banco): lê, monta o lançamento e mostra
  // o cartão para conferir. Vindo compartilhado do banco (auto), salva direto com Desfazer e Editar.
  // auto: veio compartilhado do banco (atalho do iPhone, Android ou o "Colar" aberto por eles).
  // O exemplo e o print escolhido à mão sempre passam pelo cartão.
  async function handleReceipt({ file, text, auto = false }) {
    setReceiptError('');
    setReading('lendo');
    try {
      let content = text || '';
      if (file) {
        const read = await readReceiptFile(file, { onProgress: (stage) => setReading(stage) });
        content = `${read}\n${content}`;
      }
      const result = entryFromReceiptText(content, categories);
      if (!result.ok) {
        setReceiptError(result.message);
        return;
      }
      setHeard('');
      setOfferPaste(false);
      // Compartilhado do banco (atalho do iPhone ou Android): salva direto, sem cartão.
      // A conferência fica no aviso, com Desfazer e Editar.
      // Se já tem um lançamento igual (mesmo valor, dia e descrição), não salva de novo:
      // mostra o cartão avisando, porque pode ser o mesmo comprovante compartilhado duas vezes.
      const duplicate = auto && Boolean(findSameEntry(result.entry, transactions));
      if (auto && !duplicate) {
        const entry = result.entry;
        const categoryId = autoCategoryId(entry.categoryId, categories, transactions, entry.type);
        if (categoryId && (await saveEntry({ ...entry, categoryId }, { fromReceipt: true }))) return;
      }
      setReceipt({
        source: file ? 'print' : text === sampleReceiptText() ? 'exemplo' : 'texto',
        unsure: result.unsure,
        duplicate,
      });
      applyEntry(result.entry);
    } catch (error) {
      setReceiptError(error?.message || 'Não foi possível ler o comprovante.');
    } finally {
      setReading(false);
    }
  }

  // Cola o texto que o atalho do iPhone copiou. O Safari só libera a leitura da
  // área de transferência num toque da pessoa (e mostra o balão "Colar").
  async function pasteReceipt() {
    setReceiptError('');
    let text;
    try {
      text = cleanSharedText(await navigator.clipboard.readText());
    } catch {
      setReceiptError('O navegador não deixou colar. Toque em Ler comprovante e escolha o print.');
      return;
    }
    if (!text) {
      setReceiptError('Não tem texto copiado. Rode o atalho de novo pelo Compartilhar.');
      return;
    }
    handleReceipt({ text, auto: Boolean(initialReceipt?.auto) });
  }

  function pickReceiptFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleReceipt({ file });
  }

  function handleSpeech(text) {
    const result = entryFromSpeech(text, categories);
    if (!result.ok) return result.message; // vira o aviso embaixo do valor
    setHeard(text);
    setReceipt(null);
    applyEntry(result.entry);
    return undefined;
  }

  const speech = useSpeech(handleSpeech);
  const canSpeak = isSpeechSupported();
  const canPaste = typeof navigator !== 'undefined' && Boolean(navigator.clipboard?.readText);

  const amount = amountFromText(amountText);
  const isExpense = type === 'EXPENSE';
  const noun = isExpense ? 'gasto' : 'receita';
  const quickAmounts = useMemo(() => frequentAmounts(transactions, type), [transactions, type]);
  const ranked = useMemo(
    () => rankCategories(categories, transactions, type),
    [categories, transactions, type]
  );
  const category = categories.find((c) => c.id === categoryId);

  // Aberto pelo botão do microfone: já começa ouvindo.
  // Aberto por um comprovante compartilhado: já lê.
  useEffect(() => {
    if (initialReceipt && !initialReceipt.paste) {
      // fora do corpo do efeito: a leitura mexe no estado da tela
      const timer = setTimeout(() => handleReceipt(initialReceipt), 0);
      return () => clearTimeout(timer);
    }
    if (startWithVoice && canSpeak) speech.start();
    return undefined;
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
    // Tocar já é uma escolha explícita: salva na hora. Voz e comprovante pedem conferência.
    if (heard || receipt) setStep('confirm');
    else save(id);
  }

  function save(pickedId = categoryId) {
    return saveEntry({ type, amount, date, description, categoryId: pickedId });
  }

  const title = step === 'amount' ? (isExpense ? 'Novo gasto' : 'Nova receita') : step === 'category' ? 'Escolha a categoria' : 'Confira antes de salvar';

  return (
    <Modal title={title} onClose={onClose} variant="sheet" className="max-w-md px-5 pt-5 sm:p-6" headerClassName="mb-4">
      {step === 'amount' && (
        <div>
          {/* Gasto ou receita: abas de texto, sem pílula, para o creme ficar só no botão principal */}
          <div role="radiogroup" aria-label="Tipo" className="flex gap-6 mb-5 -mt-1">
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
                className={`min-h-11 border-b-2 text-[15px] transition ${
                  type === value
                    ? 'border-accent text-text font-semibold'
                    : 'border-transparent text-muted font-medium hover:text-text'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Atalho do iPhone que copiou o texto: colar é o passo principal */}
          {offerPaste && canPaste && (
            <button
              type="button"
              onClick={pasteReceipt}
              disabled={Boolean(reading)}
              className="mb-3 flex w-full items-center gap-3 min-h-16 rounded-[14px] bg-lime px-4 text-left text-bg transition hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lime/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-60"
            >
              <ClipboardPaste size={22} className="shrink-0" aria-hidden="true" />
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold">Colar o comprovante</span>
                <span className="block text-[12px] opacity-80">O atalho copiou o texto. Toque e depois em Colar.</span>
              </span>
            </button>
          )}

          {/* Caminho mais rápido: o comprovante que a pessoa já tem no celular */}
          <label
            className={`mb-4 flex items-center gap-3 min-h-14 rounded-[14px] border border-lime/40 bg-lime/[0.06] px-4 cursor-pointer transition hover:border-lime focus-within:ring-2 focus-within:ring-lime/60 ${
              reading ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <ScanText size={22} className="text-lime shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-semibold text-text">Ler comprovante</span>
              <span className="block text-[12px] text-muted truncate">
                {receiptDevice() === 'ios' && !iosShortcutUrl() ? receiptHint('other') : receiptHint(receiptDevice())}
              </span>
            </span>
            <input type="file" accept={RECEIPT_ACCEPT} onChange={pickReceiptFile} disabled={Boolean(reading)} className="sr-only" />
          </label>

          {/* iPhone e iPad: o Safari não recebe compartilhamento, então o atalho do app Atalhos faz a ponte */}
          {receiptDevice() === 'ios' && iosShortcutUrl() && (
            <a
              href={iosShortcutUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="-mt-2 mb-4 flex items-center justify-center gap-2 min-h-11 rounded-[12px] text-[13px] font-medium text-lime hover:underline"
            >
              <Plus size={15} aria-hidden="true" />
              Adicionar atalho ao Compartilhar do iPhone
            </a>
          )}
          {isDemo() && (
            <button
              type="button"
              onClick={() => handleReceipt({ text: sampleReceiptText() })}
              disabled={Boolean(reading)}
              className="-mt-2 mb-4 min-h-11 px-1 text-[13px] font-medium text-lime underline underline-offset-4 decoration-lime/40"
            >
              Sem print à mão? Testar com um comprovante de exemplo
            </button>
          )}

          {/* Valor ou o que está sendo ouvido */}
          <div className="min-h-[92px] flex flex-col justify-center mb-4" aria-live="polite">
            {reading ? (
              <p className="flex items-center gap-2 text-[15px] text-muted" role="status">
                <Loader2 size={18} className="animate-spin" aria-hidden="true" />
                {reading === 'baixando'
                  ? 'Preparando o leitor (só na primeira vez)…'
                  : 'Lendo o comprovante no seu celular…'}
              </p>
            ) : speech.listening ? (
              <>
                <p className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted mb-2">Ouvindo</p>
                <p className="text-[17px] font-medium min-h-[26px]">
                  {speech.interim || 'Fale algo como “gastei 25 no mercado”'}
                </p>
              </>
            ) : (
              <p className={`money num font-medium tracking-[-0.04em] leading-none ${amountText ? 'text-text' : 'text-muted'}`}>
                <span className="text-[22px] tracking-normal align-top mr-1.5 text-muted">R$</span>
                <span className="text-[56px]">{displayAmount(amountText)}</span>
                <span className="sr-only">{` ${formatCurrency(amount)}`}</span>
              </p>
            )}
            {receiptError && !reading && (
              <p role="alert" className="text-[12.5px] text-warn mt-3 max-w-[320px]">
                {receiptError}
              </p>
            )}
            {speech.error && !speech.listening && (
              <p role="alert" className="text-[12.5px] text-warn mt-3 max-w-[320px]">
                {speech.error}
              </p>
            )}
          </div>

          {/* Valores mais usados: um toque e já vai para a categoria */}
          {quickAmounts.length > 0 && (
            <>
              <p className="font-mono text-[11px] tracking-[0.12em] uppercase text-muted mb-2">Mais usados</p>
              <div className="grid grid-cols-4 gap-2 mb-4">
                {quickAmounts.map((value) => (
                  <button
                    key={value}
                    type="button"
                    onClick={() => pickAmount(value)}
                    aria-label={`Usar ${formatCurrency(value)}`}
                    className="min-h-11 rounded-[10px] border border-panel-border text-[14px] num transition active:bg-white/[0.05] hover:border-accent/50"
                  >
                    {formatCurrency(value).replace(/^R\$\s*/, '').replace(',00', '')}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* Teclado em grade, como calculadora: só os números, separados por linhas finas */}
          <div className="grid grid-cols-3 border-b border-panel-border mb-4">
            {KEYS.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => press(key)}
                aria-label={key === 'back' ? 'Apagar último número' : key === ',' ? 'Vírgula' : key}
                className="h-[58px] border-t border-panel-border text-[24px] num flex items-center justify-center transition active:bg-white/[0.06] select-none"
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
                className={`h-14 w-14 shrink-0 rounded-[14px] border-[1.5px] border-accent text-accent flex items-center justify-center transition active:scale-95 ${
                  speech.listening ? 'bg-accent/10 mic-pulse' : ''
                }`}
              >
                {speech.listening ? <Square size={18} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
              </button>
            )}
            <button
              type="button"
              onClick={() => setStep(categoryId ? 'confirm' : 'category')}
              disabled={amount <= 0 || speech.listening}
              className="h-14 flex-1 rounded-[14px] bg-lime text-bg text-[14px] font-semibold transition active:scale-[0.98] disabled:opacity-35 disabled:active:scale-100"
            >
              Continuar
            </button>
          </div>

          {/* Segunda opção: o mês inteiro de uma vez, pelo extrato do banco */}
          <button
            type="button"
            onClick={() => {
              onClose();
              navigate('/transactions?importar=1');
            }}
            className="mt-2 w-full min-h-11 text-[12.5px] text-muted hover:text-text transition"
          >
            Trazer o mês inteiro pelo extrato do banco
          </button>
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

          <div className="mb-4">
            <DateChips date={date} onChange={setDate} />
          </div>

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
                  disabled={saving}
                  aria-pressed={c.id === categoryId}
                  className={`min-h-[84px] rounded-[12px] border flex flex-col items-center justify-center gap-2.5 px-1.5 py-3 transition active:bg-white/[0.05] disabled:opacity-60 ${
                    c.id === categoryId ? 'border-accent text-text' : 'border-panel-border hover:border-accent/40'
                  }`}
                >
                  <CategoryIcon name={c.name} size={20} aria-hidden="true" />
                  <span className="text-[12px] leading-tight text-center line-clamp-2">{c.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {step === 'confirm' && category && (
        <div>
          <p className={`money num font-medium tracking-[-0.04em] leading-none mb-5 ${isExpense ? 'text-text' : 'text-pos'}`}>
            <span className="text-[22px] tracking-normal align-top mr-1.5 text-muted">{isExpense ? 'R$' : '+ R$'}</span>
            <span className="text-[56px]">{formatCurrency(amount).replace(/^R\$\s*/, '')}</span>
          </p>

          {/* Tudo o que vai ser salvo, em linhas, como num extrato */}
          <dl className="border-t border-panel-border mb-5 text-[14px]">
            <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-panel-border">
              <dt className="text-[13px] text-muted">Categoria</dt>
              <dd className="flex items-center gap-2 font-medium min-w-0">
                <CategoryIcon name={category.name} size={16} aria-hidden="true" />
                <span className="truncate">{category.name}</span>
              </dd>
            </div>

            <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-panel-border">
              <dt className="text-[13px] text-muted" id="quick-date-label">Quando</dt>
              <dd>
                <DateChips date={date} onChange={setDate} />
              </dd>
            </div>

            {receipt && (
              <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-panel-border">
                <dt className="text-[13px] text-muted shrink-0">Lido</dt>
                <dd className="text-[12.5px] text-right">
                  {receipt.source === 'print' ? 'do print' : receipt.source === 'exemplo' ? 'do comprovante de exemplo' : 'do comprovante compartilhado'}
                  {receipt.duplicate && (
                    <span className="block text-warn">Parece que esse já foi salvo</span>
                  )}
                  {!receipt.duplicate && receipt.source === 'texto' && initialReceipt?.keyMissing && (
                    <span className="block text-muted">Pra salvar direto, ponha sua chave no atalho (Mais)</span>
                  )}
                  {!receipt.duplicate && (receipt.unsure.date || receipt.unsure.description) && (
                    <span className="block text-warn">
                      Confira {receipt.unsure.date && receipt.unsure.description ? 'a data e a descrição' : receipt.unsure.date ? 'a data' : 'a descrição'}
                    </span>
                  )}
                </dd>
              </div>
            )}

            {heard && (
              <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-panel-border">
                <dt className="text-[13px] text-muted shrink-0">Você disse</dt>
                <dd className="text-[13px] text-right truncate">“{heard}”</dd>
              </div>
            )}

            <div className="flex items-center justify-between gap-3 min-h-[52px] border-b border-panel-border">
              <dt className="text-[13px] text-muted shrink-0">
                {showDescription ? <label htmlFor="quick-description">Descrição</label> : 'Descrição'}
              </dt>
              <dd className="min-w-0 flex-1 flex justify-end">
                {showDescription ? (
                  <input
                    id="quick-description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    maxLength={100}
                    placeholder={category.name}
                    autoFocus={focusDescription}
                    className="w-full max-w-[220px] min-h-11 bg-transparent text-right text-[14px] outline-none placeholder:text-muted"
                  />
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setFocusDescription(true);
                      setShowDescription(true);
                    }}
                    className="min-h-11 inline-flex items-center gap-1 text-[13px] text-muted hover:text-text"
                  >
                    <Plus size={14} aria-hidden="true" />
                    Adicionar
                  </button>
                )}
              </dd>
            </div>
          </dl>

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
              onClick={() => save()}
              disabled={saving}
              className="h-14 rounded-[14px] bg-lime text-bg text-[14px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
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
