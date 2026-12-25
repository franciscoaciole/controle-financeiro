import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Tags, Mail, Eye, EyeOff, LogOut, ChevronRight, ChevronDown, Download, KeyRound, Trash2, ExternalLink, MonitorSmartphone, Smartphone, ShieldCheck, Upload, Globe, Workflow, Copy, RefreshCw, Sparkles, BarChart3, Check, ShoppingBag, CalendarClock, History, BellRing } from 'lucide-react';
import { useAuth } from '../context/useAuth';
import { useHideValues } from '../hooks/useHideValues';
import { toggleHidden } from '../lib/privacy';
import { useInstall } from '../hooks/useInstall';
import InstallGuide from '../components/InstallGuide';
import DigestSection from '../components/planning/DigestSection';
import PasswordField from '../components/PasswordField';
import { GithubIcon as Github, LinkedinIcon as Linkedin } from '../components/landing/BrandIcons';
import { getTransactions } from '../services/transactions';
import { changePassword, deleteAccount, logoutEverywhere, getShortcutKey, rotateShortcutKey } from '../services/account';
import { shortcutUrlPrefix } from '../lib/shortcutKey';
import { transactionsToCsv, downloadCsv } from '../lib/exportCsv';
import { showToast, getErrorMessage } from '../lib/toast';
import { getPremiumStatus, joinPremiumWaitlist, leavePremiumWaitlist } from '../services/premium';
import Modal from '../components/Modal';
import Avatar from '../components/Avatar';
import { useProfile } from '../hooks/useProfile';
import { displayName } from '../lib/greeting';
import { payModeLabel } from '../lib/payCycle';
import { LanguageChoice } from '../components/LanguageSwitch';
import { locale, msg, t } from '../i18n/idioma';

const ROW = 'w-full flex items-center gap-3.5 min-h-[56px] border-b border-panel-border text-left text-[14.5px] transition hover:bg-white/[0.02] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60';

