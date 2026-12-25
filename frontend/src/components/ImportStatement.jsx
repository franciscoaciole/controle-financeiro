import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  AlertTriangle,
  ChevronLeft,
  Check,
  Smartphone,
  Monitor,
  ArrowLeftRight,
  BadgeCheck,
  Info,
  Loader2,
} from 'lucide-react';
import { getTransactions } from '../services/transactions';
import { isDeletePending } from '../lib/pendingDeletes';
import { getErrorMessage } from '../lib/toast';
import Modal from './Modal';
import {
  parseStatement,
  decodeStatementBytes,
  deriveRows,
  propagateCategory,
  rowsToPayload,
  BANK_NAMES,
} from '../lib/statementParser';
import { BANK_GUIDES, FORMAT_TIPS, getBankGuide } from '../lib/bankGuides';
import { CategoryIcon } from '../lib/categoryIcons';
import { formatCurrency } from '../lib/format';
import { formatISODate } from '../lib/dates';
import { t } from '../i18n/idioma';

const MAX_FILE_BYTES = 1024 * 1024; // 1 MB
const ACCEPT = '.csv,.ofx,.txt,text/csv';

// Remontado a cada abertura: estado limpo sem useEffect.
function ImportStatement({ isOpen, ...props }) {
  if (!isOpen) return null;
  return <ImportFlow {...props} />;
}

// Abre o seletor de arquivo (label + input escondido: funciona com toque e teclado)
function FilePicker({ onFile, className, children }) {
  return (
    <label className={`cursor-pointer focus-within:ring-2 focus-within:ring-lime/60 ${className}`}>
      {children}
      <input type="file" accept={ACCEPT} onChange={onFile} className="sr-only" />
    </label>
  );
}

