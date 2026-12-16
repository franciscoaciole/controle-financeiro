import { useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  ArrowDown,
  FileUp,
  Sparkles,
  ShieldCheck,
  Undo2,
  Keyboard,
  EyeOff,
} from 'lucide-react';
import { GithubIcon as Github, LinkedinIcon as Linkedin } from '../components/landing/BrandIcons';
import { useAuth } from '../context/useAuth';
import { useServerStatus } from '../hooks/useServerStatus';
import LiveEntry from '../components/landing/LiveEntry';
import ScreenStack from '../components/landing/ScreenStack';
import { useReveal } from '../components/landing/useReveal';

const GITHUB_URL = 'https://github.com/franciscoaciole/controle-financeiro';
const PROFILE_GITHUB = 'https://github.com/franciscoaciole';
const PROFILE_LINKEDIN = 'https://www.linkedin.com/in/franciscoaciole-/';

const MARQUEE = [
  'Lançamento em uma frase',
  'Importação de extrato OFX e CSV',
  'Resumo do mês com IA',
  'Desfazer exclusão',
  'Esconder valores',
  'Atalhos de teclado',
  'Funciona no celular',
];

const STEPS = [
  {
    n: '01',
    title: 'Lance como você fala',
    text: 'Escreva “uber 23 ontem” e pronto: valor, data e categoria saem da frase. Ou importe o extrato do banco de uma vez.',
  },
  {
    n: '02',
    title: 'Veja para onde foi',
    text: 'O início mostra saldo, receitas e despesas do mês, o peso de cada categoria e como o saldo andou.',
  },
  {
    n: '03',
    title: 'Leia o mês em 20 segundos',
    text: 'Um resumo curto, escrito por IA a partir dos seus totais, compara com o mês anterior e sugere um próximo passo.',
  },
];

const DECISIONS = [
  {
    icon: Sparkles,
    title: 'A IA só escreve. As contas são do servidor.',
    text: 'O Gemini recebe só totais, sem descrições. Todo valor em reais que ele cita é conferido antes de aparecer; se algo não bate, entra o texto local.',
  },
  {
    icon: FileUp,
    title: 'O extrato é lido no seu navegador',
    text: 'OFX e CSV de conta ou cartão, com detecção de separador, codificação e possíveis duplicados. Nada sai do computador antes da prévia.',
  },
  {
    icon: ShieldCheck,
    title: 'Segurança de verdade, mesmo sendo portfólio',
    text: 'Senhas com bcrypt, sessão com JWT, limite de tentativas, Helmet, CSP e validação de tudo no servidor.',
  },
  {
    icon: Undo2,
    title: 'Excluir tem “Desfazer”',
    text: 'A exclusão espera alguns segundos e, se você fechar a aba no meio, ela ainda é enviada. Nada se perde em silêncio.',
  },
  {
    icon: Keyboard,
    title: 'Feito para quem usa todo dia',
    text: 'Atalhos N, /, B e H, foco visível, leitor de tela e layout pensado primeiro para o celular.',
  },
  {
    icon: EyeOff,
    title: 'Abriu em público? Esconde.',
    text: 'Um toque e todos os valores ficam borrados, para usar o app no ônibus ou numa reunião.',
  },
];

const STACK = [
  ['Front', 'React 19 · Vite · Tailwind 4 · Recharts'],
  ['Back', 'Node · Express 5 · Prisma 7 · JWT'],
  ['Dados', 'PostgreSQL (Neon)'],
  ['IA', 'Google Gemini, via REST'],
  ['Deploy', 'Vercel · Render · GitHub Actions'],
  ['Testes', 'node:test no front e no back'],
];

const STATUS_TEXT = {
  checking: 'servidor: conectando',
  waking: 'servidor: acordando (plano gratuito)',
  ready: 'servidor: online',
  offline: 'servidor: fora do ar · a demo funciona',
};

