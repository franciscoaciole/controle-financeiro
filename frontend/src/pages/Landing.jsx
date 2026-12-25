import { useEffect, useRef, useState } from 'react';
import InstallGuide from '../components/InstallGuide';
import { useInstall } from '../hooks/useInstall';
import { worthOffering } from '../lib/installPlatform';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowDown, Plus, Sparkles, ShieldCheck, Keyboard, Smartphone } from 'lucide-react';
import { GithubIcon as Github, LinkedinIcon as Linkedin } from '../components/landing/BrandIcons';
import { useAuth } from '../context/useAuth';
import { useServerStatus } from '../hooks/useServerStatus';
import LiveEntry from '../components/landing/LiveEntry';
import ScreenTabs from '../components/landing/ScreenTabs';
import { useReveal } from '../components/landing/useReveal';
import LanguageSwitch from '../components/LanguageSwitch';
import { t, msg } from '../i18n/idioma';

const GITHUB_URL = 'https://github.com/franciscoaciole/controle-financeiro';
const PROFILE_GITHUB = 'https://github.com/franciscoaciole';
const PROFILE_LINKEDIN = 'https://www.linkedin.com/in/franciscoaciole-/';

const DECISIONS = [
  {
    icon: Sparkles,
    title: msg('A IA só escreve. As contas são do servidor.'),
    teaser: msg('Resumo do mês com Gemini, sem deixar a IA inventar número.'),
    points: [
      msg('O Gemini recebe só totais, nunca a descrição dos seus gastos.'),
      msg('Todo valor em reais que ele cita é conferido antes de aparecer.'),
      msg('Se algo não bate, entra um texto calculado no próprio servidor.'),
    ],
  },
  {
    icon: ShieldCheck,
    title: msg('Segurança de verdade'),
    teaser: msg('O básico bem feito, do login ao extrato do banco.'),
    points: [
      msg('Senhas com bcrypt, sessão com JWT e limite de tentativas.'),
      msg('Helmet, CSP e validação de tudo no servidor.'),
      msg('O extrato OFX ou CSV é lido no seu navegador: nada sai antes da prévia.'),
    ],
  },
  {
    icon: Keyboard,
    title: msg('Feito para quem usa todo dia'),
    teaser: msg('Detalhes que só aparecem quando o app é usado de verdade.'),
    points: [
      msg('Excluir tem “Desfazer”, e a exclusão vai mesmo se a aba fechar.'),
      msg('Um toque esconde todos os valores, para usar o app em público.'),
      msg('Atalhos N, B e H, leitor de tela e layout pensado para o celular.'),
    ],
  },
];

const STACK = [
  ['Front', 'React 19 · Vite · Tailwind 4 · Recharts'],
  ['Back', 'Node · Express 5 · Prisma 7 · JWT'],
  [msg('Dados'), 'PostgreSQL (Neon)'],
  [msg('IA'), msg('Google Gemini, via REST')],
  ['Deploy', 'Firebase · Render · GitHub Actions'],
  [msg('Testes'), msg('node:test no front e no back · Playwright no celular')],
];


// Cartão que abre no clique e mostra os detalhes de uma decisão
// Trevo da logo em contorno: cada folha é um círculo com o canto de dentro reto,
// e o vão entre as quatro folhas forma o "+".
const LEAF = 'M17.75 6A11.75 11.75 0 0 0 6 17.75A11.75 11.75 0 0 0 17.75 29.5L27.5 29.5Q29.5 29.5 29.5 27.5L29.5 17.75A11.75 11.75 0 0 0 17.75 6Z';
const LEAF_TRANSFORMS = [null, 'matrix(-1 0 0 1 64 0)', 'matrix(1 0 0 -1 0 64)', 'matrix(-1 0 0 -1 64 64)'];

