// Copie le moteur ONNX (WebAssembly) de Whisper dans public/ort pour qu'il soit servi
// par l'application elle-même plutôt que par un CDN tiers.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules/onnxruntime-web/dist');
const dst = join(root, 'public/ort');
mkdirSync(dst, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.wasm']) {
  if (existsSync(join(src, f))) copyFileSync(join(src, f), join(dst, f));
  else console.warn(`[copy-ort] introuvable : ${f} (les sous-titres automatiques chargeront le moteur depuis le CDN)`);
}
