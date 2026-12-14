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
