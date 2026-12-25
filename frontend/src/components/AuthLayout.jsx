import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import LanguageSwitch from './LanguageSwitch';
import { t } from '../i18n/idioma';

function AuthLayout({ title, subtitle, children, footer }) {
  useEffect(() => {
    document.title = `${title} · Finan+`;
  }, [title]);

  return (
    <div className="relative min-h-dvh bg-bg text-text grid lg:grid-cols-2">
      {/* Lado do formulário */}
      <div className="flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-sm">
          {/* Marca pequena, visível só no celular */}
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 mb-12 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
            aria-label={t('Finan+, voltar para a página inicial')}
          >
            <img src="/logo.svg" alt="" className="w-9 h-9" />
            <span className="font-display text-[15px] font-semibold">Finan+</span>
          </Link>

          <h1 className="font-display text-[30px] font-semibold tracking-tight">
            {title}
            <span className="text-lime">.</span>
          </h1>
          <p className="text-muted text-[13px] mt-2 mb-8">{subtitle}</p>

          {children}

          <div className="mt-8 text-center text-[12.5px] text-muted">{footer}</div>
          <p className="mt-4 text-center text-[12px] text-muted">
            <Link to="/privacidade" className="inline-flex min-h-11 items-center hover:text-text underline-offset-4 hover:underline">
              {t('Como cuidamos dos seus dados')}
            </Link>
          </p>
        </div>
      </div>

      {/* Lado da marca (escondido em telas pequenas) */}
      <div className="relative hidden lg:flex items-center justify-center overflow-hidden border-l border-panel-border px-12">
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 25% 15%, rgba(237,234,224,0.10), transparent 55%), radial-gradient(circle at 80% 90%, rgba(200, 240, 49,0.10), transparent 50%)',
          }}
        />

        <div className="relative flex flex-col items-center text-center">
          <img src="/logo.svg" alt="Finan+" className="w-40 h-40" />
          <h2 className="font-display text-[34px] font-semibold tracking-tight mt-6">
            Finan+
          </h2>
          <p className="text-muted text-[14px] mt-2 max-w-xs">
            {t('Suas receitas e despesas em um só lugar, de forma simples.')}
          </p>
        </div>
      </div>

      {/* Idioma no canto de cima: no celular fica à direita da marca, no
          computador sobre o lado da marca, sem cobrir o formulário */}
      <div className="absolute top-3 right-3 z-20 lg:top-5 lg:right-5">
        <LanguageSwitch />
      </div>
    </div>
  );
}

export default AuthLayout;
