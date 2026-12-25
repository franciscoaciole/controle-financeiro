import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { House, Receipt, ChartColumn, Ellipsis, Plus, LogOut, Eye, EyeOff, Keyboard, FlaskConical, ArrowLeft, Languages } from 'lucide-react';
import { toggleHidden } from '../lib/privacy';
import { shortcutFor } from '../lib/shortcuts';
import { useHideValues } from '../hooks/useHideValues';
import ShortcutsHelp from './ShortcutsHelp';
import Avatar from './Avatar';
import { useProfile } from '../hooks/useProfile';
import { displayName } from '../lib/greeting';
import QuickAddSheet from './QuickAddSheet';
import { getTransactions } from '../services/transactions';
import { getCategories } from '../services/categories';
import { openQuickAdd, onOpenQuickAdd, notifyDataChanged } from '../lib/quickAddEvents';
import { takeSharedReceipt, canAutoSaveShared, cleanSharedText, sharedTextFromUrl, receiptFromTransfer, transferHasReceipt } from '../lib/sharedReceipt';
import { shortcutKeyFromUrl, isStandalone } from '../lib/shortcutKey';
import { checkShortcutKey, saveLanguage } from '../services/account';
import { showToast, getErrorMessage } from '../lib/toast';
import { t, getLang } from '../i18n/idioma';
import LanguageSwitch from './LanguageSwitch';

// Botão do olho: esconde ou mostra todos os valores em reais
function PrivacyButton({ className = '', showLabel = false }) {
  const hidden = useHideValues();
  const label = hidden ? t('Mostrar valores') : t('Esconder valores');
  const Icon = hidden ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={toggleHidden}
      aria-pressed={hidden}
      aria-label={showLabel ? undefined : label}
      title={`${label} (H)`}
      className={`flex items-center gap-2 text-muted hover:text-text transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 rounded-lg ${className}`}
    >
      <Icon size={showLabel ? 14 : 17} />
      {showLabel && label}
    </button>
  );
}

