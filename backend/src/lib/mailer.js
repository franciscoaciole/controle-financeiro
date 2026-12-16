// Envio de e-mail pelo Resend, via API HTTP (sem SDK: um fetch basta).
// Sem RESEND_API_KEY o envio é simulado: o job roda, registra no log e
// nada sai. Assim dá para testar tudo antes de ter conta no provedor.
const RESEND_URL = 'https://api.resend.com/emails';
const DEFAULT_FROM = 'Finan+ <onboarding@resend.dev>';

function isEmailConfigured(env = process.env) {
  return Boolean(env.RESEND_API_KEY);
}

// Remetente: MAIL_FROM (domínio próprio, ex.: "Finan+ <nao-responda@finanmais.com.br>").
// DIGEST_FROM fica como nome antigo da mesma variável.
function mailFrom(env = process.env) {
  return env.MAIL_FROM || env.DIGEST_FROM || DEFAULT_FROM;
}

// O remetente de teste do Resend (onboarding@resend.dev) só entrega para o
// dono da conta. "Esqueci a senha" precisa chegar a qualquer pessoa, então só
// liga com a chave E um remetente de domínio próprio.
function hasOwnSender(env = process.env) {
  return Boolean(env.MAIL_FROM || env.DIGEST_FROM);
}

// No log aparece "fr***@gmail.com", nunca o endereço inteiro
function maskEmail(email) {
  const [user, domain] = String(email).split('@');
  return `${user.slice(0, 2)}***@${domain || ''}`;
}

async function sendEmail({ to, subject, html, text }, { env = process.env, fetchImpl = fetch } = {}) {
  if (!isEmailConfigured(env)) {
    console.log(`[e-mail simulado] para ${maskEmail(to)}: ${subject}`);
    return { dryRun: true };
  }

  const response = await fetchImpl(RESEND_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ from: mailFrom(env), to: [to], subject, html, text }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    throw new Error(`O provedor de e-mail respondeu ${response.status}.`);
  }
  const data = await response.json().catch(() => ({}));
  return { id: data.id || null, dryRun: false };
}

module.exports = { sendEmail, isEmailConfigured, hasOwnSender, mailFrom, maskEmail };
