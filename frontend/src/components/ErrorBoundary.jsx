import { Component } from 'react';
import { useLocation } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { t } from '../i18n/idioma';

// Rede de segurança: um erro numa tela não pode virar tela branca.
// Mostra o aviso na cara do app, deixa tentar de novo e se refaz sozinho
// quando a pessoa troca de tela (resetKey = caminho atual).
class Boundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    // Só o tipo e a mensagem: nada de dado da pessoa no console
    console.error('Erro na tela:', error?.name, error?.message);
  }

  componentDidUpdate(previous) {
    if (this.state.failed && previous.resetKey !== this.props.resetKey) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main
        role="alert"
        className="min-h-[100dvh] flex flex-col items-center justify-center gap-4 px-6 text-center bg-bg text-text"
      >
        <h1 className="font-display text-[22px] font-semibold tracking-tight">{t('Algo deu errado nesta tela')}</h1>
        <p className="text-muted text-[15px] max-w-[320px]">
          {t('Seus dados estão salvos. Tente de novo; se continuar, volte para o início.')}
        </p>
        <div className="flex flex-col gap-3 w-full max-w-[280px] mt-2">
          <button
            type="button"
            onClick={() => this.setState({ failed: false })}
            className="min-h-12 rounded-[12px] bg-lime text-bg font-semibold text-[15px] inline-flex items-center justify-center gap-2"
          >
            <RotateCcw size={18} aria-hidden="true" />
            {t('Tentar de novo')}
          </button>
          <a
            href="/dashboard"
            className="min-h-12 rounded-[12px] border border-panel-border text-[15px] inline-flex items-center justify-center"
          >
            {t('Voltar ao início')}
          </a>
        </div>
      </main>
    );
  }
}

function ErrorBoundary({ children }) {
  const location = useLocation();
  return <Boundary resetKey={location.pathname}>{children}</Boundary>;
}

export default ErrorBoundary;