function ImportFlow({ onClose, onImport, categories }) {
  // Passos: escolher o banco → como baixar → conferir
  const [step, setStep] = useState('bank');
  const [bankId, setBankId] = useState(null);
  const [mode, setMode] = useState('app');

  const [loading, setLoading] = useState(false);
  const [parsed, setParsed] = useState(null); // { fileName, rows, skipped, bank, source }
  const [existing, setExisting] = useState([]);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const [inverted, setInverted] = useState(false);
  const [overrides, setOverrides] = useState({});
  const [selection, setSelection] = useState({});
  const [filter, setFilter] = useState('all');
  const [pickerFor, setPickerFor] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const guide = getBankGuide(bankId);

  const rows = useMemo(
    () =>
      parsed
        ? deriveRows({
            baseRows: parsed.rows,
            inverted,
            categories,
            existing,
            history,
            overrides,
            selection,
            source: parsed.source,
          })
        : [],
    [parsed, inverted, categories, existing, history, overrides, selection]
  );

  const payload = useMemo(() => rowsToPayload(rows), [rows]);
  const missing = rows.filter((r) => r.selected && !r.categoryId);
  const repeated = rows.filter((r) => r.duplicate);
  const visible = filter === 'missing' ? missing : filter === 'repeated' ? repeated : rows;
  const pickerRow = pickerFor === null ? null : rows.find((r) => r.id === pickerFor);

  function chooseBank(id) {
    const g = getBankGuide(id);
    setBankId(id);
    setMode(g.app ? 'app' : 'web');
    setError('');
    setStep('guide');
  }

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // permite escolher o mesmo arquivo de novo
    if (!file) return;

    setError('');
    if (/\.pdf$/i.test(file.name)) {
      setError(t('PDF não dá pra importar. Baixe o extrato em OFX ou CSV.'));
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(t('Arquivo grande demais (máximo de 1 MB). Escolha um período menor no banco.'));
      return;
    }

    setLoading(true);
    try {
      const result = parseStatement(decodeStatementBytes(await file.arrayBuffer()));
      if (!result.ok) {
        setError(result.message);
        return;
      }
      // O que já existe nas datas do arquivo (para marcar repetidos) e os últimos lançamentos
      // (para repetir a categoria que a pessoa costuma usar)
      const days = result.rows.map((r) => r.date).sort();
      const [already, recent] = await Promise.all([
        getTransactions({ from: days[0], to: days[days.length - 1] }),
        getTransactions({ limit: 200 }).catch(() => []),
      ]);
      setExisting(already.filter((tx) => !isDeletePending(tx.id)));
      setHistory(Array.isArray(recent) ? recent : []);
      setParsed({ fileName: file.name, ...result });
      setInverted(false);
      setOverrides({});
      setSelection({});
      setFilter('all');
      setPickerFor(null);
      setStep('review');
    } catch (err) {
      console.error('Erro ao ler extrato.');
      setError(getErrorMessage(err, t('Não foi possível ler o arquivo. Tente de novo.')));
    } finally {
      setLoading(false);
    }
  }

  function toggleRow(row) {
    setSelection((s) => ({ ...s, [row.id]: !row.selected }));
  }

  function chooseCategory(categoryId) {
    setOverrides((current) => propagateCategory(rows, pickerFor, categoryId, current));
    setSelection((s) => ({ ...s, [pickerFor]: true }));
    setPickerFor(null);
  }

  async function handleSubmit() {
    if (isSubmitting || payload.length === 0) return;
    setIsSubmitting(true);
    try {
      const imported = await onImport(payload);
      if (imported) onClose();
    } finally {
      setIsSubmitting(false);
    }
  }

  const titles = {
    bank: t('Importar extrato'),
    guide: guide
      ? guide.id === 'outro'
        ? t('Extrato do seu banco')
        : t('Extrato do {banco}', { banco: guide.name })
      : t('Como baixar'),
    review: t('Conferir antes de importar'),
  };

  return (
    <Modal
      title={titles[step]}
      onClose={onClose}
      variant="sheet"
      className="max-w-lg flex flex-col px-5 pt-5 md:px-6"
      headerClassName="mb-4"
    >
      {error && (
        <p
          role="alert"
          className="flex items-start gap-2 text-[12.5px] text-neg mb-3 rounded-[10px] bg-neg/10 px-3 py-2.5"
        >
          <AlertTriangle size={15} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}

      {loading && (
        <p className="flex items-center gap-2 text-[12.5px] text-muted mb-3" role="status">
          <Loader2 size={15} className="animate-spin" aria-hidden="true" /> {t('Lendo o arquivo…')}
        </p>
      )}

      {step === 'bank' && <BankStep onChoose={chooseBank} onFile={handleFile} />}

      {step === 'guide' && guide && (
        <GuideStep
          guide={guide}
          mode={mode}
          onMode={setMode}
          onBack={() => setStep('bank')}
          onFile={handleFile}
        />
      )}

      {step === 'review' && parsed && !pickerRow && (
        <ReviewStep
          parsed={parsed}
          rows={visible}
          total={rows.length}
          missing={missing.length}
          repeated={repeated.length}
          filter={filter}
          onFilter={setFilter}
          inverted={inverted}
          onInvert={() => setInverted((v) => !v)}
          onToggle={toggleRow}
          onPick={setPickerFor}
          categories={categories}
          onFile={handleFile}
          payloadCount={payload.length}
          isSubmitting={isSubmitting}
          onSubmit={handleSubmit}
        />
      )}

      {step === 'review' && pickerRow && (
        <CategoryPicker
          row={pickerRow}
          categories={categories.filter((c) => c.type === pickerRow.kind)}
          onChoose={chooseCategory}
          onBack={() => setPickerFor(null)}
        />
      )}
    </Modal>
  );
}

