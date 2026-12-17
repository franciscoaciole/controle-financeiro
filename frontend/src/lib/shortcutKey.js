// Chave pessoal do atalho do iPhone.
// O atalho abre /registrar#chave=...&texto=... e o app só salva o gasto direto
// se a chave for a desta conta (o servidor confere). Sem ela, um link montado
// por outra pessoa abriria o app e salvaria um gasto sozinho; agora ele só
// abre o cartão de conferir, e nada é salvo sem o toque em Salvar.
// A chave vai no fragmento (#): o navegador não manda o que vem depois do #
// ao servidor do site, então ela não aparece em log de hospedagem.

const KEY_RE = /^[A-Za-z0-9_-]{16,64}$/;

// Lê a chave do endereço (#chave=... ou ?chave=...). Formato errado vale como sem chave.
export function shortcutKeyFromUrl(search = '', hash = '') {
  for (const raw of [hash, search]) {
    const value = new URLSearchParams(String(raw || '').replace(/^[?#]/, '')).get('chave');
    if (value && KEY_RE.test(value.trim())) return value.trim();
  }
  return '';
}

export const APP_ORIGIN = 'https://meufinanmais.web.app';

// Começo do endereço que vai na ação URL do atalho; o texto lido entra no fim
export function shortcutUrlPrefix(key, origin = APP_ORIGIN) {
  return `${origin}/registrar#chave=${key}&texto=`;
}

// App instalado (Android/TWA): o compartilhar do sistema só abre o app assim.
// Um formulário de outro site postando em /compartilhar abre numa aba comum.
export function isStandalone(win = typeof window === 'undefined' ? null : window) {
  if (!win) return false;
  return Boolean(win.matchMedia?.('(display-mode: standalone)').matches || win.navigator?.standalone === true);
}
