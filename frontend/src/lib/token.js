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
