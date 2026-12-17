import { useEffect, useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { safeRedirect } from '../lib/redirect';
import { useAuth } from '../context/useAuth';
import AuthLayout from '../components/AuthLayout';
import ServerStatus from '../components/ServerStatus';
import { useServerStatus } from '../hooks/useServerStatus';
import { getPasswordResetStatus } from '../services/passwordReset';

const inputClass =
  'w-full bg-panel-strong border border-panel-border rounded-[10px] px-4 py-3 text-base sm:text-[13px] text-text placeholder:text-muted outline-none transition focus:border-accent/60';

function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  // "Esqueci a senha" só aparece quando o servidor consegue mandar o e-mail
  const [canReset, setCanReset] = useState(false);

  const { login, startDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const serverStatus = useServerStatus();

  useEffect(() => {
    let active = true;
    getPasswordResetStatus().then((enabled) => {
      if (active) setCanReset(enabled);
    });
    return () => {
      active = false;
    };
  }, []);

  function handleDemo() {
    if (startDemo()) navigate('/dashboard');
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await login(email, password);
      navigate(safeRedirect(location.state?.from), { replace: true });
    } catch (err) {
      if (!err.response) {
        setError('Sem conexão com o servidor. Tente novamente.');
      } else if (err.response.status === 429) {
        setError(err.response.data?.error || 'Muitas tentativas. Aguarde um pouco.');
      } else {
        setError('Email ou senha inválidos.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      title="Faça seu login"
      subtitle="Entre para acompanhar suas finanças."
      footer={
        <>
          Ainda não tem conta?{' '}
          <Link to="/register" className="text-accent hover:underline underline-offset-4">
            Cadastre-se
          </Link>
        </>
      }
    >
      <ServerStatus showDemoHint />

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted">Email</span>
          <input
            type="email"
            autoComplete="email"
            placeholder="voce@exemplo.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            required
          />
        </label>

        <label className="flex flex-col gap-1.5">
          <span className="flex items-center justify-between text-[11px] text-muted">
            Senha
            {canReset && (
              <Link
                to="/esqueci-senha"
                className="-my-3 py-3 text-accent hover:underline underline-offset-4"
              >
                Esqueci a senha
              </Link>
            )}
          </span>
          <input
            type="password"
            autoComplete="current-password"
            placeholder="Sua senha"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
            required
          />
        </label>

        {error && <p className="text-neg text-[12.5px]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="bg-accent text-bg rounded-[10px] py-3 mt-2 text-[13px] font-semibold transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading
            ? serverStatus === 'ready'
              ? 'Entrando...'
              : 'Acordando o servidor...'
            : 'Entrar'}
        </button>
      </form>

      <div className="flex items-center gap-3 my-6 text-[11px] text-muted-2" aria-hidden="true">
        <span className="h-px flex-1 bg-panel-border" />
        ou
        <span className="h-px flex-1 bg-panel-border" />
      </div>

      <button
        type="button"
        onClick={handleDemo}
        className="w-full border border-panel-border bg-panel rounded-[10px] py-3 text-[13px] font-medium text-text transition hover:border-accent/40 hover:bg-panel-strong"
      >
        Ver demonstração sem cadastro
      </button>
    </AuthLayout>
  );
}

export default Login;
