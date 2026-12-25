import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import PasswordField from '../components/PasswordField';
import { resetPassword } from '../services/passwordReset';
import { showToast } from '../lib/toast';
import { t } from '../i18n/idioma';

// O código vem no fragmento (#token=...): o navegador não o manda ao
// servidor nem para outros sites. Lido uma vez e tirado da barra de endereço.
function readToken() {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get('token') || '';
  if (token && window.history.replaceState) {
    window.history.replaceState(null, '', window.location.pathname);
  }
  return token;
}

function ResetPassword() {
  const [token] = useState(readToken);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading) return;
    setError('');
    setLoading(true);
    try {
      await resetPassword(token, password);
      showToast(t('Senha nova criada. Entre com ela.'), 'success');
      navigate('/login', { replace: true });
    } catch (err) {
      if (!err.response) setError(t('Sem conexão com o servidor. Tente novamente.'));
      else setError(t(err.response.data?.error || '') || t('Não foi possível criar a senha nova.'));
      setLoading(false);
    }
  }

  const askAgain = (
    <Link to="/esqueci-senha" className="text-accent hover:underline underline-offset-4">
      {t('Pedir um link novo')}
    </Link>
  );

  if (!token) {
    return (
      <AuthLayout title={t('Link incompleto')} subtitle={t('Abra o link do e-mail de novo ou peça outro.')} footer={askAgain}>
        <p className="text-[13px] text-muted text-center">{t('O link vale por 30 minutos e funciona uma vez só.')}</p>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title={t('Crie uma senha nova')}
      subtitle={t('Ao salvar, todos os aparelhos saem da conta.')}
      footer={askAgain}
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <PasswordField
          label={t('Senha nova')}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={t('Mínimo de 8 caracteres')}
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
        />

        {error && <p className="text-neg text-[12.5px]">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="bg-accent text-bg rounded-[10px] py-3 mt-2 text-[13px] font-semibold transition hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? t('Salvando...') : t('Salvar senha nova')}
        </button>
      </form>
    </AuthLayout>
  );
}

export default ResetPassword;
