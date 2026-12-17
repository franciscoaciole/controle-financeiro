// Lê o texto de um print de comprovante.
// Na demonstração a leitura é simulada: nenhuma imagem sai do navegador.
import { isDemo } from './demo/session.js';
import { toISODate } from './dates.js';

export const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

function demoText(now = new Date()) {
  const [y, m, d] = toISODate(now).split('-');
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

export async function readReceiptImage(file) {
  if (!file || !/^image\//.test(file.type)) {
    throw new Error('Escolha uma imagem (print ou foto do comprovante).');
  }
  if (file.size > MAX_IMAGE_BYTES) throw new Error('Imagem grande demais (máximo de 8 MB).');

  if (isDemo()) {
    await new Promise((r) => setTimeout(r, 900)); // simula o tempo de leitura
    return demoText();
  }
  throw new Error('A leitura de print ainda não está ligada nesta versão. Lance pelos botões ou pela voz.');
}
