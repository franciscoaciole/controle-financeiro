// Foto do perfil reduzida no próprio aparelho antes de subir:
// recorte quadrado do centro, 256 px, WebP (ou JPEG no Safari antigo), até ~60 KB.
// Redesenhar no canvas também joga fora os metadados da foto (GPS, modelo do celular).
import { getErrorMessage } from './toast.js';
import { msg, t } from '../i18n/idioma.js';

export const AVATAR_SIZE = 256;

// Erro da própria foto (não do servidor): a mensagem já é a que a pessoa vê
export class AvatarError extends Error {}
export const PHOTO_FALLBACK = msg('Não deu para usar essa foto. Tente outra.');

// Só erro de rede/servidor fala de conexão. Foto que o aparelho não abre (arquivo
// quebrado, formato estranho) não pode virar "Sem conexão com o servidor".
export function avatarErrorMessage(error) {
  if (error instanceof AvatarError) return error.message;
  if (error?.isAxiosError) return getErrorMessage(error, t(PHOTO_FALLBACK));
  return t(PHOTO_FALLBACK);
}
export const AVATAR_MAX_BYTES = 60 * 1024;

// Quadrado do centro da foto (pura, testável)
export function centerSquare(width, height) {
  const side = Math.min(width, height);
  return { sx: Math.round((width - side) / 2), sy: Math.round((height - side) / 2), side };
}

const toBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob((b) => resolve(b), type, quality));

export async function compressAvatar(file) {
  if (!file || !/^image\//.test(file.type)) throw new AvatarError(t('Escolha uma foto.'));
  // imageOrientation: a foto deitada do celular sai em pé
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const { sx, sy, side } = centerSquare(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = AVATAR_SIZE;
  canvas.height = AVATAR_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
  bitmap.close?.();

  for (const quality of [0.82, 0.7, 0.55, 0.4]) {
    let blob = await toBlob(canvas, 'image/webp', quality);
    // Safari antigo devolve PNG quando não sabe WebP: aí vai JPEG
    if (!blob || blob.type !== 'image/webp') blob = await toBlob(canvas, 'image/jpeg', quality);
    if (blob && blob.size <= AVATAR_MAX_BYTES) return blob;
  }
  throw new AvatarError(t('Não deu para reduzir essa foto. Tente outra.'));
}
