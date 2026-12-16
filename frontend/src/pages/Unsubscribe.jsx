import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AuthLayout from '../components/AuthLayout';
import { unsubscribeDigest } from '../services/digest';
import { getErrorMessage } from '../lib/toast';

// Página do link "Parar de receber" do e-mail. A pessoa confirma com um
// clique: se o descadastro acontecesse só de abrir a página, os leitores de
// e-mail que abrem links para checar segurança descadastrariam sozinhos.
function Unsubscribe() {
  const [params] = useSearchParams();
  const token = params.get('token');
  const [state, setState] = useState(token ? 'idle' : 'invalid');
  const [error, setError] = useState('');

  async function handleConfirm() {
    setState('sending');
    try {
      await unsubscribeDigest(token);
      setState('done');
    } catch (err) {
      setError(getErrorMessage(err, 'Não foi possível cancelar agora. Tente de novo.'));
      setState('error');
    }
  }

  const back = (
    <Link to="/" className="text-text hover:underline">
      Ir para o Finan+
    </Link>
  );

  if (state === 'done') {
    return (
      <AuthLayout title="Pronto" subtitle="Você não vai mais receber o resumo semanal." footer={back}>
        <p className="text-[12.5px] text-muted">
          Se mudar de ideia, dá para ligar de novo em Planejamento, dentro do app.
        </p>
      </AuthLayout>
    );
  }

  if (state === 'invalid') {
    return (
      <AuthLayout title="Link incompleto" subtitle="Abra o link direto do e-mail, ou desligue o resumo em Planejamento." footer={back} />
    );
  }

  return (
    <AuthLayout title="Parar o resumo" subtitle="Confirme para não receber mais o e-mail de toda segunda." footer={back}>
      <button
        type="button"
        onClick={handleConfirm}
        disabled={state === 'sending'}
        className="w-full bg-accent text-bg rounded-[10px] py-3 text-[13px] font-semibold transition hover:opacity-90 disabled:opacity-50"
      >
        {state === 'sending' ? 'Cancelando...' : 'Parar de receber'}
      </button>
      {state === 'error' && (
        <p role="alert" className="text-neg text-[12px] mt-3">
          {error}
        </p>
      )}
    </AuthLayout>
  );
}

export default Unsubscribe;
