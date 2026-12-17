// Copia os arquivos do leitor de print (Tesseract) para public/ocr/,
// assim o site serve tudo de si mesmo: sem CDN e sem liberar scripts de fora.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = dirname(fileURLToPath(import.meta.url));

export function ocrAssets() {
  return {
    name: 'finan-ocr-assets',
    buildStart() {
      const out = join(here, 'public', 'ocr');
      mkdirSync(out, { recursive: true });
      const tesseract = dirname(require.resolve('tesseract.js/package.json'));
      const core = dirname(require.resolve('tesseract.js-core/package.json'));
      const por = dirname(require.resolve('@tesseract.js-data/por/package.json'));
      const files = [
        [join(tesseract, 'dist', 'worker.min.js'), 'worker.min.js'],
        // só as versões LSTM: o worker escolhe a que o aparelho suporta
        [join(core, 'tesseract-core-lstm.wasm.js'), 'tesseract-core-lstm.wasm.js'],
        [join(core, 'tesseract-core-simd-lstm.wasm.js'), 'tesseract-core-simd-lstm.wasm.js'],
        [join(core, 'tesseract-core-relaxedsimd-lstm.wasm.js'), 'tesseract-core-relaxedsimd-lstm.wasm.js'],
        [join(por, '4.0.0_best_int', 'por.traineddata.gz'), 'por.traineddata.gz'],
      ];
      for (const [from, name] of files) {
        if (!existsSync(from)) throw new Error(`Arquivo do leitor de print não encontrado: ${from}`);
        copyFileSync(from, join(out, name));
      }
    },
  };
}
