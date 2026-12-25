// Lê o comprovante em qualquer formato que faz sentido: print/foto, PDF ou texto.
// Tudo no próprio aparelho: nada vai a servidor nem a IA.
// - imagem: leitor de print (Tesseract), ver receiptReader.js
// - PDF: pega o texto do próprio PDF (pdf.js); se for PDF escaneado (sem texto),
//   desenha a 1ª página e passa pelo leitor de print
// - texto (.txt): lê direto
import { readReceiptImage, MAX_IMAGE_BYTES } from './receiptReader.js';
import { t } from '../i18n/idioma.js';

export const MAX_RECEIPT_BYTES = MAX_IMAGE_BYTES; // 8 MB pra qualquer tipo
const MAX_PDF_PAGES = 3; // comprovante tem 1 ou 2 páginas; extrato inteiro vai pela importação
const MAX_TEXT = 4000;

// O que o seletor de arquivo oferece (no iPhone: Fotos, Câmera e Arquivos)
export const RECEIPT_ACCEPT = 'image/*,application/pdf,.pdf,text/plain,.txt';

// 'image' | 'pdf' | 'text' | null. Usa o tipo e, se vier vazio (comum no iPhone), a extensão.
export function receiptFileKind(file) {
  if (!file) return null;
  const type = String(file.type || '').toLowerCase();
  const name = String(file.name || '').toLowerCase();
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|heic|heif|bmp)$/.test(name)) return 'image';
  if (type === 'application/pdf' || name.endsWith('.pdf')) return 'pdf';
  if (type === 'text/plain' || name.endsWith('.txt')) return 'text';
  return null;
}

export function checkReceiptFile(file) {
  const kind = receiptFileKind(file);
  if (!kind) throw new Error(t('Esse arquivo não dá pra ler. Use print, foto, PDF ou texto do comprovante.'));
  if (file.size > MAX_RECEIPT_BYTES) throw new Error(t('Arquivo grande demais (máximo de 8 MB).'));
  return kind;
}

// Junta os pedaços de texto de uma página do PDF em linhas
export function textFromPdfItems(items = []) {
  let out = '';
  for (const item of items) {
    if (typeof item?.str !== 'string') continue;
    out += item.str;
    if (item.hasEOL) out += '\n';
    else if (item.str && !out.endsWith(' ')) out += ' ';
  }
  return out
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

async function loadPdfJs() {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.min.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  // O worker vem do próprio site (assets), sem CDN
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  return pdfjs;
}

// Escala do desenho da página escaneada: 2x deixa a letra boa pro leitor, mas
// uma página grande (A3, ou um PDF com tamanho absurdo) passava do limite de
// desenho do Safari (~16 milhões de pixels) e o print saía em branco ou travava.
// Teto de 2.400 px no lado maior: sobra nitidez para um comprovante.
export const MAX_PDF_RENDER_SIDE = 2400;
export function pdfRenderScale(baseViewport) {
  const side = Math.max(Number(baseViewport?.width) || 0, Number(baseViewport?.height) || 0);
  if (!(side > 0)) return 1;
  return Math.min(2, MAX_PDF_RENDER_SIDE / side);
}

async function readPdf(file, onProgress) {
  onProgress?.('lendo');
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  // isEvalSupported: false — o site não libera eval (Content-Security-Policy)
  const task = pdfjs.getDocument({ data, isEvalSupported: false });
  const doc = await task.promise;
  try {
    const pages = Math.min(doc.numPages, MAX_PDF_PAGES);
    let text = '';
    for (let n = 1; n <= pages; n += 1) {
      const page = await doc.getPage(n);
      const content = await page.getTextContent();
      text += `${textFromPdfItems(content.items)}\n`;
    }
    if (text.replace(/\s/g, '').length >= 8) return text.trim();

    // PDF escaneado (só imagem): desenha a 1ª página e lê como print
    const page = await doc.getPage(1);
    const viewport = page.getViewport({ scale: pdfRenderScale(page.getViewport({ scale: 1 })) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('sem imagem');
    try {
      await page.render({ canvas, canvasContext: context, viewport }).promise;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('sem imagem');
      return await readReceiptImage(new File([blob], 'pagina.png', { type: 'image/png' }), { onProgress });
    } finally {
      // Solta a memória do desenho na hora (no iPhone ela é curta)
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    // pdf.js 6: quem libera o worker é a tarefa de carga (o documento não tem mais destroy)
    task.destroy().catch(() => {});
  }
}

export async function readReceiptFile(file, { onProgress } = {}) {
  const kind = checkReceiptFile(file);
  if (kind === 'image') {
    // HEIC e afins chegam sem tipo às vezes: o leitor de print exige image/*
    const image = file.type?.startsWith('image/') ? file : new File([file], file.name || 'print', { type: 'image/png' });
    return readReceiptImage(image, { onProgress });
  }
  if (kind === 'text') return (await file.text()).slice(0, MAX_TEXT);
  try {
    return await readPdf(file, onProgress);
  } catch (error) {
    // Erro do leitor de print (PDF escaneado) já vem explicado
    if (error?.code === 'receipt-timeout' || error?.code === 'receipt-read') throw error;
    throw new Error(t('Não deu pra ler esse PDF. Tente um print do comprovante ou lance pelos botões.'), { cause: error });
  }
}
