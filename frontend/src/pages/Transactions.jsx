import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Upload, Search, X, ChevronLeft, ChevronRight, Mic, Square } from 'lucide-react';
import {
  getSummary,
  getTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  deleteTransactionOnUnload,
  importTransactions,
} from '../services/transactions';
import {
  scheduleDelete,
  cancelDelete,
  isDeletePending,
  flushDeletes,
} from '../lib/pendingDeletes';
import { getCategories } from '../services/categories';
import TransactionModal from '../components/TransactionModal';
import { useSpeech, isSpeechSupported } from '../hooks/useSpeech';
import TransactionList from '../components/TransactionList';
import { onDataChanged } from '../lib/quickAddEvents';
import ImportStatement from '../components/ImportStatement';
import { TransactionsSkeleton, ListSkeleton } from '../components/Skeleton';
import { showToast, dismissToast, getErrorMessage } from '../lib/toast';
import { formatCurrency } from '../lib/format';
import {
  currentMonthKey,
  shiftMonth,
  formatMonthKey,
  isValidMonthKey,
} from '../lib/months';
import {
  filterTransactions,
  sumTransactions,
  restoreTransaction,
  LIST_PAGE,
  listPage,
} from '../lib/transactionGroups';
import { t, msg, locale } from '../i18n/idioma';

const UNDO_MS = 5000;

const TYPE_FILTERS = [
  { key: 'ALL', label: msg('Todas') },
  { key: 'INCOME', label: msg('Receitas') },
  { key: 'EXPENSE', label: msg('Despesas') },
];

// Mês inicial: o da URL (vindo do Dashboard), senão o mês atual se tiver
// lançamentos, senão o mês mais recente com lançamentos.
// months: meses com lançamentos, do mais recente para o mais antigo.
function initialMonth(param, months) {
  if (param === 'all' || isValidMonthKey(param)) return param;
  const current = currentMonthKey();
  if (months.length === 0 || months.includes(current)) return current;
  return months[0];
}