function CloverOutline({ className }) {
  return (
    <svg viewBox="5 5 54 54" aria-hidden="true" className={className}>
      {LEAF_TRANSFORMS.map((matrix) => (
        <path
          key={matrix || 'tl'}
          d={LEAF}
          transform={matrix || undefined}
          fill="none"
          stroke="rgba(237, 234, 224, 0.12)"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
}

function DecisionCard({ icon: Icon, title, teaser, points, index }) {
  const [open, setOpen] = useState(index === 0);
  const id = `decisao-${index}`;
  return (
    <li
      className={`reveal rounded-[18px] border transition ${
        open ? 'border-lime/30 bg-lime/[0.04]' : 'border-white/[0.08] bg-white/[0.02] hover:border-white/20'
      }`}
      style={{ '--delay': `${index * 90}ms` }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-start gap-4 p-5 md:p-6 text-left"
      >
        <span className="shrink-0 mt-0.5 w-9 h-9 rounded-[10px] bg-lime/10 text-lime flex items-center justify-center">
          <Icon size={17} aria-hidden="true" />
        </span>
        <span className="flex-1">
          <span className="block font-display text-[16.5px] md:text-[18px] font-semibold tracking-tight leading-snug">
            {t(title)}
          </span>
          <span className="block text-[13px] text-muted mt-1">{t(teaser)}</span>
        </span>
        <Plus
          size={18}
          aria-hidden="true"
          className={`shrink-0 mt-1 text-muted transition duration-300 ${open ? 'rotate-45 text-lime' : ''}`}
        />
      </button>
      <div id={id} className="expand" data-open={open}>
        <div>
          <ul className="px-5 md:px-6 pb-5 md:pb-6 pl-[4.25rem] md:pl-[4.75rem] flex flex-col gap-2">
            {points.map((p) => (
              <li key={p} className="relative text-[13.5px] text-text/80 leading-relaxed before:content-[''] before:absolute before:-left-4 before:top-[0.6em] before:w-1.5 before:h-1.5 before:rounded-full before:bg-lime/60">
                {t(p)}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </li>
  );
}

function Landing() {
  const navigate = useNavigate();
  const installer = useInstall();
  const { user, startDemo } = useAuth();
  useServerStatus(); // só acorda o servidor gratuito: quem clicar em Entrar já o encontra de pé
  const pageRef = useReveal();
  const footerRef = useRef(null);

  useEffect(() => {
    // Título da aba no idioma escolhido (trocar o idioma remonta a página)
    document.title = t('Finan+ · Finanças pessoais em uma frase');
  }, []);

  // A palavra gigante do rodapé acende onde o cursor passa
  useEffect(() => {
    const el = footerRef.current;
    if (!el) return undefined;
    function onMove(e) {
      const rect = el.getBoundingClientRect();
      el.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      el.style.setProperty('--my', `${e.clientY - rect.top}px`);
    }
    el.addEventListener('pointermove', onMove);
    return () => el.removeEventListener('pointermove', onMove);
  }, []);

  // Quem voltou da demo para o site continua de onde parou
  function openDemo() {
    if (user?.demo || startDemo()) navigate('/dashboard');
  }

  return (
    <div ref={pageRef} className="min-h-dvh bg-bg text-text font-sans overflow-x-clip">
      {/* Menu em pílula de vidro */}
      <header className="fixed top-3 md:top-5 inset-x-0 z-50 flex justify-center px-3">
        <nav
          aria-label={t('Principal')}
          className="flex items-center gap-1 md:gap-2 rounded-full border border-white/10 bg-[#0c0c11]/70 backdrop-blur-xl pl-3 pr-1.5 py-1.5 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)]"
        >
          {/* Em tela estreita (até 420 px) fica só o trevo, para caber o seletor de idioma */}
          <a href="#topo" aria-label="Finan+" className="flex items-center gap-2 pr-2 md:pr-3 rounded-full">
            <img src="/logo.svg" alt="" className="w-7 h-7" />
            <span className="hidden min-[420px]:inline font-display font-semibold text-[14.5px] tracking-tight">Finan+</span>
          </a>
          <a href="#telas" className="hidden sm:block px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
            {t('Telas')}
          </a>
          <a href="#por-dentro" className="hidden md:block px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
            {t('Por dentro')}
          </a>
          {!user?.demo && (
            <Link to={user ? '/dashboard' : '/login'} className="px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
              {user ? t('Minha conta') : t('Entrar')}
            </Link>
          )}
          <LanguageSwitch />
          <button
            type="button"
            onClick={openDemo}
            className="rounded-full bg-accent text-bg px-4 py-2 text-[12.5px] font-semibold transition hover:bg-white"
          >
            {user?.demo ? t('Voltar à demo') : t('Ver demo')}
          </button>
        </nav>
      </header>

      <main id="topo">
        {/* ---------- Hero ---------- */}
        <section className="relative min-h-dvh flex flex-col pt-28 md:pt-32 pb-8">
          {/* Luz de fundo */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(700px 420px at 72% 38%, rgba(200, 240, 49,0.13), transparent 65%), radial-gradient(800px 500px at 10% 0%, rgba(237,234,224,0.06), transparent 60%)',
            }}
          />
          {/* Trevo da logo gigante, só o contorno, cortado pela borda de baixo */}
          <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
            <CloverOutline className="select-none absolute left-1/2 -translate-x-1/2 bottom-[-44vw] md:bottom-[-33vw] w-[118vw] md:w-[52vw] max-w-none" />
          </div>

          <div className="relative flex-1 w-full max-w-[1200px] mx-auto px-5 md:px-8 grid lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-10 items-center">
            <div>
              <p className="reveal font-mono text-[10.5px] md:text-[11px] tracking-[0.18em] uppercase text-muted">
                {t('Finanças pessoais')}
              </p>
              <h1 className="reveal font-display font-semibold tracking-[-0.035em] leading-[0.98] text-[44px] sm:text-[60px] lg:text-[76px] mt-5" style={{ '--delay': '80ms' }}>
                {t('Fale ou toque.')}
                <br />
                {t('Sem digitar.')}
                <br />
                <span className="font-serif italic font-normal tracking-[-0.01em] text-lime">
                  {t('O Finan+ faz as contas.')}
                </span>
              </h1>
              <p className="reveal text-[15px] md:text-[16.5px] text-muted leading-relaxed max-w-[30rem] mt-6" style={{ '--delay': '160ms' }}>
                {t('Diga “gastei 87,50 no mercado” ou toque no valor e na categoria. Ele mostra quanto dá pra gastar hoje, e a IA escreve o resumo do mês com um toque.')}
              </p>

              <div className="reveal flex flex-col gap-3 mt-8 sm:flex-row sm:flex-wrap sm:items-center" style={{ '--delay': '240ms' }}>
                <button
                  type="button"
                  onClick={openDemo}
                  className="group inline-flex items-center justify-center gap-2 rounded-full bg-lime text-bg pl-6 pr-5 py-3.5 text-[14px] font-semibold transition hover:shadow-[0_0_40px_-6px_rgba(200,240,49,0.7)]"
                >
                  {t('Ver demo')}
                  <ArrowRight size={16} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
                <Link
                  to="/register"
                  className="inline-flex items-center justify-center rounded-full border border-white/15 px-5 py-3.5 text-[14px] text-text transition hover:border-white/35"
                >
                  {t('Criar conta grátis')}
                </Link>
              </div>
              <p className="reveal font-mono text-[10.5px] text-muted mt-4 tracking-wide" style={{ '--delay': '300ms' }}>
                {t('Demo sem cadastro · dados fictícios · abre na hora')}
              </p>
              {/* No celular: instalar fica a um toque, já que ainda não está nas lojas */}
              {worthOffering(installer.platform) && (
                <button
                  type="button"
                  onClick={installer.install}
                  // Sem "reveal": o botão pode aparecer depois da animação de entrada
                  // (o Chrome avisa que dá pra instalar só um tempo depois), e aí ficaria invisível.
                  className="mt-5 inline-flex items-center gap-2 min-h-11 text-[13.5px] font-medium text-lime underline underline-offset-4 decoration-lime/40"
                >
                  <Smartphone size={16} aria-hidden="true" />
                  {t('Instalar na tela de início')}
                </button>
              )}
            </div>

            <div className="reveal relative" style={{ '--delay': '200ms' }}>
              <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-muted mb-3 text-center lg:text-left">
                {t('Experimente aqui mesmo ↓')}
              </p>
              <LiveEntry />
            </div>
          </div>

          {/* Pé do hero: só o convite para rolar (o status técnico do servidor saiu) */}
          <div className="relative w-full max-w-[1200px] mx-auto px-5 md:px-8 mt-16 hidden sm:flex items-center justify-end font-mono text-[10.5px] text-muted">
            <a href="#telas" className="flex items-center gap-1.5 min-h-11 hover:text-text transition">
              {t('role para ver')} <ArrowDown size={12} aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* ---------- Telas ---------- */}
        <section id="telas" className="max-w-[1100px] mx-auto px-5 md:px-8 pt-20 md:pt-28 pb-20 md:pb-28 scroll-mt-20">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-8">
            <h2 className="reveal font-display text-[32px] md:text-[48px] font-semibold tracking-[-0.03em] leading-[1.02]">
              {t('O app de verdade,')}{' '}
              <span className="font-serif italic font-normal">{t('sem maquiagem.')}</span>
            </h2>
            <button
              type="button"
              onClick={openDemo}
              className="reveal self-start md:self-auto inline-flex min-h-11 items-center gap-2 text-[13.5px] text-lime hover:underline underline-offset-4"
            >
              {t('Mexer nele agora')} <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
          <div className="reveal">
            <ScreenTabs />
          </div>
        </section>

        {/* ---------- Por dentro ---------- */}
        <section id="por-dentro" className="border-t border-white/[0.07] scroll-mt-20">
          <div className="max-w-[1100px] mx-auto px-5 md:px-8 py-20 md:py-28 grid lg:grid-cols-[0.85fr_1.15fr] gap-10 lg:gap-16">
            <div>
              <h2 className="reveal font-display text-[32px] md:text-[44px] font-semibold tracking-[-0.03em] leading-[1.03]">
                {t('Por dentro,')}{' '}
                <span className="font-serif italic font-normal">{t('do banco ao deploy.')}</span>
              </h2>
              <p className="reveal text-[14.5px] text-muted leading-relaxed mt-4 max-w-md">
                {t('Full stack, feito sozinho. Toque num cartão para ver o porquê de cada escolha.')}
              </p>
              <dl className="reveal mt-7 grid grid-cols-[64px_1fr] gap-x-4 gap-y-2.5 font-mono text-[11.5px]">
                {STACK.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className="text-muted uppercase tracking-[0.12em]">{t(label)}</dt>
                    <dd className="text-text/85">{t(value)}</dd>
                  </div>
                ))}
              </dl>
              <div className="reveal grid grid-cols-2 gap-3 mt-8 sm:grid-cols-[auto_auto_auto] sm:justify-start">
                <button
                  type="button"
                  onClick={openDemo}
                  className="col-span-2 sm:col-span-1 group inline-flex items-center justify-center gap-2 rounded-full bg-lime text-bg pl-5 pr-4 py-3 text-[13.5px] font-semibold transition hover:shadow-[0_0_40px_-6px_rgba(200,240,49,0.7)]"
                >
                  {t('Ver demo')}
                  <ArrowRight size={15} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('Código no GitHub (abre em nova aba)')}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-4 sm:px-5 py-3 text-[13.5px] transition hover:border-white/35"
                >
                  <Github size={16} aria-hidden="true" />
                  GitHub
                </a>
                <a
                  href={PROFILE_LINKEDIN}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('Meu perfil no LinkedIn (abre em nova aba)')}
                  className="inline-flex items-center justify-center gap-2 rounded-full border border-white/15 px-4 sm:px-5 py-3 text-[13.5px] transition hover:border-white/35"
                >
                  <Linkedin size={16} aria-hidden="true" /> LinkedIn
                </a>
              </div>
            </div>

            <ul className="flex flex-col gap-3">
              {DECISIONS.map((d, i) => (
                <DecisionCard key={d.title} {...d} index={i} />
              ))}
            </ul>
          </div>
        </section>
      </main>

      {/* ---------- Rodapé ---------- */}
      <footer ref={footerRef} className="relative border-t border-white/[0.07] overflow-hidden">
        {/* Os botões grandes de GitHub e LinkedIn ficam só em "Por dentro", logo acima.
            Aqui eles viram ícones discretos, numa linha só com a política (toque de 44px). */}
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 flex items-center justify-between gap-3">
          <Link
            to="/privacidade"
            className="inline-flex min-h-11 items-center -ml-3 px-3 text-[13.5px] text-muted transition hover:text-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime rounded-full"
          >
            {t('Política de privacidade')}
          </Link>
          <div className="flex items-center gap-1 -mr-2">
            <a
              href={PROFILE_GITHUB}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('Meu perfil no GitHub (abre em nova aba)')}
              title="GitHub"
              className="grid size-11 place-items-center rounded-full text-muted transition hover:text-text hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
            >
              <Github size={19} aria-hidden="true" />
            </a>
            <a
              href={PROFILE_LINKEDIN}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('Meu perfil no LinkedIn (abre em nova aba)')}
              title="LinkedIn"
              className="grid size-11 place-items-center rounded-full text-muted transition hover:text-text hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lime"
            >
              <Linkedin size={19} aria-hidden="true" />
            </a>
          </div>
        </div>
        <p
          aria-hidden="true"
          className="wordmark-spot select-none text-center font-display font-bold leading-[0.78] tracking-[-0.06em] text-[30vw] mt-6 -mb-[0.06em]"
        >
          FINAN+
        </p>
      </footer>
      {installer.guideOpen && <InstallGuide platform={installer.platform} onClose={installer.closeGuide} />}
    </div>
  );
}

export default Landing;
