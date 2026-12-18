// Lê a validade (exp) de um JWT sem conferir a assinatura: serve só para
// decidir a tela de abertura. Quem garante a sessão continua sendo o servidor.
export function tokenExpired(token, now = Date.now()) {
  if (typeof token !== 'string') return true;
  const part = token.split('.')[1];
  if (!part) return true;
  try {
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    const { exp } = JSON.parse(json);
    if (typeof exp !== 'number') return false; // sem validade: o servidor decide
    return exp * 1000 <= now;
  } catch {
    return true;
  }
}

// Sessão longa: o servidor manda um token novo (cabeçalho X-Session-Token)
// quando o atual tem mais de um dia. Só troca se já houver sessão salva
// (uma resposta que chega depois de "Sair" não pode reabrir a conta) e se o
// novo for um token válido e ainda no prazo.
export function renewedToken(current, fresh, now = Date.now()) {
  if (typeof current !== 'string' || !current) return null;
  if (typeof fresh !== 'string' || fresh === current) return null;
  if (fresh.split('.').length !== 3 || tokenExpired(fresh, now)) return null;
  return fresh;
}

// O pedido saiu com um token que já não é o salvo (a senha mudou ou entrou de novo
// enquanto ele viajava): o 401 ou a renovação dele são da sessão antiga.
// leavingToken: token que está sendo trocado agora (senha nova a caminho). O servidor
// já recusa esse token antes de a resposta com o novo chegar ao app.
export function isStaleRequest(sentToken, currentToken, leavingToken = null) {
  if (sentToken && leavingToken && sentToken === leavingToken) return true;
  return Boolean(sentToken) && Boolean(currentToken) && sentToken !== currentToken;
}
