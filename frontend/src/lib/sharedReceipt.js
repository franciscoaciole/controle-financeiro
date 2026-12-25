// Pega (e apaga na hora) o comprovante que o app do banco compartilhou com o
// Finan+. O service worker guarda por segundos em /compartilhar; ver public/sw.js.
import { t } from '../i18n/idioma.js';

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
      savedAt: Number((image || text)?.headers.get('X-Guardado-Em')) || 0,
    };
    await caches.delete(SHARE_CACHE);
    return shared.file || shared.text ? shared : null;
  } catch {
    return null;
  }
}

// Salvar sozinho (sem o cartão de conferir) só quando tudo indica que veio
// agora do compartilhar do sistema: app instalado, aberto pelo redirecionamento
// do /compartilhar e item recém-chegado. Qualquer dúvida: cartão de conferir.
export const SHARE_FRESH_MS = 2 * 60 * 1000;
export function canAutoSaveShared({ standalone, fromShare, savedAt, now = Date.now() }) {
  if (!standalone || !fromShare) return false;
  const age = now - Number(savedAt);
  return Number.isFinite(age) && age >= 0 && age <= SHARE_FRESH_MS;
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

// Acha o texto que o atalho mandou no endereço. O nome certo é ?texto=, mas o
// atalho pode ter sido montado de jeitos parecidos: aceita também ?text=, ?t=,
// #texto=, o texto sem nome (/registrar?mercado%20pago...) e texto codificado duas vezes.
const TEXT_KEYS = ['texto', 'text', 't', 'q'];
function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
export function sharedTextFromUrl(search = '', hash = '') {
  for (const raw of [search, hash]) {
    const params = new URLSearchParams(String(raw || '').replace(/^[?#]/, ''));
    for (const key of TEXT_KEYS) {
      const value = params.get(key);
      if (value && value.trim()) return undoDoubleEncoding(value);
    }
    // Texto colado direto, sem "texto=": vira uma chave só, sem valor (e com espaços)
    const entries = Array.from(params.entries());
    if (entries.length === 1 && !entries[0][1] && /\S\s+\S/.test(entries[0][0])) {
      return undoDoubleEncoding(entries[0][0]);
    }
  }
  return '';
}
// "mercado%20pago%0ATotal" (codificado duas vezes) volta a ser texto normal
function undoDoubleEncoding(value) {
  if (!/\s/.test(value) && /%(20|0A|0D|24|2C|3A)/i.test(value)) return safeDecode(value);
  return value;
}

// Arquivo colado (Ctrl+V) ou arrastado: devolve o primeiro print, foto ou PDF
const DROPPABLE = /^(image\/|application\/pdf$)/;
export function receiptFromTransfer(transfer) {
  const files = Array.from(transfer?.files || []);
  return files.find((file) => DROPPABLE.test(file.type || '') || /\.pdf$/i.test(file.name || '')) || null;
}

export function transferHasReceipt(transfer) {
  return Array.from(transfer?.items || []).some((item) => item.kind === 'file' && DROPPABLE.test(item.type || ''));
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
      return t('Print ou PDF. Ou compartilhe do app do banco.');
    case 'ios':
      return t('Print ou PDF. Ou pelo atalho no Compartilhar.');
    case 'mac':
      return t('Print ou PDF: escolha, cole com ⌘V ou arraste pra cá');
    case 'desktop':
      return t('Print ou PDF: escolha, cole com Ctrl+V ou arraste');
    default:
      return t('Print, foto ou PDF: Pix, notificação ou compra');
  }
}
