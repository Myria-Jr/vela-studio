import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const outDir = path.resolve(process.cwd(), 'build');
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

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function roundedRectSdf(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function renderVelaIconRgba(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const s = size / 64;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / s;
      const py = (y + 0.5) / s;

      const bgDist = roundedRectSdf(px, py, 32, 32, 31, 31, 15);
      const bgAlpha = Math.max(0, Math.min(1, 0.8 - bgDist));

      let r = 9;
      let g = 9;
      let b = 11;

      const frameDist = Math.abs(roundedRectSdf(px, py, 32, 32, 23.5, 23.5, 13.5));
      if (frameDist < 1.35) {
        const k = Math.max(0, Math.min(1, 1.35 - frameDist)) * 0.34;
        r = Math.round(r * (1 - k) + 245 * k);
        g = Math.round(g * (1 - k) + 245 * k);
        b = Math.round(b * (1 - k) + 247 * k);
      }

      const dLeft = distToSegment(px, py, 19, 18, 32, 47);
      const dRight = distToSegment(px, py, 45, 18, 32, 47);
      const dV = Math.min(dLeft, dRight);
      if (dV < 2.8) {
        const k = Math.max(0, Math.min(1, (2.8 - dV) * 1.1));
        r = Math.round(r * (1 - k) + 245 * k);
        g = Math.round(g * (1 - k) + 245 * k);
        b = Math.round(b * (1 - k) + 247 * k);
      }

      const dDot = Math.hypot(px - 32, py - 29.5);
      if (dDot < 3.7) {
        const k = Math.max(0, Math.min(1, 3.7 - dDot));
        r = Math.round(r * (1 - k) + 214 * k);
        g = Math.round(g * (1 - k) + 211 * k);
        b = Math.round(b * (1 - k) + 205 * k);
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = r;
      rgba[idx + 1] = g;
      rgba[idx + 2] = b;
      rgba[idx + 3] = Math.round(bgAlpha * 255);
    }
  }
  return rgba;
}

function encodePng(size, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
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

const icon256 = encodePng(256, renderVelaIconRgba(256));
const icon48 = encodePng(48, renderVelaIconRgba(48));
const icon32 = encodePng(32, renderVelaIconRgba(32));
const icon16 = encodePng(16, renderVelaIconRgba(16));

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
console.log('Generated build/icon.png and build/icon.ico successfully.');
