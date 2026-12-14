import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import zlib from 'node:zlib';

const rootDir = process.cwd();
const outDir = path.resolve(rootDir, 'build');
fs.mkdirSync(outDir, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(size, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const rawRows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    rawRows[rowStart] = 0;
    rgba.copy(rawRows, rowStart + 1, y * size * 4, (y + 1) * size * 4);
  }
  const idat = zlib.deflateSync(rawRows, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderFallbackSplitTriangleRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size / 100;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / s;
      const py = (y + 0.5) / s;
      let r = 8;
      let g = 8;
      let b = 8;
      // Inverted split triangle approximation (apex at 50,82)
      const inBounds = py >= 22 && py <= 82;
      if (inBounds) {
        const halfSpan = ((82 - py) / 60) * 35;
        const leftX = 50 - halfSpan;
        const rightX = 50 + halfSpan;
        if (px >= leftX && px <= rightX) {
          const curveX = 43.5 + Math.pow((py - 22) / 60, 0.72) * 24;
          if (px > curveX + 2.6) {
            r = 245;
            g = 245;
            b = 245;
          } else if (px < curveX - 1.2) {
            const onEdge =
              Math.abs(px - leftX) < 2.2 || Math.abs(py - 22) < 2.2 || Math.abs(px - (curveX - 1.2)) < 2.2;
            r = onEdge ? 176 : 24;
            g = onEdge ? 176 : 24;
            b = onEdge ? 176 : 24;
          }
        }
      }
      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = 255;
    }
  }
  return rgba;
}

function encodeIco(pngBuffersWithSizes) {
  const count = pngBuffersWithSizes.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const entries = [];
  let offset = 6 + count * 16;
  for (const { size, buf } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0;
    entry[3] = 0;
    entry.writeUInt16LE(1, 4);
    entry.writeUInt16LE(32, 6);
    entry.writeUInt32LE(buf.length, 8);
    entry.writeUInt32LE(offset, 12);
    entries.push(entry);
    offset += buf.length;
  }

  return Buffer.concat([header, ...entries, ...pngBuffersWithSizes.map((p) => p.buf)]);
}

function renderPngFromLogoWebp(size) {
  const logoPath = path.join(rootDir, 'public', 'vela-logo.webp');
  const ffmpegBin = path.join(
    rootDir,
    'node_modules',
    'ffmpeg-static',
    process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  );
  if (fs.existsSync(logoPath) && fs.existsSync(ffmpegBin)) {
    try {
      const outPng = path.join(outDir, `tmp-icon-${size}.png`);
      execFileSync(
        ffmpegBin,
        ['-y', '-i', logoPath, '-vf', `scale=${size}:${size}:flags=lanczos`, outPng],
        { stdio: 'pipe' }
      );
      const buf = fs.readFileSync(outPng);
      fs.unlinkSync(outPng);
      if (buf.length > 0) return buf;
    } catch {
      // Fall back to procedural rasterizer below
    }
  }
  return encodePng(size, renderFallbackSplitTriangleRgba(size));
}

const icon256 = renderPngFromLogoWebp(256);
const icon48 = renderPngFromLogoWebp(48);
const icon32 = renderPngFromLogoWebp(32);
const icon16 = renderPngFromLogoWebp(16);

fs.writeFileSync(path.join(outDir, 'icon.png'), icon256);
fs.writeFileSync(
  path.join(outDir, 'icon.ico'),
  encodeIco([
    { size: 256, buf: icon256 },
    { size: 48, buf: icon48 },
    { size: 32, buf: icon32 },
    { size: 16, buf: icon16 },
  ])
);
console.log('Generated build/icon.png and build/icon.ico from Vela split-triangle logo.');
