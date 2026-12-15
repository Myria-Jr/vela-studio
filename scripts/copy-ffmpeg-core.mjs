import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const srcDir = path.join(rootDir, 'node_modules', '@ffmpeg', 'core', 'dist', 'esm');
const outDir = path.join(rootDir, 'public', 'ffmpeg');

fs.mkdirSync(outDir, { recursive: true });

for (const file of ['ffmpeg-core.js', 'ffmpeg-core.wasm']) {
  const from = path.join(srcDir, file);
  const to = path.join(outDir, file);
  if (!fs.existsSync(from)) {
    throw new Error(`Missing @ffmpeg/core asset: ${from}`);
  }
  fs.copyFileSync(from, to);
}

console.log('[copy-ffmpeg-core] Synced ffmpeg-core.js + ffmpeg-core.wasm -> public/ffmpeg/');

const tfSrcDir = path.join(rootDir, 'node_modules', '@huggingface', 'transformers', 'dist');
const tfOutDir = path.join(rootDir, 'public', 'transformers');
if (fs.existsSync(tfSrcDir)) {
  fs.mkdirSync(tfOutDir, { recursive: true });
  for (const file of ['transformers.web.min.js', 'ort-wasm-simd-threaded.jsep.mjs']) {
    const from = path.join(tfSrcDir, file);
    const to = path.join(tfOutDir, file);
    if (fs.existsSync(from)) {
      fs.copyFileSync(from, to);
    }
  }
  console.log('[copy-ffmpeg-core] Synced transformers.web.min.js -> public/transformers/');
}