function BankStep({ onChoose, onFile }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-muted leading-relaxed">
        {t('Escolha seu banco que eu mostro onde baixar o extrato. O arquivo é lido aqui no aparelho e nada é salvo antes de você conferir.')}
      </p>
      <ul className="grid grid-cols-2 gap-2.5" aria-label={t('Bancos')}>
        {BANK_GUIDES.map((b) => (
          <li key={b.id}>
            <button
              type="button"
              onClick={() => onChoose(b.id)}
              className="w-full min-h-14 flex items-center gap-3 rounded-[12px] border border-panel-border bg-panel-strong px-3 text-left text-[13.5px] text-text transition hover:border-lime/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60"
            >
              <span
                aria-hidden="true"
                className="grid place-items-center w-8 h-8 rounded-full bg-white/[0.07] font-mono text-[11px] text-muted flex-shrink-0"
              >
                {b.initials}
              </span>
              <span className="truncate">{t(b.name)}</span>
            </button>
          </li>
        ))}
      </ul>
      <FilePicker
        onFile={onFile}
        className="flex items-center justify-center gap-2 min-h-12 rounded-[12px] border border-dashed border-white/20 text-[13.5px] text-text transition hover:border-lime/60"
      >
        <Upload size={16} aria-hidden="true" /> {t('Já tenho o arquivo')}
      </FilePicker>
    </div>
  );
}

function GuideStep({ guide, mode, onMode, onBack, onFile }) {
  const both = guide.app && guide.web;
  const steps = (mode === 'app' ? guide.app : guide.web) || guide.web || guide.app;

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={onBack}
        className="self-start -ml-2 -mt-2 inline-flex items-center gap-1 min-h-11 px-2 text-[13px] text-muted hover:text-text"
      >
        <ChevronLeft size={16} aria-hidden="true" /> {t('Trocar banco')}
      </button>

      {both && (
        <div className="grid grid-cols-2 gap-1 rounded-full bg-white/[0.05] p-1" role="group" aria-label={t('Onde baixar')}>
          {[
            ['app', t('No app'), Smartphone],
            ['web', t('No computador'), Monitor],
          ].map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => onMode(id)}
              className={`min-h-11 inline-flex items-center justify-center gap-2 rounded-full text-[13px] transition ${
                mode === id ? 'bg-lime text-bg font-semibold' : 'text-muted hover:text-text'
              }`}
            >
              <Icon size={15} aria-hidden="true" /> {label}
            </button>
          ))}
        </div>
      )}

      <p
        className={`inline-flex items-center gap-1.5 self-start rounded-full px-2.5 py-1 text-[11px] ${
          guide.official ? 'bg-pos/10 text-pos' : 'bg-white/[0.06] text-muted'
        }`}
      >
        {guide.official ? <BadgeCheck size={13} aria-hidden="true" /> : <Info size={13} aria-hidden="true" />}
        {guide.official ? t('Passos da página de ajuda do banco') : t('Passo geral: os nomes dos menus mudam')}
      </p>

      <ol className="flex flex-col gap-3">
        {steps.map((text, i) => (
          <li key={text} className="flex gap-3 text-[14px] leading-snug text-text">
            <span
              aria-hidden="true"
              className="grid place-items-center w-7 h-7 rounded-full bg-lime/15 text-lime font-mono text-[12px] flex-shrink-0"
            >
              {i + 1}
            </span>
            <span className="pt-1">{t(text)}</span>
          </li>
        ))}
      </ol>

      {guide.note && <p className="text-[12.5px] text-muted leading-relaxed">{t(guide.note)}</p>}

      <ul className="flex flex-col gap-1.5 rounded-[12px] border border-panel-border p-3" aria-label={t('Qual formato escolher')}>
        {FORMAT_TIPS.map((tip) => (
          <li key={tip.format} className="text-[12px] text-muted leading-snug">
            <span className={`font-mono mr-1.5 ${tip.format === 'PDF' ? 'text-neg' : 'text-text'}`}>{tip.format}</span>
            {t(tip.text)}
          </li>
        ))}
      </ul>

      <div className="sticky bottom-0 -mx-5 md:-mx-6 px-5 md:px-6 pt-3 bg-[#111115]">
        <FilePicker
          onFile={onFile}
          className="flex items-center justify-center gap-2 min-h-12 rounded-[12px] bg-lime text-bg text-[14px] font-semibold transition hover:opacity-90"
        >
          <Upload size={16} aria-hidden="true" /> {t('Já baixei, escolher o arquivo')}
        </FilePicker>
      </div>
    </div>
  );
}

