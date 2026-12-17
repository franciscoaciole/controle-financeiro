// Pega (e apaga na hora) o comprovante que o app do banco compartilhou com o
// Finan+. O service worker guarda por segundos em /compartilhar; ver public/sw.js.
const SHARE_CACHE = 'finan-compartilhado';

export async function takeSharedReceipt() {
  if (typeof caches === 'undefined') return null;
  try {
    if (!(await caches.has(SHARE_CACHE))) return null;
    const cache = await caches.open(SHARE_CACHE);
    const [image, text] = await Promise.all([
      cache.match('/compartilhado/imagem'),
      cache.match('/compartilhado/texto'),
    ]);
    const shared = {
      file: image ? await image.blob() : null,
      text: text ? await text.text() : '',
    };
    await caches.delete(SHARE_CACHE);
    return shared.file || shared.text ? shared : null;
  } catch {
    return null;
  }
}

// Compartilhar direto do app do banco só existe no Android com o app instalado
export function canReceiveShares() {
  return typeof navigator !== 'undefined' && /android/i.test(navigator.userAgent);
}
