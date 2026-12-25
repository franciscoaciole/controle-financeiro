import { locale } from '../i18n/idioma.js';

// Dados públicos da política de privacidade. Mudou algo aqui ou na página?
// Atualize UPDATED_AT (ano-mês-dia): a data aparece no topo da política,
// escrita no idioma escolhido ("18 de dezembro de 2026" em português).
export const PRIVACY_UPDATED_AT = '2026-12-18';

export function privacyUpdatedLabel() {
  // meio-dia: a data não muda de dia em nenhum fuso horário
  return new Date(`${PRIVACY_UPDATED_AT}T12:00:00`).toLocaleDateString(locale(), {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

// Canal para pedidos sobre dados pessoais (LGPD, art. 18 e art. 41).
// Recebe e-mail quando o domínio finanmais.com.br estiver ativo
// (redirecionamento grátis do Cloudflare para o Gmail: docs/esqueci-a-senha.md).
export const PRIVACY_CONTACT_EMAIL = 'contato@finanmais.com.br';