// Mais: o que se usa de vez em quando fica aqui, fora do caminho do dia a dia
function More() {
  const { user, logout } = useAuth();
  const { profile } = useProfile();
  const navigate = useNavigate();
  const hidden = useHideValues();
  const [digestOpen, setDigestOpen] = useState(false);
  const [open, setOpen] = useState(null); // 'password' | 'delete' | 'shortcut' | null
  const [exporting, setExporting] = useState(false);
  const [endingAll, setEndingAll] = useState(false);
  const isDemo = Boolean(user?.demo);
  const installer = useInstall();
  const [premium, setPremium] = useState(null); // { onWaitlist, joinedAt, canSeeNumbers }
  const [premiumOpen, setPremiumOpen] = useState(false);

  // Uma leitura só ao abrir: diz se a pessoa já está na lista e se é o dono
  useEffect(() => {
    let active = true;
    getPremiumStatus()
      .then((data) => active && setPremium(data))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function toggle(key) {
    setOpen((current) => (current === key ? null : key));
  }

  async function handleExport() {
    setExporting(true);
    try {
      const list = await getTransactions();
      if (!list.length) {
        showToast(t('Ainda não há transações para exportar.'), 'info');
        return;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      downloadCsv(transactionsToCsv(list), `finanmais-${stamp}.csv`);
      const n = list.length;
      showToast(n === 1 ? t('{n} transação exportada.', { n }) : t('{n} transações exportadas.', { n }), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para exportar agora.')));
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleted() {
    await logout();
    navigate('/', { replace: true });
  }

  // Celular perdido ou computador emprestado: derruba todas as sessões
  async function handleLogoutEverywhere() {
    setEndingAll(true);
    try {
      await logoutEverywhere();
      await logout();
      showToast(t('Você saiu de todos os aparelhos.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para encerrar as sessões agora.')));
      setEndingAll(false);
    }
  }


  async function handleLogout() {
    await logout();
    if (isDemo) navigate('/', { replace: true });
  }

  return (
    <div className="flex flex-1 flex-col w-full max-w-[760px]">
      <h1 className="font-display text-[22px] font-semibold tracking-tight mb-3">{t('Mais')}</h1>
      {/* O perfil abre a página: quem toca no próprio rosto espera ver a si mesmo */}
      <Link
        to="/perfil"
        className="mb-5 flex items-center gap-3.5 min-h-[72px] rounded-[14px] border border-panel-border px-4 transition hover:border-accent/40 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
      >
        <Avatar name={displayName(profile, user) || user?.name || ''} version={profile?.avatarUpdatedAt} size={44} />
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-medium truncate">{displayName(profile, user) || user?.name}</span>
          <span className="block text-[12.5px] text-muted truncate">
            {isDemo ? t('Demonstração') : t('Perfil')} · {profile ? payModeLabel(profile.pay) : t('apelido, foto e pagamento')}
          </span>
        </span>
        <ChevronRight size={16} className="text-muted" aria-hidden="true" />
      </Link>

      {/* Só o Premium leva a cor de destaque; o resto fica neutro e agrupado pelo que a pessoa procura */}
      <div className="border-t border-panel-border">
        <button type="button" onClick={() => setPremiumOpen(true)} aria-haspopup="dialog" className={ROW}>
          <Sparkles size={19} className="text-lime" aria-hidden="true" />
          <span className="flex-1">{t('Premium em breve')}</span>
          {premium?.onWaitlist ? (
            <span className="flex items-center gap-1 text-[12.5px] text-pos">
              <Check size={14} aria-hidden="true" /> {t('Na lista')}
            </span>
          ) : null}
          <ChevronRight size={16} className="text-muted" aria-hidden="true" />
        </button>
      </div>

      {/* Idioma perto do topo: quem caiu num idioma que não lê acha rápido (os nomes vêm escritos no próprio idioma) */}
      <h2 className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Idioma')}</h2>
      <div className="border-y border-panel-border py-3">
        <LanguageChoice />
      </div>

      <h2 className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Seus dados')}</h2>
      <div className="border-t border-panel-border">
        <Link to="/categories" className={ROW}>
          <Tags size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Categorias')}</span>
          <ChevronRight size={16} className="text-muted" aria-hidden="true" />
        </Link>
        <Link to="/transactions?importar=1" className={ROW}>
          <Upload size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Importar extrato do banco')}</span>
          <ChevronRight size={16} className="text-muted" aria-hidden="true" />
        </Link>
        <button type="button" onClick={handleExport} disabled={exporting} className={`${ROW} disabled:opacity-60`}>
          <Download size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Exportar transações')}</span>
          <span className="text-[12.5px] text-muted">{exporting ? t('Gerando…') : ''}</span>
        </button>
      </div>

      <h2 className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Preferências')}</h2>
      <div className="border-t border-panel-border">
        {/* Sempre à mão até instalar: com um toque no Chrome, passo a passo no iPhone */}
        {installer.platform !== 'installed' && (
          <button type="button" onClick={installer.install} className={ROW}>
            <Smartphone size={19} className="text-muted" aria-hidden="true" />
            <span className="flex-1">{t('Instalar o app')}</span>
            <ChevronRight size={16} className="text-muted" aria-hidden="true" />
          </button>
        )}
        <button type="button" onClick={toggleHidden} aria-pressed={hidden} className={ROW}>
          {hidden ? (
            <EyeOff size={19} className="text-muted" aria-hidden="true" />
          ) : (
            <Eye size={19} className="text-muted" aria-hidden="true" />
          )}
          <span className="flex-1">{t('Esconder valores')}</span>
          <span className="text-[12.5px] text-muted">{hidden ? t('Ligado') : t('Desligado')}</span>
        </button>
        <button type="button" onClick={() => setDigestOpen((v) => !v)} aria-expanded={digestOpen} className={ROW}>
          <Mail size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Resumo por e-mail')}</span>
          <ChevronDown size={16} className={`text-muted transition ${digestOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {digestOpen && (
          <div className="py-4 border-b border-panel-border">
            <DigestSection />
          </div>
        )}
      </div>

      {!isDemo && (
        <>
          <h2 className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Conta')}</h2>
          <div className="border-t border-panel-border">
            {premium?.canSeeNumbers && (
              <Link to="/numeros" className={ROW}>
                <BarChart3 size={19} className="text-muted" aria-hidden="true" />
                <span className="flex-1">{t('Números dos testadores')}</span>
                <span className="text-[12.5px] text-muted">{t('Só você vê')}</span>
                <ChevronRight size={16} className="text-muted" aria-hidden="true" />
              </Link>
            )}
            <button type="button" onClick={() => toggle('shortcut')} aria-expanded={open === 'shortcut'} className={ROW}>
              <Workflow size={19} className="text-muted" aria-hidden="true" />
              <span className="flex-1">{t('Atalho do iPhone')}</span>
              <span className="text-[12.5px] text-muted">{t('Salvar direto')}</span>
              <ChevronDown size={16} className={`text-muted transition ${open === 'shortcut' ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open === 'shortcut' && <ShortcutKeySection />}

            <button type="button" onClick={() => toggle('password')} aria-expanded={open === 'password'} className={ROW}>
              <KeyRound size={19} className="text-muted" aria-hidden="true" />
              <span className="flex-1">{t('Trocar senha')}</span>
              <ChevronDown size={16} className={`text-muted transition ${open === 'password' ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open === 'password' && <ChangePasswordForm onDone={() => setOpen(null)} />}

            <button type="button" onClick={handleLogoutEverywhere} disabled={endingAll} className={`${ROW} disabled:opacity-60`}>
              <MonitorSmartphone size={19} className="text-muted" aria-hidden="true" />
              <span className="flex-1">{t('Sair de todos os aparelhos')}</span>
              <span className="text-[12.5px] text-muted">{endingAll ? t('Saindo…') : ''}</span>
            </button>

            <button type="button" onClick={() => toggle('delete')} aria-expanded={open === 'delete'} className={ROW}>
              <Trash2 size={19} className="text-muted" aria-hidden="true" />
              <span className="flex-1">{t('Excluir conta')}</span>
              <ChevronDown size={16} className={`text-muted transition ${open === 'delete' ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open === 'delete' && <DeleteAccountForm onDeleted={handleDeleted} onCancel={() => setOpen(null)} />}
          </div>
        </>
      )}

      <h2 className="mt-7 mb-1 text-[11px] uppercase tracking-[0.08em] text-muted">{t('Sobre o Finan+')}</h2>
      <div className="border-t border-panel-border">
        <Link to="/?site=1" className={ROW}>
          <Globe size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Página do Finan+')}</span>
          <ChevronRight size={16} className="text-muted" aria-hidden="true" />
        </Link>
        <Link to="/privacidade" className={ROW}>
          <ShieldCheck size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Política de privacidade')}</span>
          <ChevronRight size={16} className="text-muted" aria-hidden="true" />
        </Link>
        <a href="https://github.com/franciscoaciole/controle-financeiro" target="_blank" rel="noopener noreferrer" className={ROW}>
          <Github size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Código no GitHub')}</span>
          <ExternalLink size={15} className="text-muted" aria-hidden="true" />
        </a>
        <a href="https://www.linkedin.com/in/franciscoaciole-/" target="_blank" rel="noopener noreferrer" className={ROW}>
          <Linkedin size={19} className="text-muted" aria-hidden="true" />
          <span className="flex-1">{t('Feito por {nome}', { nome: 'Francisco Aciole' })}</span>
          <ExternalLink size={15} className="text-muted" aria-hidden="true" />
        </a>
      </div>

      {premiumOpen && (
        <PremiumSheet
          status={premium}
          email={user?.email}
          isDemo={isDemo}
          onChange={setPremium}
          onClose={() => setPremiumOpen(false)}
        />
      )}

      <button
        type="button"
        onClick={handleLogout}
        className="mt-3 min-h-11 self-start flex items-center gap-2 text-[14px] text-muted hover:text-neg transition"
      >
        <LogOut size={16} aria-hidden="true" />
        {isDemo ? t('Sair da demonstração') : t('Sair')}
      </button>
      {installer.guideOpen && <InstallGuide platform={installer.platform} onClose={installer.closeGuide} />}
    </div>
  );
}

// Chave do atalho do iPhone: só com ela o comprovante compartilhado é salvo
// direto. Tudo por botão: copiar o endereço e colar na ação URL do atalho.
function ShortcutKeySection() {
  const [key, setKey] = useState('');
  const [state, setState] = useState('loading'); // loading | ready | error
  const [confirmRotate, setConfirmRotate] = useState(false);
  const [rotating, setRotating] = useState(false);

  useEffect(() => {
    let active = true;
    getShortcutKey()
      .then((value) => {
        if (!active) return;
        setKey(value);
        setState(value ? 'ready' : 'error');
      })
      .catch(() => active && setState('error'));
    return () => {
      active = false;
    };
  }, []);

  const address = key ? shortcutUrlPrefix(key) : '';

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(address);
      showToast(t('Endereço copiado. Cole na ação URL do atalho.'), 'success');
    } catch {
      showToast(t('O navegador não deixou copiar. Toque e segure no endereço para copiar.'));
    }
  }

  async function handleRotate() {
    setRotating(true);
    try {
      const fresh = await rotateShortcutKey();
      setKey(fresh);
      setConfirmRotate(false);
      showToast(t('Chave trocada. Copie o endereço novo para o atalho.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para trocar a chave agora.')));
    } finally {
      setRotating(false);
    }
  }

  if (state === 'loading') {
    return <p className="py-4 text-[13px] text-muted border-b border-panel-border" role="status">{t('Carregando a chave…')}</p>;
  }
  if (state === 'error') {
    return <p className="py-4 text-[13px] text-neg border-b border-panel-border" role="alert">{t('Não deu para carregar a chave agora. Tente de novo daqui a pouco.')}</p>;
  }

  return (
    <div className="flex flex-col gap-3 py-4 border-b border-panel-border">
      <p className="text-[13px] text-muted leading-relaxed">
        {t('Com a chave no atalho, o comprovante compartilhado é salvo direto. Sem ela, o Finan+ só abre para você conferir: assim um link de outra pessoa nunca salva nada na sua conta.')}
      </p>
      <p className="font-mono text-[12px] break-all select-all rounded-[10px] bg-white/[0.03] border border-panel-border px-3 py-2.5">
        {address}
      </p>
      <ol className="text-[12.5px] text-muted leading-relaxed list-decimal pl-5">
        <li>{t('Toque em Copiar endereço.')}</li>
        <li>{t('No app Atalhos, abra o Finan+, toque em Editar e, na ação URL, troque o endereço antigo pelo copiado. O Texto codificado continua no fim.')}</li>
        <li>{t('Compartilhe um comprovante: ele é salvo direto.')}</li>
      </ol>
      <button type="button" onClick={handleCopy} className="min-h-11 rounded-[10px] bg-accent text-bg font-semibold text-[14px] flex items-center justify-center gap-2 transition">
        <Copy size={16} aria-hidden="true" /> {t('Copiar endereço')}
      </button>
      {confirmRotate ? (
        <div className="flex gap-2">
          <button type="button" onClick={() => setConfirmRotate(false)} className="flex-1 min-h-11 rounded-[10px] border border-panel-border text-[14px] transition hover:bg-white/[0.03]">
            {t('Cancelar')}
          </button>
          <button type="button" onClick={handleRotate} disabled={rotating} className="flex-1 min-h-11 rounded-[10px] bg-neg text-white font-semibold text-[14px] disabled:opacity-50 transition">
            {rotating ? t('Trocando…') : t('Trocar mesmo')}
          </button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmRotate(true)} className="min-h-11 rounded-[10px] border border-panel-border text-[13.5px] flex items-center justify-center gap-2 transition hover:bg-white/[0.03]">
          <RefreshCw size={15} aria-hidden="true" /> {t('Trocar chave (o atalho antigo para de salvar direto)')}
        </button>
      )}
    </div>
  );
}

// Senha é o único campo de digitação do app: não dá para tocar ou falar um segredo.
function ChangePasswordForm({ onDone }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [saving, setSaving] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await changePassword(current, next);
      showToast(t('Senha trocada. Os outros aparelhos saíram da conta.'), 'success');
      onDone();
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para trocar a senha.')));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 py-4 border-b border-panel-border">
      <PasswordField label={t('Senha atual')} value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" />
      <PasswordField label={t('Nova senha')} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={8} maxLength={72} placeholder={t('Pelo menos 8 caracteres')} />
      <button type="submit" disabled={saving || next.length < 8 || !current} className="min-h-11 rounded-[10px] bg-accent text-bg font-semibold text-[14px] disabled:opacity-50 transition">
        {saving ? t('Salvando…') : t('Salvar nova senha')}
      </button>
    </form>
  );
}

