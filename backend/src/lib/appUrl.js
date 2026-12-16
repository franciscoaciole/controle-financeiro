// Endereço do app que vai nos e-mails (resumo semanal e "esqueci a senha").
// Em produção é o web.app; APP_URL troca quando houver domínio próprio.
const DEFAULT_APP_URL = 'https://meufinanmais.web.app';

function appUrl(env = process.env) {
  return (env.APP_URL || DEFAULT_APP_URL).replace(/\/+$/, '');
}

module.exports = { appUrl, DEFAULT_APP_URL };
