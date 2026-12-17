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

// Compartilhar direto do app do banco: nativo no Android com o app instalado;
// no iPhone e no iPad, pelo atalho do app Atalhos (ver README)
export function isAppleMobile(nav = typeof navigator === 'undefined' ? null : navigator) {
  if (!nav) return false;
  // iPad com iPadOS se apresenta como Mac, mas tem tela de toque
  return /iphone|ipad|ipod/i.test(nav.userAgent) || (/macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1);
}

// Link do iCloud do atalho "Finan+" (vazio até o atalho ser publicado). Só aceita
// endereço do próprio iCloud, para o botão nunca levar a outro lugar.
export function iosShortcutUrl(raw = import.meta.env?.VITE_IOS_SHORTCUT_URL) {
  const url = String(raw || '').trim();
  return /^https:\/\/www\.icloud\.com\/shortcuts\/[A-Za-z0-9]+$/.test(url) ? url : '';
}

// Texto que chega por link (/registrar?texto=...), vindo do atalho do iPhone.
// Vem de fora: limita o tamanho, tira caracteres de controle e nunca salva sozinho.
export const MAX_SHARED_TEXT = 2000;
export function cleanSharedText(raw) {
  if (typeof raw !== 'string') return '';
  // Troca caracteres de controle (menos quebra de linha e tab) por espaço
  let clean = '';
  for (const char of raw.slice(0, MAX_SHARED_TEXT)) {
    const code = char.charCodeAt(0);
    clean += (code < 32 && char !== '\n' && char !== '\t') || code === 127 ? ' ' : char;
  }
  return clean.trim();
}

// Imagem colada (Ctrl+V) ou arrastada: devolve o primeiro arquivo de imagem
export function imageFromTransfer(transfer) {
  const files = Array.from(transfer?.files || []);
  return files.find((file) => file.type?.startsWith('image/')) || null;
}

export function transferHasImage(transfer) {
  return Array.from(transfer?.items || []).some((item) => item.kind === 'file' && item.type?.startsWith('image/'));
}

// Como esse aparelho manda o print: muda só a dica embaixo de "Ler print"
export function receiptDevice(nav = typeof navigator === 'undefined' ? null : navigator, finePointer) {
  if (!nav) return 'other';
  if (/android/i.test(nav.userAgent)) return 'android';
  if (isAppleMobile(nav)) return 'ios';
  const fine =
    finePointer ?? (typeof window !== 'undefined' && window.matchMedia?.('(hover: hover) and (pointer: fine)').matches);
  if (fine) return /mac/i.test(nav.platform || nav.userAgent) ? 'mac' : 'desktop';
  return 'other';
}

export function receiptHint(device) {
  switch (device) {
    case 'android':
      return 'Pix, notificação ou compra. Ou compartilhe do app do banco.';
    case 'ios':
      return 'Pix, notificação ou compra. Ou pelo atalho no Compartilhar.';
    case 'mac':
      return 'Escolha o arquivo, cole com ⌘V ou arraste pra cá';
    case 'desktop':
      return 'Escolha o arquivo, cole com Ctrl+V ou arraste pra cá';
    default:
      return 'Pix, notificação do banco ou compra no cartão';
  }
}