// Excluir é para sempre: pede a senha (prova que é o dono) e diz o que some.
function DeleteAccountForm({ onDeleted, onCancel }) {
  const [password, setPassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setDeleting(true);
    try {
      await deleteAccount(password);
      showToast(t('Conta excluída.'), 'success');
      await onDeleted();
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para excluir a conta.')));
      setDeleting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 py-4 border-b border-panel-border">
      <p className="text-[13px] text-muted leading-relaxed">
        {t('Apaga a conta e todas as transações, categorias, limites e contas fixas. Não tem como desfazer. Se quiser guardar os dados, exporte o CSV antes.')}
      </p>
      <PasswordField label={t('Confirme com sua senha')} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className="flex-1 min-h-11 rounded-[10px] border border-panel-border text-[14px] transition hover:bg-white/[0.03]">
          {t('Cancelar')}
        </button>
        <button type="submit" disabled={deleting || !password} className="flex-1 min-h-11 rounded-[10px] bg-neg text-white font-semibold text-[14px] disabled:opacity-50 transition">
          {deleting ? t('Excluindo…') : t('Excluir para sempre')}
        </button>
      </div>
    </form>
  );
}

const PREMIUM_FEATURES = [
  { icon: ShoppingBag, title: msg('Posso comprar isso?'), text: msg('Antes de gastar, mostra se a compra cabe no seu mês.') },
  { icon: CalendarClock, title: msg('Parcelas no radar'), text: msg('Quanto das próximas faturas já está comprometido.') },
  { icon: History, title: msg('Retrospectiva'), text: msg('O resumo do seu mês e do seu ano, pronto para guardar.') },
];

// Premium em breve: mostra o que vem e deixa entrar na lista com um toque.
// O consentimento fica escrito junto do botão (o que acontece, com qual
// e-mail, que nada é cobrado e como sair), e sair é tão fácil quanto entrar.
function PremiumSheet({ status, email, isDemo, onChange, onClose }) {
  const [saving, setSaving] = useState(false);
  const onWaitlist = Boolean(status?.onWaitlist);

  async function handleJoin() {
    setSaving(true);
    try {
      onChange({ ...status, ...(await joinPremiumWaitlist()) });
      showToast(t('Pronto, você está na lista do Premium.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para entrar na lista agora.')));
    } finally {
      setSaving(false);
    }
  }

  async function handleLeave() {
    setSaving(true);
    try {
      onChange({ ...status, ...(await leavePremiumWaitlist()) });
      showToast(t('Você saiu da lista do Premium.'), 'success');
    } catch (error) {
      showToast(getErrorMessage(error, t('Não deu para sair da lista agora.')));
    } finally {
      setSaving(false);
    }
  }

  const since = status?.joinedAt ? new Date(status.joinedAt).toLocaleDateString(locale(), { day: '2-digit', month: '2-digit' }) : null;

  return (
    <Modal title={t('Premium em breve')} onClose={onClose} variant="sheet" className="max-w-md px-5 pt-5 sm:p-6" headerClassName="mb-2">
      <p className="text-[14px] text-muted leading-relaxed">
        {t('Tudo o que você usa hoje continua grátis. O Premium vai somar ferramentas para planejar:')}
      </p>
      <ul className="mt-4 flex flex-col gap-3.5">
        {PREMIUM_FEATURES.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-lime/10 text-lime">
              <Icon size={18} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-[14.5px] font-medium">{t(title)}</span>
              <span className="block text-[13px] text-muted leading-snug">{t(text)}</span>
            </span>
          </li>
        ))}
      </ul>

      <div className="mt-5 pt-4 border-t border-panel-border flex flex-col gap-3" aria-live="polite">
        {onWaitlist ? (
          <>
            <p className="flex items-start gap-2.5 text-[13.5px] leading-relaxed">
              <Check size={18} className="mt-0.5 shrink-0 text-pos" aria-hidden="true" />
              <span>
                <span className="font-medium">
                  {since ? t('Você está na lista desde {data}.', { data: since }) : t('Você está na lista.')}
                </span>{' '}
                <span className="text-muted">
                  {isDemo
                    ? t('Na demonstração nada sai desta aba.')
                    : email
                      ? t('Quando o Premium abrir, o aviso vai para {email}.', { email })
                      : t('Quando o Premium abrir, o aviso vai para o e-mail da sua conta.')}
                </span>
              </span>
            </p>
            <button type="button" onClick={handleLeave} disabled={saving} className="min-h-11 rounded-[10px] border border-panel-border text-[14px] transition hover:bg-white/[0.03] disabled:opacity-50">
              {saving ? t('Saindo…') : t('Sair da lista')}
            </button>
          </>
        ) : (
          <>
            <p className="text-[12.5px] text-muted leading-relaxed">
              {isDemo
                ? t('Na demonstração a lista é só de exemplo: nada sai desta aba.')
                : t('Ao tocar, você aceita receber um aviso no e-mail da sua conta ({email}) quando o Premium abrir. Nada é cobrado agora e você sai da lista quando quiser, aqui mesmo.', {
                    email: email || t('o mesmo do login'),
                  })}
            </p>
            <button type="button" onClick={handleJoin} disabled={saving} className="min-h-11 rounded-[10px] bg-accent text-bg font-semibold text-[14px] flex items-center justify-center gap-2 transition disabled:opacity-50">
              <BellRing size={16} aria-hidden="true" /> {saving ? t('Entrando…') : t('Quero ser avisado')}
            </button>
          </>
        )}
        <Link to="/privacidade#premium" className="self-center min-h-11 flex items-center text-[12.5px] text-muted underline underline-offset-4 hover:text-text">
          {t('Como usamos esses dados')}
        </Link>
      </div>
    </Modal>
  );
}

export default More;
