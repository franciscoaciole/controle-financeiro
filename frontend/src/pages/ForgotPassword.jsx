import { useState } from 'react';
import { Link } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthLayout from '../components/AuthLayout';
import { requestPasswordReset } from '../services/passwordReset';
import { t } from '../i18n/idioma';

const inputClass =
  'w-full bg-panel-strong border border-panel-border rounded-[10px] px-4 py-3 text-base sm:text-[13px] text-text placeholder:text-muted outline-none transition focus:border-accent/60';

function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sentMessage, setSentMessage] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      const message = await requestPasswordReset(email.trim());
      setSentMessage((message && t(message)) || t('Se houver uma conta com esse e-mail, enviamos um link para criar uma senha nova.'));
    } catch (err) {
      if (!err.response) setError(t('Sem conexão com o servidor. Tente novamente.'));
      else setError(t(err.response.data?.error || '') || t('Não foi possível enviar agora. Tente novamente.'));
    } finally {
      setLoading(false);
    }
  }

  const backToLogin = (
    <Link to="/login" className="text-accent hover:underline underline-offset-4">
      {t('Voltar para o login')}
    </Link>
  );

  if (sentMessage) {
    return (
      <AuthLayout title={t('Confira seu e-mail')} subtitle={t('O link chega em alguns minutos.')} footer={backToLogin}>
        <div className="flex flex-col items-center gap-4 text-center" role="status">
          <span className="grid place-items-center size-12 rounded-full bg-accent/15 text-accent">
            <MailCheck size={22} aria-hidden="true" />
          </span>
          <p className="text-[13.5px] leading-relaxed text-text">{sentMessage}</p>
          <p className="text-[12px] text-muted">{t('Não chegou? Olhe a caixa de spam ou peça de novo daqui a pouco.')}</p>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('Esqueci a senha')}
      subtitle={t('Mandamos um link para você criar uma senha nova.')}
      footer={backToLogin}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] text-muted">{t('E-mail da conta')}</span>
          <input
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t('voce@exemplo.com')}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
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
          {loading ? t('Enviando...') : t('Enviar link')}
        </button>
      </form>
    </AuthLayout>
  );
}

export default ForgotPassword;