function Tag({ tone = 'muted', children }) {
  const tones = {
    muted: 'bg-white/[0.06] text-muted',
    warn: 'bg-warn/10 text-warn',
    neg: 'bg-neg/10 text-neg',
  };
  return <span className={`rounded-full px-2 py-0.5 text-[10.5px] ${tones[tone]}`}>{children}</span>;
}

function ReviewStep({
  parsed,
  rows,
  total,
  missing,
  repeated,
  filter,
  onFilter,
  inverted,
  onInvert,
  onToggle,
  onPick,
  categories,
  onFile,
  payloadCount,
  isSubmitting,
  onSubmit,
}) {
  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const bankName = parsed.bank ? BANK_NAMES[parsed.bank] : null;
  const what = parsed.source === 'card' ? t('fatura do cartão') : t('extrato da conta');
  const count = total === 1 ? t('{n} lançamento', { n: total }) : t('{n} lançamentos', { n: total });
  const skipped =
    parsed.skipped === 1
      ? t('{n} linha de saldo ignorada', { n: parsed.skipped })
      : t('{n} linhas de saldo ignoradas', { n: parsed.skipped });

  const filters = [
    ['all', t('Todos · {n}', { n: total })],
    ['missing', t('Sem categoria · {n}', { n: missing })],
    ['repeated', t('Repetidos · {n}', { n: repeated })],
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[12.5px] text-muted leading-snug pt-0.5">
          {bankName ? `${bankName} · ` : ''}
          {what} · {count}
          {parsed.skipped > 0 && ` · ${skipped}`}
        </p>
        <FilePicker
          onFile={onFile}
          className="text-[12.5px] text-lime whitespace-nowrap min-h-11 -mt-3 inline-flex items-center rounded-full"
        >
          {t('Trocar arquivo')}
        </FilePicker>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label={t('Filtrar lista')}>
        {filters.map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => onFilter(id)}
            className={`min-h-10 whitespace-nowrap rounded-full border px-3.5 text-[12.5px] transition ${
              filter === id ? 'border-lime bg-lime/10 text-lime' : 'border-panel-border text-muted hover:text-text'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {rows.length === 0 ? (
        <p className="text-[13px] text-muted py-6 text-center">{t('Nada nesse filtro.')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rows.map((row) => {
            const cat = byId.get(row.categoryId);
            return (
              <li
                key={row.id}
                className={`rounded-[12px] border p-3 flex gap-3 transition ${
                  row.selected ? 'border-panel-border bg-panel-strong' : 'border-transparent bg-white/[0.02] opacity-60'
                }`}
              >
                <button
                  type="button"
                  aria-pressed={row.selected}
                  aria-label={t('Importar {descricao}', { descricao: row.description })}
                  onClick={() => onToggle(row)}
                  className="grid place-items-center w-11 h-11 -m-1.5 flex-shrink-0 rounded-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60"
                >
                  <span
                    className={`grid place-items-center w-6 h-6 rounded-[7px] border ${
                      row.selected ? 'bg-lime border-lime text-bg' : 'border-white/25'
                    }`}
                  >
                    {row.selected && <Check size={15} strokeWidth={3} aria-hidden="true" />}
                  </span>
                </button>

                <div className="flex-1 min-w-0 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[13.5px] text-text truncate">{row.description}</p>
                      <p className="text-[11.5px] text-muted">{formatISODate(row.date)}</p>
                    </div>
                    <span
                      className={`num text-[13.5px] font-semibold whitespace-nowrap ${
                        row.kind === 'INCOME' ? 'text-pos' : 'text-text'
                      }`}
                    >
                      {row.kind === 'INCOME' ? '+' : '−'}
                      {formatCurrency(row.amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onPick(row.id)}
                      data-pick={row.id}
                      aria-label={
                        cat
                          ? t('Categoria de {descricao}: {categoria}. Trocar', { descricao: row.description, categoria: cat.name })
                          : t('Categoria de {descricao}: nenhuma. Trocar', { descricao: row.description })
                      }
                      className={`min-h-9 inline-flex items-center gap-1.5 rounded-full border px-3 text-[12.5px] transition ${
                        cat
                          ? 'border-panel-border text-text hover:border-lime/50'
                          : row.selected
                            ? 'border-warn/60 text-warn'
                            : 'border-panel-border text-muted'
                      }`}
                    >
                      {cat ? (
                        <>
                          <CategoryIcon name={cat.name} size={14} aria-hidden="true" /> {cat.name}
                        </>
                      ) : (
                        t('Escolher categoria')
                      )}
                    </button>
                    {cat && row.suggested && <Tag>{t('sugerida')}</Tag>}
                    {row.duplicateKind === 'same' && <Tag tone="neg">{t('já lançado')}</Tag>}
                    {row.duplicateKind === 'similar' && <Tag tone="warn">{t('parecido com um já lançado')}</Tag>}
                    {row.cardPayment && <Tag>{t('pagamento da fatura')}</Tag>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <button
        type="button"
        onClick={onInvert}
        aria-pressed={inverted}
        className="self-start inline-flex items-center gap-2 min-h-11 text-[12.5px] text-muted hover:text-text"
      >
        <ArrowLeftRight size={15} aria-hidden="true" />
        {inverted ? t('Desfazer a troca de entradas e saídas') : t('Entradas e saídas trocadas? Inverter')}
      </button>

      <div className="sticky bottom-0 -mx-5 md:-mx-6 px-5 md:px-6 pt-3 bg-[#111115] flex flex-col gap-2">
        {missing > 0 && (
          <p className="text-[12px] text-warn">
            {missing === 1
              ? t('{n} marcado está sem categoria. Escolha uma ou desmarque.', { n: missing })
              : t('{n} marcados estão sem categoria. Escolha uma ou desmarque.', { n: missing })}
          </p>
        )}
        <button
          type="button"
          onClick={onSubmit}
          disabled={isSubmitting || payloadCount === 0}
          className="min-h-12 rounded-[12px] bg-lime text-bg text-[14px] font-semibold transition hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isSubmitting
            ? t('Importando…')
            : payloadCount === 1
              ? t('Importar {n} lançamento', { n: payloadCount })
              : t('Importar {n} lançamentos', { n: payloadCount })}
        </button>
      </div>
    </div>
  );
}

function CategoryPicker({ row, categories, onChoose, onBack }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current?.querySelector('ul button')?.focus();
    return () => {
      // devolve o foco para o botão de categoria da linha
      requestAnimationFrame(() => document.querySelector(`[data-pick="${row.id}"]`)?.focus());
    };
  }, [row.id]);

  return (
    <div
      ref={ref}
      className="flex flex-col gap-3"
      onKeyDown={(e) => {
        // Esc volta para a lista em vez de fechar tudo
        if (e.key === 'Escape') {
          e.stopPropagation();
          onBack();
        }
      }}
    >
      <button
        type="button"
        onClick={onBack}
        className="self-start -ml-2 -mt-2 inline-flex items-center gap-1 min-h-11 px-2 text-[13px] text-muted hover:text-text"
      >
        <ChevronLeft size={16} aria-hidden="true" /> {t('Voltar para a lista')}
      </button>
      <p className="text-[13px] text-muted">
        {t('Categoria de')} <span className="text-text">{row.description}</span>
        <span className="block text-[11.5px] mt-0.5">{t('Vale também para os outros com o mesmo nome.')}</span>
      </p>
      <ul className="grid grid-cols-2 gap-2">
        {categories.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onChoose(c.id)}
              aria-pressed={row.categoryId === c.id}
              className={`w-full min-h-12 flex items-center gap-2.5 rounded-[12px] border px-3 text-left text-[13px] transition focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60 ${
                row.categoryId === c.id
                  ? 'border-lime bg-lime/10 text-lime'
                  : 'border-panel-border bg-panel-strong text-text hover:border-lime/50'
              }`}
            >
              <CategoryIcon name={c.name} size={16} aria-hidden="true" />
              <span className="truncate">{c.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default ImportStatement;
