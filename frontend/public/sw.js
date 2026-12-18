// Service worker do Finan+.
//
// Faz uma coisa só: sem internet, mostra uma tela de "sem conexão" com a cara
// do app no lugar da página de erro do navegador (o dinossauro). Isso deixa o
// site instalável e é o que o app Android (TWA) espera ao abrir offline.
//
// De propósito, NÃO guarda nada em cache (a única exceção é o comprovante
// compartilhado, guardado por segundos até o app ler, ver /compartilhar):
// - dados financeiros nunca ficam salvos no aparelho por aqui (privacidade, e
//   nada de mostrar saldo velho como se fosse atual);
// - os arquivos do site já ficam no cache do navegador por 1 ano (nomes com
//   hash, ver firebase.json), então um cache próprio não deixaria nada mais rápido.
// A API (Render) nem passa por aqui: só as navegações deste site.

const OFFLINE_HTML = (retryUrl) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="theme-color" content="#08080C">
<title>Sem conexão · Finan+</title>
<style>
  html,body{margin:0;height:100%;background:#08080C;color:#F5F5F4;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;padding:32px 24px;box-sizing:border-box;text-align:center}
  svg{width:56px;height:56px}
  h1{margin:8px 0 0;font-size:22px;font-weight:600;letter-spacing:-0.01em}
  p{margin:0;max-width:300px;color:#87868F;font-size:15px;line-height:1.5}
  a{margin-top:12px;display:inline-flex;align-items:center;justify-content:center;min-height:48px;padding:0 28px;border-radius:12px;background:#C8F031;color:#08080C;font-weight:600;font-size:15px;text-decoration:none}
  a:focus-visible{outline:2px solid #F5F5F4;outline-offset:3px}
</style>
</head>
<body>
<main>
  <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#C8F031" transform="translate(3.2 3.2) scale(0.9)"><rect x="6" y="6" width="23.5" height="23.5" rx="12"/><rect x="17.75" y="17.75" width="11.75" height="11.75" rx="2"/><rect x="34.5" y="6" width="23.5" height="23.5" rx="12"/><rect x="34.5" y="17.75" width="11.75" height="11.75" rx="2"/><rect x="6" y="34.5" width="23.5" height="23.5" rx="12"/><rect x="17.75" y="34.5" width="11.75" height="11.75" rx="2"/><rect x="34.5" y="34.5" width="23.5" height="23.5" rx="12"/><rect x="34.5" y="34.5" width="11.75" height="11.75" rx="2"/></g></svg>
  <h1>Sem conexão</h1>
  <p>O Finan+ precisa de internet para mostrar seus números atualizados. Seus dados estão salvos e voltam assim que a conexão voltar.</p>
  <a href="${retryUrl}">Tentar de novo</a>
</main>
</body>
</html>`;

// Só o caminho do próprio site entra no link, escapado
function safeRetryUrl(requestUrl) {
  try {
    const url = new URL(requestUrl);
    if (url.origin !== self.location.origin) return '/';
    return (url.pathname + url.search).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  } catch {
    return '/';
  }
}

self.addEventListener('install', () => {
  // Versão nova entra na hora: não há cache para migrar
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // Pré-carregamento da navegação: a página começa a baixar enquanto o
      // service worker acorda, então ter um SW não deixa a abertura mais lenta
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.enable();
      }
      await self.clients.claim();
    })()
  );
});

// Comprovante compartilhado do app do banco (Android, app instalado): print ou PDF.
// O sistema manda um POST para /compartilhar; aqui ele fica guardado só até o
// app abrir e ler (o app apaga na hora). Fora isso, nada é guardado.
const SHARE_CACHE = 'finan-compartilhado';
const MAX_SHARE_BYTES = 8 * 1024 * 1024;

async function holdShared(request) {
  try {
    const form = await request.formData();
    const cache = await caches.open(SHARE_CACHE);
    const file = form.get('comprovante');
    const text = [form.get('title'), form.get('text'), form.get('url')]
      .filter((v) => typeof v === 'string' && v.trim())
      .join('\n')
      .slice(0, 4000);
    // Hora em que chegou: o app só salva sozinho o que acabou de chegar. Um site
    // que posta aqui numa janela e fecha antes do app ler deixaria o item
    // esperando; aberto depois, ele vira cartão de conferir, nunca gasto salvo.
    const savedAt = String(Date.now());
    if (file && typeof file !== 'string' && file.size > 0 && file.size <= MAX_SHARE_BYTES && /^(image\/|application\/pdf$)/.test(file.type)) {
      await cache.put('/compartilhado/imagem', new Response(file, { headers: { 'Content-Type': file.type, 'X-Guardado-Em': savedAt } }));
    }
    if (text) {
      await cache.put('/compartilhado/texto', new Response(text, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Guardado-Em': savedAt } }));
    }
  } catch {
    // Se não deu para ler, o app abre normalmente
  }
  return Response.redirect('/dashboard?compartilhado=1', 303);
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method === 'POST' && url.origin === self.location.origin && url.pathname === '/compartilhar') {
    event.respondWith(holdShared(event.request));
    return;
  }
  if (event.request.mode !== 'navigate') return;

  event.respondWith(
    (async () => {
      try {
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(event.request);
      } catch {
        return new Response(OFFLINE_HTML(safeRetryUrl(event.request.url)), {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
        });
      }
    })()
  );
});