function Landing() {
  const navigate = useNavigate();
  const { startDemo } = useAuth();
  const serverStatus = useServerStatus(); // já começa a acordar o servidor
  const pageRef = useReveal();
  const footerRef = useRef(null);

  useEffect(() => {
    document.title = 'Finan+ · Finanças pessoais em uma frase';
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

  function openDemo() {
    if (startDemo()) navigate('/dashboard');
  }

  const dot =
    serverStatus === 'ready'
      ? 'bg-pos'
      : serverStatus === 'offline'
        ? 'bg-neg'
        : 'bg-amber-300 animate-pulse';

  return (
    <div ref={pageRef} className="min-h-dvh bg-bg text-text font-sans overflow-x-clip">
      {/* Menu em pílula de vidro */}
      <header className="fixed top-3 md:top-5 inset-x-0 z-50 flex justify-center px-3">
        <nav
          aria-label="Principal"
          className="flex items-center gap-1 md:gap-2 rounded-full border border-white/10 bg-[#0c0c11]/70 backdrop-blur-xl pl-3 pr-1.5 py-1.5 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.8)]"
        >
          <a href="#topo" className="flex items-center gap-2 pr-2 md:pr-3 rounded-full">
            <img src="/logo.jpg" alt="" className="w-7 h-7 mix-blend-screen" />
            <span className="font-display font-semibold text-[14.5px] tracking-tight">Finan+</span>
          </a>
          <a href="#como" className="hidden sm:block px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
            Como funciona
          </a>
          <a href="#telas" className="hidden sm:block px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
            Telas
          </a>
          <a href="#por-dentro" className="hidden md:block px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
            Por dentro
          </a>
          <Link to="/login" className="px-3 py-1.5 text-[12.5px] text-muted hover:text-text transition">
            Entrar
          </Link>
          <button
            type="button"
            onClick={openDemo}
            className="rounded-full bg-accent text-bg px-4 py-2 text-[12.5px] font-semibold transition hover:bg-white"
          >
            Ver demo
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
                'radial-gradient(700px 420px at 72% 38%, rgba(78,217,160,0.13), transparent 65%), radial-gradient(800px 500px at 10% 0%, rgba(237,234,224,0.06), transparent 60%)',
            }}
          />
          {/* Palavra gigante cortada pela borda de baixo */}
          <p
            aria-hidden="true"
            className="wordmark-outline pointer-events-none select-none absolute inset-x-0 bottom-[-0.18em] text-center font-display font-bold leading-none tracking-[-0.06em] text-[34vw] md:text-[26vw]"
          >
            FINAN+
          </p>

          <div className="relative flex-1 w-full max-w-[1200px] mx-auto px-5 md:px-8 grid lg:grid-cols-[1.05fr_1fr] gap-14 lg:gap-10 items-center">
            <div>
              <p className="reveal font-mono text-[10.5px] md:text-[11px] tracking-[0.18em] uppercase text-muted">
                Finanças pessoais · projeto de portfólio
              </p>
              <h1 className="reveal font-display font-semibold tracking-[-0.035em] leading-[0.98] text-[44px] sm:text-[60px] lg:text-[76px] mt-5" style={{ '--delay': '80ms' }}>
                Escreva como
                <br />
                você fala.
                <br />
                <span className="font-serif italic font-normal tracking-[-0.01em] text-pos">
                  O Finan+ faz as contas.
                </span>
              </h1>
              <p className="reveal text-[15px] md:text-[16.5px] text-muted leading-relaxed max-w-[30rem] mt-6" style={{ '--delay': '160ms' }}>
                Digite “mercado 87,50” e ele separa valor, data e categoria. Saldo, gráficos e um resumo do
                mês escrito por IA se atualizam sozinhos.
              </p>

              <div className="reveal flex flex-wrap items-center gap-3 mt-8" style={{ '--delay': '240ms' }}>
                <button
                  type="button"
                  onClick={openDemo}
                  className="group inline-flex items-center gap-2 rounded-full bg-pos text-bg pl-6 pr-5 py-3.5 text-[14px] font-semibold transition hover:shadow-[0_0_40px_-6px_rgba(78,217,160,0.7)]"
                >
                  Ver demo
                  <ArrowRight size={16} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-full border border-white/15 px-5 py-3.5 text-[14px] text-text transition hover:border-white/35"
                >
                  Criar conta grátis
                </Link>
              </div>
              <p className="reveal font-mono text-[10.5px] text-muted-2 mt-4 tracking-wide" style={{ '--delay': '300ms' }}>
                Demo sem cadastro · dados fictícios · abre na hora
              </p>
            </div>

            <div className="reveal relative" style={{ '--delay': '200ms' }}>
              <p className="font-mono text-[10.5px] tracking-[0.16em] uppercase text-muted mb-3 text-center lg:text-left">
                Experimente aqui mesmo ↓
              </p>
              <LiveEntry />
            </div>
          </div>

          {/* Linha de status no pé do hero */}
          <div className="relative w-full max-w-[1200px] mx-auto px-5 md:px-8 mt-16 flex items-center justify-between font-mono text-[10.5px] text-muted">
            <span className="flex items-center gap-2" role="status">
              <span className={`w-1.5 h-1.5 rounded-full ${dot}`} aria-hidden="true" />
              {STATUS_TEXT[serverStatus]}
            </span>
            <a href="#como" className="hidden sm:flex items-center gap-1.5 hover:text-text transition">
              role para ver <ArrowDown size={12} aria-hidden="true" />
            </a>
          </div>
        </section>

        {/* ---------- Faixa correndo ---------- */}
        <div className="border-y border-white/[0.07] py-4 overflow-hidden" aria-label="Recursos">
          <div className="marquee-track flex w-max gap-10 whitespace-nowrap">
            {[...MARQUEE, ...MARQUEE].map((item, i) => (
              <span
                key={i}
                aria-hidden={i >= MARQUEE.length ? 'true' : undefined}
                className="flex items-center gap-10 font-display text-[18px] md:text-[22px] text-text/80"
              >
                {item}
                <span className="text-pos">+</span>
              </span>
            ))}
          </div>
        </div>

        {/* ---------- Como funciona ---------- */}
        <section id="como" className="max-w-[1200px] mx-auto px-5 md:px-8 py-24 md:py-32 scroll-mt-20">
          <p className="reveal font-mono text-[11px] tracking-[0.18em] uppercase text-pos">Como funciona</p>
          <h2 className="reveal font-display text-[34px] md:text-[52px] font-semibold tracking-[-0.03em] leading-[1.02] mt-4 max-w-3xl">
            Menos planilha,{' '}
            <span className="font-serif italic font-normal">mais clareza</span> sobre o seu mês.
          </h2>
          <ol className="grid md:grid-cols-3 gap-4 mt-14">
            {STEPS.map((step, i) => (
              <li
                key={step.n}
                className="reveal rounded-[20px] border border-white/[0.08] bg-white/[0.025] p-6 md:p-7"
                style={{ '--delay': `${i * 110}ms` }}
              >
                <span className="font-mono text-[12px] text-pos">{step.n}</span>
                <h3 className="font-display text-[21px] font-semibold tracking-tight mt-6">{step.title}</h3>
                <p className="text-[14px] text-muted leading-relaxed mt-2.5">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* ---------- Telas ---------- */}
        <section id="telas" className="max-w-[1100px] mx-auto px-5 md:px-8 pb-24 md:pb-40 scroll-mt-20">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4 mb-12">
            <div>
              <p className="reveal font-mono text-[11px] tracking-[0.18em] uppercase text-pos">As telas</p>
              <h2 className="reveal font-display text-[34px] md:text-[52px] font-semibold tracking-[-0.03em] leading-[1.02] mt-4">
                O app de verdade,
                <br />
                <span className="font-serif italic font-normal">sem maquiagem.</span>
              </h2>
            </div>
            <button
              type="button"
              onClick={openDemo}
              className="reveal self-start md:self-auto inline-flex items-center gap-2 text-[13.5px] text-pos hover:underline underline-offset-4"
            >
              Abrir na demo <ArrowRight size={14} aria-hidden="true" />
            </button>
          </div>
          <ScreenStack />
        </section>

        {/* ---------- Por dentro ---------- */}
        <section id="por-dentro" className="border-t border-white/[0.07] scroll-mt-20">
          <div className="max-w-[1200px] mx-auto px-5 md:px-8 py-24 md:py-32">
            <div className="grid lg:grid-cols-[0.9fr_1.1fr] gap-12 lg:gap-20">
              <div className="lg:sticky lg:top-28 self-start">
                <p className="reveal font-mono text-[11px] tracking-[0.18em] uppercase text-pos">Por dentro</p>
                <h2 className="reveal font-display text-[34px] md:text-[48px] font-semibold tracking-[-0.03em] leading-[1.03] mt-4">
                  Decisões de engenharia{' '}
                  <span className="font-serif italic font-normal">que dá para explicar.</span>
                </h2>
                <p className="reveal text-[14.5px] text-muted leading-relaxed mt-5 max-w-md">
                  Full stack, do banco ao deploy, feito sozinho. Cada escolha abaixo está no código e documentada no
                  README.
                </p>
                <dl className="reveal mt-8 grid grid-cols-[72px_1fr] gap-x-4 gap-y-3 font-mono text-[11.5px]">
                  {STACK.map(([label, value]) => (
                    <div key={label} className="contents">
                      <dt className="text-muted-2 uppercase tracking-[0.12em]">{label}</dt>
                      <dd className="text-text/85">{value}</dd>
                    </div>
                  ))}
                </dl>
                <a
                  href={GITHUB_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="reveal mt-9 inline-flex items-center gap-2 rounded-full border border-white/15 px-5 py-3 text-[13.5px] transition hover:border-white/35"
                >
                  <Github size={16} aria-hidden="true" /> Ver o código no GitHub
                </a>
              </div>

              <ul className="grid sm:grid-cols-2 gap-3">
                {DECISIONS.map(({ icon: Icon, title, text }, i) => (
                  <li
                    key={title}
                    className="reveal group rounded-[18px] border border-white/[0.08] bg-white/[0.025] p-5 md:p-6 transition hover:border-pos/30 hover:bg-pos/[0.03]"
                    style={{ '--delay': `${(i % 2) * 90}ms` }}
                  >
                    <Icon size={18} className="text-pos" aria-hidden="true" />
                    <h3 className="font-display text-[16.5px] font-semibold tracking-tight mt-4 leading-snug">{title}</h3>
                    <p className="text-[13px] text-muted leading-relaxed mt-2">{text}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        {/* ---------- Chamada final ---------- */}
        <section className="max-w-[1200px] mx-auto px-5 md:px-8 pb-20">
          <div className="reveal relative overflow-hidden rounded-[28px] border border-white/10 bg-[#0d0d12] px-6 py-14 md:px-16 md:py-20 text-center">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{ background: 'radial-gradient(600px 300px at 50% 120%, rgba(78,217,160,0.22), transparent 70%)' }}
            />
            <h2 className="relative font-display text-[34px] md:text-[56px] font-semibold tracking-[-0.035em] leading-[1.02]">
              Ver funcionando leva{' '}
              <span className="font-serif italic font-normal text-pos">zero segundos.</span>
            </h2>
            <p className="relative text-[14.5px] text-muted mt-4 max-w-md mx-auto">
              A demo abre com quatro meses de dados de exemplo. Mexa à vontade: tudo fica só no seu navegador.
            </p>
            <div className="relative flex flex-wrap justify-center gap-3 mt-9">
              <button
                type="button"
                onClick={openDemo}
                className="group inline-flex items-center gap-2 rounded-full bg-pos text-bg pl-6 pr-5 py-3.5 text-[14px] font-semibold transition hover:shadow-[0_0_40px_-6px_rgba(78,217,160,0.7)]"
              >
                Ver demo
                <ArrowRight size={16} className="transition group-hover:translate-x-0.5" aria-hidden="true" />
              </button>
              <Link
                to="/login"
                className="inline-flex items-center rounded-full border border-white/15 px-5 py-3.5 text-[14px] transition hover:border-white/35"
              >
                Já tenho conta
              </Link>
            </div>
          </div>
        </section>
      </main>

      {/* ---------- Rodapé ---------- */}
      <footer ref={footerRef} className="relative border-t border-white/[0.07] overflow-hidden">
        <div className="max-w-[1200px] mx-auto px-5 md:px-8 pt-10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-[12.5px] text-muted">
          <p>
            Feito por <span className="text-text">Francisco Aciole</span>, estudante de Sistemas de Informação em
            Sergipe.
          </p>
          <div className="flex items-center gap-4">
            <a href={PROFILE_GITHUB} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-text transition">
              <Github size={14} aria-hidden="true" /> GitHub
            </a>
            <a href={PROFILE_LINKEDIN} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1.5 hover:text-text transition">
              <Linkedin size={14} aria-hidden="true" /> LinkedIn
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
    </div>
  );
}

export default Landing;
