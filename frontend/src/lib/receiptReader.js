// Lê o texto de um print de comprovante no próprio aparelho (Tesseract, em WebAssembly).
// A imagem não sai do navegador: nada é enviado a servidor nem a IA.
// Os arquivos do leitor (motor + português) ficam no próprio site, em /ocr/,
// e só são baixados na primeira leitura; depois ficam guardados no aparelho.
import { toISODate } from './dates.js';
import { t, getLang } from '../i18n/idioma.js';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB
const READ_TIMEOUT_MS = 60_000;
const OCR_BASE = '/ocr';

// Comprovante de exemplo no idioma do app (o leitor entende os três)
export function sampleReceiptText(now = new Date(), lang = getLang()) {
  const [y, m, d] = toISODate(now).split('-');
  if (lang === 'en') {
    return `Pix receipt
Transfer sent
Amount
R$ 38.50
Date
${m}/${d}/${y}
To
Sunrise Bakery`;
  }
  if (lang === 'es') {
    return `Comprobante de Pix
Transferencia enviada
Monto
R$ 38,50
Fecha
${d}/${m}/${y}
Para
Panadería El Sol`;
  }
  return `Comprovante de Pix
Pix enviado
Valor
R$ 38,50
Data
${d}/${m}/${y}
Para
Padaria Pão Quente
CNPJ 12.345.678/0001-90`;
}

export function checkReceiptImage(file) {
  if (!file || !/^image\//.test(file.type)) {
    throw new Error(t('Escolha uma imagem (print ou foto do comprovante).'));
  }
  if (file.size > MAX_IMAGE_BYTES) throw new Error(t('Imagem grande demais (máximo de 8 MB).'));
}

function withTimeout(promise, ms, onTimeout) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      onTimeout?.();
      // code: quem chama reconhece o erro sem depender do texto (que muda com o idioma)
      reject(Object.assign(new Error(t('A leitura demorou demais. Tente um print mais nítido ou lance pelos botões.')), { code: 'receipt-timeout' }));
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// onProgress(etapa): 'baixando' na primeira vez (arquivos do leitor), 'lendo' depois.
export async function readReceiptImage(file, { onProgress } = {}) {
  checkReceiptImage(file);

  let worker;
  let cancelled = false;
  const run = async () => {
    const { default: Tesseract } = await import('tesseract.js/dist/tesseract.esm.min.js');
    const created = await Tesseract.createWorker('por', Tesseract.OEM.LSTM_ONLY, {
      workerPath: `${OCR_BASE}/worker.min.js`,
      corePath: `${OCR_BASE}/`,
      langPath: OCR_BASE,
      workerBlobURL: false, // o site não libera blob: para scripts
      logger: ({ status }) => {
        if (/loading/.test(status)) onProgress?.('baixando');
        else if (/recognizing/.test(status)) onProgress?.('lendo');
      },
    });
    // Se o tempo esgotou enquanto o leitor carregava, não deixa ele rodando à toa
    if (cancelled) {
      created.terminate();
      return '';
    }
    worker = created;
    const { data } = await worker.recognize(file);
    return data?.text || '';
  };

  try {
    return await withTimeout(run(), READ_TIMEOUT_MS, () => {
      cancelled = true;
      worker?.terminate();
    });
  } catch (error) {
    if (error?.code === 'receipt-timeout') throw error;
    throw Object.assign(new Error(t('Não deu pra ler esse print. Tente de novo ou lance pelos botões.'), { cause: error }), {
      code: 'receipt-read',
    });
  } finally {
    worker?.terminate();
  }
}