function Layout({ children }) {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [helpOpen, setHelpOpen] = useState(false);

  // Atalhos de teclado do app inteiro
  useEffect(() => {
    function handleKeyDown(e) {
      const modalOpen = Boolean(document.querySelector('[role="dialog"]'));
      const action = shortcutFor(e, { modalOpen });
      if (!action) return;
      e.preventDefault();

      if (action === 'toggle-values') toggleHidden();
      else if (action === 'help') setHelpOpen(true);
      else if (action === 'new-transaction') openQuickAdd();
      else navigate('/transactions', { state: { action } });
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [navigate]);

  // Quatro destinos e o + no meio: o registro fica a um toque de qualquer tela
  const navItems = [
    { to: '/dashboard', label: t('Hoje'), icon: House },
    { to: '/transactions', label: t('Extrato'), icon: Receipt },
    { to: '/month', label: t('Mês'), icon: ChartColumn },
    { to: '/more', label: t('Mais'), icon: Ellipsis, also: ['/categories', '/perfil'] },
  ];
  const isActiveItem = (item) => location.pathname === item.to || item.also?.includes(location.pathname);

  // Registro aberto pelo +: carrega categorias e os 200 lançamentos mais recentes
  // (bastam para os valores frequentes e a ordem das categorias)
  const [quickAdd, setQuickAdd] = useState(null);
  useEffect(
    () =>
      onOpenQuickAdd(async ({ type, voice, receipt }) => {
        try {
          const [categories, transactions] = await Promise.all([getCategories(), getTransactions({ limit: 200 })]);
          setQuickAdd({ id: Date.now(), type, voice, receipt, categories, transactions });
        } catch (error) {
          showToast(getErrorMessage(error, t('Não foi possível abrir o registro.')));
        }
      }),
    []
  );

  // Comprovante compartilhado do app do banco: abre o registro já com ele
  useEffect(() => {
    let active = true;
    const fromShare = location.search.includes('compartilhado=1');
    takeSharedReceipt().then((shared) => {
      // Salva direto só no app instalado, aberto agora pelo compartilhar do sistema.
      // Numa aba comum, ou com item antigo esperando, pode ter sido outro site
      // postando: abre o cartão de conferir.
      if (!active || !shared) return;
      const auto = canAutoSaveShared({ standalone: isStandalone(), fromShare, savedAt: shared.savedAt });
      openQuickAdd('EXPENSE', false, { file: shared.file, text: shared.text, auto });
    });
    if (location.search.includes('compartilhado=1')) navigate(location.pathname, { replace: true });
    return () => {
      active = false;
    };
    // só ao abrir o app
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Atalho do iPhone: /registrar?texto=... abre o mesmo cartão de conferir.
  // O texto vem de fora, então é limpo e cortado, e nada é salvo sem o toque em Salvar.
  // Sem texto no endereço (atalho que só copia, ou montado diferente), o registro
  // abre oferecendo colar o que o atalho copiou: um toque, sem digitar.
  // Salvar direto só com a chave pessoal do atalho (Mais > Atalho do iPhone):
  // sem ela, um link de outra pessoa abre o cartão de conferir, nunca salva.
  useEffect(() => {
    if (location.pathname !== '/registrar') return;
    const text = cleanSharedText(sharedTextFromUrl(location.search, location.hash));
    const key = shortcutKeyFromUrl(location.search, location.hash);
    // Tira a chave e o texto do endereço antes de qualquer espera
    navigate('/dashboard', { replace: true });
    checkShortcutKey(key).then((valid) => {
      const flags = { auto: valid, keyMissing: !valid };
      openQuickAdd('EXPENSE', false, text ? { text, ...flags } : { paste: true, ...flags });
    });
  }, [location.pathname, location.search, location.hash, navigate]);

  // Computador: colar o print (Ctrl+V) ou arrastar a imagem pra tela abre o registro com ele
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    // Outra janela aberta (ex.: importar extrato) cuida dos próprios arquivos
    const otherDialogOpen = () =>
      Array.from(document.querySelectorAll('[role="dialog"]')).some((el) => !el.closest('[data-quick-add]'));

    function handlePaste(event) {
      const file = receiptFromTransfer(event.clipboardData);
      if (!file || otherDialogOpen()) return;
      event.preventDefault();
      openQuickAdd('EXPENSE', false, { file });
    }

    let depth = 0;
    function handleDragEnter(event) {
      if (!transferHasReceipt(event.dataTransfer) || otherDialogOpen()) return;
      depth += 1;
      setDragging(true);
    }
    function handleDragOver(event) {
      if (transferHasReceipt(event.dataTransfer) && !otherDialogOpen()) event.preventDefault();
    }
    function handleDragLeave() {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    }
    function handleDrop(event) {
      depth = 0;
      setDragging(false);
      const file = receiptFromTransfer(event.dataTransfer);
      if (!file || otherDialogOpen()) return;
      event.preventDefault();
      openQuickAdd('EXPENSE', false, { file });
    }

    window.addEventListener('paste', handlePaste);
    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    return () => {
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
    };
  }, []);

  // Título da aba por página: ajuda no histórico, nas abas e em leitores de tela
  const pageLabel =
    location.pathname === '/categories' ? t('Categorias') : location.pathname === '/perfil' ? t('Perfil') : navItems.find(isActiveItem)?.label;
  useEffect(() => {
    document.title = pageLabel ? `${pageLabel} · Finan+` : 'Finan+';
  }, [pageLabel]);

  // Conta guarda o idioma do app (o Layout é refeito a cada troca de idioma):
  // assim o e-mail semanal, que sai sem o app aberto, vem no idioma certo
  const userId = user && !user.demo ? user.id : null;
  useEffect(() => {
    if (userId) saveLanguage(getLang(), userId);
  }, [userId]);

  const { profile } = useProfile();
  const shownName = displayName(profile, user) || user?.name || '';
  const isDemo = Boolean(user?.demo);

  // Saindo da demo, a pessoa volta para a página inicial (ou vai criar a conta)
  async function handleLogout(next) {
    await logout();
    if (isDemo) navigate(typeof next === 'string' ? next : '/', { replace: true });
  }

  // Na demo, a marca faz o mesmo que "Voltar ao site": encerra a demo e limpa os dados
  const leaveDemoFromBrand = (event) => {
    if (!isDemo) return;
    event.preventDefault();
    handleLogout('/');
  };

  return (
    <div className="flex min-h-dvh bg-bg text-text font-sans">
      {/* Sidebar: só em telas médias pra cima */}
      <aside className="hidden md:flex w-[232px] flex-shrink-0 border-r border-panel-border p-[28px_18px] flex-col">
        {/* Brand */}
        {/* Na demo a marca leva de volta ao site; com conta, ao Hoje */}
        <Link
          to={isDemo ? '/' : '/dashboard'}
          onClick={leaveDemoFromBrand}
          aria-label={isDemo ? t('Voltar ao site do Finan+') : t('Finan+, ir para Hoje')}
          className="flex items-center gap-[9px] px-2 mb-8 self-start rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
        >
          <img src="/logo.svg" alt="" className="w-9 h-9 flex-shrink-0" />
          <span className="font-display font-semibold text-[16.5px] tracking-tight">
            Finan+
          </span>
        </Link>

        {/* Registrar: a ação principal, em destaque */}
        <button
          type="button"
          onClick={() => openQuickAdd()}
          title={`${t('Registrar')} (N)`}
          className="mb-5 h-11 rounded-[12px] bg-lime text-bg text-[13.5px] font-semibold flex items-center justify-center gap-2 transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
        >
          <Plus size={17} aria-hidden="true" />
          {t('Registrar')}
        </button>

        {/* Navegação */}
        <nav className="flex flex-col gap-0.5 mb-6">
          {navItems.map((item) => {
            const isActive = isActiveItem(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`flex items-center gap-[11px] px-[10px] py-[9px] rounded-[10px] text-[13px] font-medium relative ${
                  isActive
                    ? 'bg-panel-strong text-text'
                    : 'text-muted hover:text-text'
                }`}
              >
                {isActive && (
                  <span className="absolute -left-[18px] top-1/2 -translate-y-1/2 w-[3px] h-4 bg-lime rounded-full" />
                )}
                <Icon size={16} className={isActive ? 'text-lime' : 'text-muted'} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Footer: preferências, usuário e logout */}
        <div className="mt-auto flex flex-col gap-2">
          <div className="flex flex-col gap-0.5 mb-1">
            <PrivacyButton showLabel className="px-[10px] py-2 text-[12.5px]" />
            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              title={`${t('Atalhos do teclado')} (?)`}
              className="flex items-center gap-2 px-[10px] py-2 rounded-lg text-[12.5px] text-muted hover:text-text transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <Keyboard size={14} />
              {t('Atalhos do teclado')}
            </button>
            {/* Idioma: a sigla abre a lista para cima, sem sair da tela */}
            <div className="flex items-center justify-between pl-[10px]">
              <span className="flex items-center gap-2 text-[12.5px] text-muted">
                <Languages size={14} aria-hidden="true" />
                {t('Idioma')}
              </span>
              <LanguageSwitch up />
            </div>
          </div>
          <Link
            to="/perfil"
            className="flex items-center gap-[10px] p-[10px] rounded-xl bg-panel border border-panel-border hover:border-accent/40 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <Avatar name={shownName} version={profile?.avatarUpdatedAt} size={32} />
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{shownName}</p>
              <p className="text-[10.5px] text-muted">{isDemo ? t('Demonstração') : t('Seu perfil')}</p>
            </div>
          </Link>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-[10px] py-2 rounded-lg text-[12.5px] text-muted hover:text-neg transition"
          >
            <LogOut size={14} />
            {isDemo ? t('Sair da demonstração') : t('Sair')}
          </button>
        </div>
      </aside>

      {/* Coluna principal */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Topo fixo: barra do celular + aviso da demo (os dois ficam à vista ao rolar) */}
        <div className="sticky top-0 z-40">
        <header
          className="md:hidden relative z-10 flex items-center justify-between px-4 pb-3 bg-bg/90 backdrop-blur-xl border-b border-panel-border"
          style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top, 0px))' }}
        >
          <Link
            to={isDemo ? '/' : '/dashboard'}
            onClick={leaveDemoFromBrand}
            aria-label={isDemo ? t('Voltar ao site do Finan+') : t('Finan+, ir para Hoje')}
            className="flex items-center gap-[9px] min-h-11 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          >
            <img src="/logo.svg" alt="" className="w-8 h-8" />
            <span className="font-display font-semibold text-[16px] tracking-tight">
              Finan+
            </span>
            {isDemo && (
              <span className="rounded-full border border-lime/40 px-2 py-0.5 text-[10.5px] font-semibold text-lime">
                {t('Demo')}
              </span>
            )}
          </Link>

          {/* Sair mora na aba Mais: aqui ficaria a um toque de distância, no canto */}
          <div className="flex items-center gap-0.5">
            <LanguageSwitch />
            <PrivacyButton className="w-11 h-11 justify-center" />
            <Link
              to="/perfil"
              aria-label={t('Seu perfil')}
              className="w-11 h-11 flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            >
              <Avatar name={shownName} version={profile?.avatarUpdatedAt} size={32} />
            </Link>
          </div>
        </header>
          {/* Demo: saída sempre à vista. Voltar ao site encerra a demo e apaga os dados
              de exemplo desta aba; Criar minha conta é o próximo passo de quem gostou */}
          {isDemo && (
            <div
              role="region"
              aria-label={t('Modo demonstração')}
              className="flex items-center gap-2 px-3 md:px-10 py-1.5 border-b border-panel-border bg-[#0d0f08]/95 backdrop-blur-xl text-[12.5px]"
            >
              <button
                type="button"
                onClick={() => handleLogout('/')}
                className="min-h-11 inline-flex items-center gap-1.5 px-2 -ml-1 rounded-lg text-text font-medium hover:text-lime transition focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60"
              >
                <ArrowLeft size={16} aria-hidden="true" />
                {t('Voltar ao site')}
              </button>
              <span className="hidden sm:flex items-center gap-2 text-muted min-w-0">
                <FlaskConical size={14} className="text-lime shrink-0" aria-hidden="true" />
                <span className="truncate">{t('Demonstração com dados fictícios. Nada aqui é salvo.')}</span>
              </span>
              <button
                type="button"
                onClick={() => handleLogout('/register')}
                className="ml-auto min-h-11 inline-flex items-center px-4 rounded-full bg-lime text-bg font-semibold transition active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
              >
                {t('Criar minha conta')}
              </button>
            </div>
          )}
        </div>

        {/* Conteúdo principal */}
        <main className="flex flex-1 flex-col min-w-0 w-full max-w-[1280px] px-4 pt-5 pb-28 md:px-10 md:py-7">
          {children}
        </main>
      </div>

      {/* Navegação de baixo: só no celular */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-bg/90 backdrop-blur-xl border-t border-panel-border"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <div className="grid grid-cols-5 items-center">
          {/* O + fica no meio, entre Extrato e Mês */}
          {[navItems[0], navItems[1], null, navItems[2], navItems[3]].map((item) => {
            if (!item) {
              return (
                <div key="add" className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => openQuickAdd()}
                    aria-label={t('Registrar gasto ou receita')}
                    className="w-12 h-12 rounded-[14px] bg-lime text-bg flex items-center justify-center transition active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-lime/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg"
                  >
                    <Plus size={24} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                </div>
              );
            }
            const isActive = isActiveItem(item);
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                aria-current={isActive ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 min-h-[56px] text-[11px] transition ${
                  isActive ? 'text-lime font-semibold' : 'text-muted font-medium'
                }`}
              >
                <Icon size={20} aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      <ShortcutsHelp isOpen={helpOpen} onClose={() => setHelpOpen(false)} />

      {dragging && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[60] grid place-items-center bg-bg/80 backdrop-blur-sm pointer-events-none"
        >
          <div className="rounded-[18px] border-2 border-dashed border-lime/70 bg-lime/[0.06] px-8 py-6 text-center">
            <p className="text-[16px] font-semibold text-text">{t('Solte o print ou PDF pra registrar')}</p>
            <p className="mt-1 text-[13px] text-muted">{t('A leitura é feita aqui no aparelho')}</p>
          </div>
        </div>
      )}

      {quickAdd && (
        <div data-quick-add>
          <QuickAddSheet
            key={quickAdd.id}
            initialType={quickAdd.type}
            startWithVoice={quickAdd.voice}
            initialReceipt={quickAdd.receipt}
            categories={quickAdd.categories}
            transactions={quickAdd.transactions}
            onClose={() => setQuickAdd(null)}
            onSaved={notifyDataChanged}
          />
        </div>
      )}
    </div>
  );
}

export default Layout;
