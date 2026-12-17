// Para onde voltar depois do login. Só aceita caminho interno do próprio app
// ("/registrar?texto=..."), nunca outro site ("//site.com", "https://...").
export function safeRedirect(from, fallback = '/dashboard') {
  if (typeof from !== 'string') return fallback;
  if (!from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return fallback;
  if (from.startsWith('/login') || from.startsWith('/register')) return fallback;
  return from.slice(0, 2500);
}
