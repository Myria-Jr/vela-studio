import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const tscBin = path.resolve(process.cwd(), 'node_modules/typescript/bin/tsc');
const res = spawnSync(process.execPath, [tscBin, '-p', 'tsconfig.electron.json'], {
  stdio: 'inherit',
});
if (res.status !== 0) {
  process.exit(res.status ?? 1);
}

const outDir = path.resolve(process.cwd(), 'dist-electron');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'package.json'),
  JSON.stringify({ type: 'commonjs' }, null, 2)
);
console.log('Compiled Electron main and preload to dist-electron/.');
