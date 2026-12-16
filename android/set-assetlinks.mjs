// Grava frontend/public/.well-known/assetlinks.json com as impressões
// digitais (SHA-256) das chaves do app. É esse arquivo que prova ao Android
// que o app e o site são do mesmo dono: sem ele, o app abre com a barra de
// endereço do Chrome no topo.
//
// Uso (na raiz do repositório):
//   node android/set-assetlinks.mjs <SHA-256 da chave de upload> [<SHA-256 da Play>]
//
// A impressão digital é PÚBLICA (não é a chave): pode ir para o repositório.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const twa = JSON.parse(fs.readFileSync(path.join(here, 'twa-manifest.json'), 'utf8'));
const target = path.join(here, '..', 'frontend', 'public', '.well-known', 'assetlinks.json');

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const fingerprints = process.argv.slice(2).map((value) => value.trim().toUpperCase());

if (fingerprints.length === 0) {
  console.error('Informe ao menos uma impressão digital SHA-256 (formato AA:BB:...:FF).');
  process.exit(1);
}
const invalid = fingerprints.filter((value) => !FINGERPRINT.test(value));
if (invalid.length > 0) {
  console.error(`Impressão digital inválida: ${invalid.join(', ')}`);
  console.error('Use a linha "SHA256:" do keytool ou a da tela "Integridade do app" do Play Console.');
  process.exit(1);
}

const statements = [
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: twa.packageId,
      sha256_cert_fingerprints: [...new Set(fingerprints)],
    },
  },
];

fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, `${JSON.stringify(statements, null, 2)}\n`);
console.log(`Gravado ${path.relative(process.cwd(), target)} para ${twa.packageId} com ${statements[0].target.sha256_cert_fingerprints.length} chave(s).`);