function Transactions() {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // A tela carrega um mês por vez. O histórico inteiro só vem em "Ver todos"
  // ou durante uma busca. key diz de qual pedido é a lista guardada.
  const [list, setList] = useState({ key: null, items: [] });
  const [months, setMonths] = useState(null); // meses com lançamentos
  const [categories, setCategories] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  // ?importar=1 (atalho da aba Mais e do +) abre a importação, também com a tela já aberta
  const wantsImport = searchParams.get('importar') === '1';
  const [importOpen, setImportOpen] = useState(wantsImport);
  const [importParamSeen, setImportParamSeen] = useState(wantsImport);
  if (wantsImport !== importParamSeen) {
    setImportParamSeen(wantsImport);
    if (wantsImport) setImportOpen(true);
  }
  const [editingTransaction, setEditingTransaction] = useState(null);
  const [filter, setFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  // Buscar falando: no celular é o caminho sem teclado (o campo fica para quem prefere digitar)
  const searchSpeech = useSpeech((text) => {
    setQuery(text.trim().replace(/[.!?]+$/, '').slice(0, 100));
  });
  const canSpeakSearch = isSpeechSupported();
  const [month, setMonth] = useState(null); // definido depois do carregamento

  const categoryId = searchParams.get('category') || '';
  const searchRef = useRef(null);

  // Avisos de "Desfazer" abertos nesta tela: id da transação -> id do aviso
  const undoToasts = useRef(new Map());

  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  // Registrar pelo + do menu também atualiza o Extrato
  useEffect(() => onDataChanged(() => setReloadKey((k) => k + 1)), []);

  // Meses com lançamentos (vem somado do banco) e categorias
  useEffect(() => {
    let ignore = false;
    Promise.all([getSummary(), getCategories()])
      .then(([summary, categoriesData]) => {
        if (ignore) return;
        const keys = summary?.months || [];
        setMonths(keys);
        setCategories(categoriesData);
        setMonth((m) => m ?? initialMonth(searchParams.get('month'), keys));
      })
      .catch((error) => {
        if (ignore) return;
        showToast(getErrorMessage(error, t('Não foi possível carregar as transações.')));
        setMonths([]);
        setMonth((m) => m ?? initialMonth(searchParams.get('month'), []));
      });
    return () => {
      ignore = true;
    };
    // searchParams só é lido na primeira carga, para definir o mês inicial
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadKey]);

  const searching = query.trim().length > 0;
  // O que precisa estar carregado: o mês aberto, ou tudo (busca e "Ver todos")
  const scope = month === null ? null : searching || month === 'all' ? 'all' : month;

  useEffect(() => {
    if (scope === null) return undefined;
    let ignore = false;
    getTransactions(scope === 'all' ? undefined : { month: scope })
      .then((data) => {
        if (ignore) return;
        // Quem está no prazo do "Desfazer" continua escondido mesmo após recarregar
        setList({ key: scope, items: data.filter((tx) => !isDeletePending(tx.id)) });
      })
      .catch((error) => {
        if (ignore) return;
        setList({ key: scope, items: [] });
        showToast(getErrorMessage(error, t('Não foi possível carregar as transações.')));
      });
    return () => {
      ignore = true;
    };
  }, [scope, reloadKey]);

  const transactions = list.items;
  const listLoading = list.key !== scope;
  const loading = months === null || month === null;

  // Ao sair da tela, as exclusões pendentes são enviadas na hora
  // (ao sair da conta, o logout já enviou antes de apagar o token)
  useEffect(() => {
    const toasts = undoToasts.current;
    return () => {
      toasts.forEach((toastId) => dismissToast(toastId)); // o "Desfazer" não vale mais fora desta tela
      toasts.clear();
      flushDeletes();
    };
  }, []);

  // Atalhos vindos do Layout (/ e B) chegam como "state" da navegação.
  // O N (registrar) é tratado no próprio Layout, que abre o registro em qualquer tela.
  const shortcut = loading ? null : location.state?.action;

  // Dar foco num campo é efeito colateral (mexe no DOM): fica no efeito
  useEffect(() => {
    if (!shortcut) return;
    if (shortcut === 'search') searchRef.current?.focus();
    // Limpa o state para o atalho não disparar de novo ao recarregar
    navigate(`${location.pathname}${location.search}`, { replace: true, state: null });
  }, [shortcut, location.key, location.pathname, location.search, navigate]);

  // ?editar=<id> (botão "Editar" do aviso de gasto salvo sozinho): abre a edição dele
  const editId = searchParams.get('editar');
  const [editSeen, setEditSeen] = useState(null);
  if (editId && scope !== null && !listLoading && editSeen !== editId) {
    setEditSeen(editId);
    const found = transactions.find((tx) => String(tx.id) === editId);
    if (found) {
      setEditingTransaction(found);
      setModalOpen(true);
    }
  }
  useEffect(() => {
    if (!editId || editSeen !== editId) return;
    const next = new URLSearchParams(searchParams);
    next.delete('editar');
    setSearchParams(next, { replace: true });
  }, [editId, editSeen, searchParams, setSearchParams]);

  function openEditModal(transaction) {
    setEditingTransaction(transaction);
    setModalOpen(true);
  }

  async function handleSave(data) {
    try {
      if (editingTransaction) {
        await updateTransaction(editingTransaction.id, data);
      } else {
        await createTransaction(data);
      }
      setModalOpen(false);
      showToast(
        editingTransaction ? t('Transação atualizada.') : t('Transação criada.'),
        'success'
      );
      reload();
    } catch (error) {
      console.error('Erro ao salvar transação.');
      showToast(getErrorMessage(error, t('Não foi possível salvar a transação.')));
    }
  }

  // Importação de extrato: devolve true/false para o modal saber se pode fechar
  async function handleImport(payload) {
    try {
      const { imported } = await importTransactions(payload);
      showToast(
        imported === 1
          ? t('{n} transação importada.', { n: imported })
          : t('{n} transações importadas.', { n: imported }),
        'success'
      );
      reload();
      return true;
    } catch (error) {
      console.error('Erro ao importar extrato.');
      showToast(getErrorMessage(error, t('Não foi possível importar o extrato.')));
      return false;
    }
  }

  // Exclusão com "Desfazer": some da lista na hora e só vai para o servidor
  // depois de 5 segundos. Se a pessoa desfizer, nada é enviado.
  const handleDelete = useCallback(
    (id) => {
      const transaction = transactions.find((tx) => tx.id === id);
      if (!transaction) return;

      setList((l) => ({ ...l, items: l.items.filter((tx) => tx.id !== id) }));

      scheduleDelete(id, {
        delay: UNDO_MS,
        remove: async (deleteId) => {
          // Enviou: o "Desfazer" sai da tela (inclusive ao sair da conta)
          dismissToast(undoToasts.current.get(deleteId));
          undoToasts.current.delete(deleteId);
          await deleteTransaction(deleteId);
        },
        removeOnUnload: deleteTransactionOnUnload,
        onFail: (error) => {
          setList((l) => ({ ...l, items: restoreTransaction(l.items, transaction) }));
          showToast(getErrorMessage(error, t('Não foi possível excluir a transação.')));
        },
      });

      const toastId = showToast(t('Transação excluída.'), 'success', {
        duration: UNDO_MS,
        action: {
          label: t('Desfazer'),
          onClick: () => {
            undoToasts.current.delete(id);
            // Se o envio já começou, não há mais o que desfazer
            if (cancelDelete(id)) {
              setList((l) => ({ ...l, items: restoreTransaction(l.items, transaction) }));
            }
          },
        },
      });
      undoToasts.current.set(id, toastId);
    },
    [transactions]
  );

  // Tira o ?importar=1 do endereço para não reabrir ao voltar
  useEffect(() => {
    if (!searchParams.has('importar')) return;
    const next = new URLSearchParams(searchParams);
    next.delete('importar');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  function clearCategory() {
    const next = new URLSearchParams(searchParams);
    next.delete('category');
    setSearchParams(next, { replace: true });
  }

  // Quantas linhas da lista já aparecem (ver LIST_PAGE, mais abaixo)
  const [page, setPage] = useState({ key: null, shown: LIST_PAGE });

  if (loading) {
    return <TransactionsSkeleton />;
  }

  const filtered = filterTransactions(listLoading ? [] : transactions, {
    month,
    query,
    type: filter,
    categoryId,
  });

  // Lista em partes (ver LIST_PAGE): volta ao começo quando muda o período, o filtro ou a busca
  const pageKey = `${list.key}|${month}|${filter}|${categoryId}|${query}`;
  const pageInfo = listPage(filtered.length, page.key === pageKey ? page.shown : LIST_PAGE);
  const totals = sumTransactions(filtered);
  const selectedCategory = categories.find((c) => c.id === categoryId);

  // Limites da navegação: do mês mais antigo com lançamento até o mês atual
  const minMonth = months[months.length - 1] || currentMonthKey();
  const latest = months[0];
  const maxMonth = latest && latest > currentMonthKey() ? latest : currentMonthKey();
  const canPrev = month !== 'all' && month > minMonth;
  const canNext = month !== 'all' && month < maxMonth;

  const emptyLabel =
    month === 'all'
      ? t('Nenhuma transação em todos os meses.')
      : t('Nenhuma transação em {mes}.', { mes: formatMonthKey(month) });

  return (
    <div className="w-full max-w-[760px]">
      {/* Registrar fica no + (menu e barra de baixo); aqui só o que é desta tela */}
      <div className="flex items-start justify-between gap-3 mb-5 md:mb-8">
        <div className="min-w-0">
          <h1 className="font-display text-[22px] font-semibold tracking-tight">
            {t('Extrato')}
          </h1>
        </div>
        <button
          onClick={() => setImportOpen(true)}
          className="shrink-0 min-h-11 flex items-center justify-center gap-2 bg-panel-strong border border-panel-border text-text px-4 rounded-[10px] text-[12.5px] font-semibold transition hover:border-accent/60"
        >
          <Upload size={15} aria-hidden="true" />
          {t('Importar')}
          <span className="hidden sm:inline">{t('extrato')}</span>
        </button>
      </div>

      {/* No celular a lista vai direto na página: caixa dentro de caixa só tira espaço */}
      <div className="md:bg-panel md:border md:border-panel-border md:rounded-[18px] md:backdrop-blur-xl md:p-6">
        {/* Navegação por mês + totais do período */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between mb-5">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setMonth(shiftMonth(month, -1))}
              disabled={!canPrev || searching}
              aria-label={t('Mês anterior')}
              className="w-9 h-9 flex items-center justify-center rounded-[10px] text-muted hover:text-text hover:bg-panel-strong disabled:opacity-30 disabled:hover:bg-transparent transition"
            >
              <ChevronLeft size={18} />
            </button>
            <h2
              className={`font-display text-[15px] sm:text-[17px] font-semibold tracking-tight whitespace-nowrap sm:min-w-[170px] text-center px-1 first-letter:uppercase ${
                searching ? 'text-muted' : ''
              }`}
              aria-live="polite"
            >
              {month === 'all' || searching ? t('Todos os meses') : formatMonthKey(month)}
            </h2>
            <button
              type="button"
              onClick={() => setMonth(shiftMonth(month, 1))}
              disabled={!canNext || searching}
              aria-label={t('Próximo mês')}
              className="w-9 h-9 flex items-center justify-center rounded-[10px] text-muted hover:text-text hover:bg-panel-strong disabled:opacity-30 disabled:hover:bg-transparent transition"
            >
              <ChevronRight size={18} />
            </button>
            <button
              type="button"
              onClick={() => setMonth(month === 'all' ? initialMonth(null, months) : 'all')}
              disabled={searching}
              className="ml-auto lg:ml-1 whitespace-nowrap text-[11.5px] text-muted hover:text-text px-2.5 py-1.5 rounded-full hover:bg-panel-strong transition disabled:opacity-30"
            >
              {month === 'all' ? t('Ver por mês') : t('Ver todos')}
            </button>
          </div>

          <dl
            aria-busy={listLoading}
            className={`grid grid-cols-3 gap-4 lg:gap-8 text-right lg:text-left transition-opacity ${
              listLoading ? 'opacity-40' : ''
            }`}
          >
            <div className="text-left">
              <dt className="text-[10.5px] text-muted">{t('Entradas')}</dt>
              <dd className="money num text-[14px] font-semibold text-pos">
                {formatCurrency(totals.income)}
              </dd>
            </div>
            <div className="text-left">
              <dt className="text-[10.5px] text-muted">{t('Saídas')}</dt>
              <dd className="money num text-[14px] font-semibold">
                {formatCurrency(totals.expense)}
              </dd>
            </div>
            <div className="text-left">
              <dt className="text-[10.5px] text-muted">
                {month === 'all' || searching ? t('Resultado') : t('Resultado do mês')}
              </dt>
              <dd
                className={`money num text-[14px] font-semibold ${
                  totals.net >= 0 ? 'text-text' : 'text-neg'
                }`}
              >
                {totals.net < 0 ? '-' : ''}
                {formatCurrency(Math.abs(totals.net))}
              </dd>
            </div>
          </dl>
        </div>

        {/* Busca e filtros */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-2 pb-4 border-b border-panel-border">
          <div className="flex-1 sm:max-w-sm">
            <div className="relative">
              <Search
                size={14}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
                aria-hidden="true"
              />
              <label htmlFor="transaction-search" className="sr-only">
                {t('Buscar pela descrição')}
              </label>
              <input
                id="transaction-search"
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setQuery('');
                    e.currentTarget.blur();
                  }
                }}
                placeholder={searchSpeech.listening ? searchSpeech.interim || t('Ouvindo…') : t('Buscar pela descrição')}
                maxLength={100}
                className="w-full bg-panel-strong border border-panel-border rounded-[10px] pl-9 pr-12 py-2.5 text-[12.5px] text-text placeholder:text-muted outline-none transition focus:border-accent/60"
              />
              {canSpeakSearch && (
                <button
                  type="button"
                  onClick={() => (searchSpeech.listening ? searchSpeech.stop() : searchSpeech.start())}
                  aria-pressed={searchSpeech.listening}
                  aria-label={searchSpeech.listening ? t('Parar de ouvir') : t('Buscar falando')}
                  className={`md:hidden absolute right-0 top-1/2 -translate-y-1/2 h-11 w-11 flex items-center justify-center rounded-[10px] text-accent ${
                    searchSpeech.listening ? 'mic-pulse' : ''
                  }`}
                >
                  {searchSpeech.listening ? <Square size={14} aria-hidden="true" /> : <Mic size={17} aria-hidden="true" />}
                </button>
              )}
              {!searching && (
                <kbd className="hidden md:block absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] text-muted border border-panel-border rounded px-1.5 py-0.5">
                  B
                </kbd>
              )}
            </div>
            {/* Aviso fora da caixa: dentro dela empurrava a lupa e o microfone */}
            {searchSpeech.error && !searchSpeech.listening && (
              <p role="alert" className="mt-1.5 text-[11.5px] text-warn">
                {searchSpeech.error}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selectedCategory && (
              <button
                type="button"
                onClick={clearCategory}
                className="flex items-center gap-1.5 text-[11.5px] md:text-[10.5px] pl-3 pr-2 py-1.5 md:py-1 rounded-full bg-accent text-bg font-semibold"
              >
                {selectedCategory.name}
                <X size={12} aria-hidden="true" />
                <span className="sr-only">{t('(remover filtro de categoria)')}</span>
              </button>
            )}
            {TYPE_FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                aria-pressed={filter === f.key}
                className={`text-[11.5px] md:text-[10.5px] px-3 py-1.5 md:px-2.5 md:py-1 rounded-full transition ${
                  filter === f.key
                    ? 'bg-panel-strong text-text'
                    : 'text-muted hover:text-text'
                }`}
              >
                {t(f.label)}
              </button>
            ))}
          </div>
        </div>

        {listLoading ? (
          <div className="py-4">
            <ListSkeleton rows={4} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-[13px] text-text">
              {searching
                ? t('Nenhuma transação com “{busca}”.', { busca: query.trim() })
                : emptyLabel}
            </p>
            <p className="text-[12px] text-muted mt-1">
              {searching
                ? t('Tente outra palavra ou limpe a busca.')
                : t('Toque no + para lançar.')}
            </p>
          </div>
        ) : (
          <>
            <TransactionList
              transactions={filtered.slice(0, pageInfo.shown)}
              onEdit={openEditModal}
              onDelete={handleDelete}
            />
            {pageInfo.rest > 0 && (
              <button
                type="button"
                onClick={() => setPage({ key: pageKey, shown: pageInfo.shown + LIST_PAGE })}
                className="mt-4 min-h-12 w-full rounded-[12px] border border-panel-border text-[14px] font-medium transition hover:border-accent/50 active:bg-white/[0.05]"
              >
                {t('Mostrar mais {n}', { n: pageInfo.next })}{' '}
                <span className="text-muted">{t('· faltam {n}', { n: pageInfo.rest.toLocaleString(locale()) })}</span>
              </button>
            )}
          </>
        )}
      </div>

      <ImportStatement
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImport}
        categories={categories}
      />

      <TransactionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSave}
        onDelete={(id) => {
          setModalOpen(false);
          handleDelete(id);
        }}
        categories={categories}
        transactions={transactions}
        transaction={editingTransaction}
      />

    </div>
  );
}

export default Transactions;
