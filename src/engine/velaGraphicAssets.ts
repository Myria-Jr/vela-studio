import { resolveApiBase } from '../services/cloudSyncService';
import type { AspectRatio, MediaAsset } from '../types/editor';

function measureLoadedImage(objectUrl: string, fallbackW: number, fallbackH: number): Promise<{ w: number; h: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth || fallbackW, h: img.naturalHeight || fallbackH });
    img.onerror = () => resolve({ w: fallbackW, h: fallbackH });
    img.src = objectUrl;
  });
}

async function canvasToPngAsset(
  canvas: HTMLCanvasElement,
  idPrefix: string,
  fileName: string
): Promise<MediaAsset> {
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG-Canvas konnte nicht erzeugt werden.'))), 'image/png')
  );
  const file = new File([blob], fileName, { type: 'image/png' });
  const objectUrl = URL.createObjectURL(file);
  return {
    id: `${idPrefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: fileName,
    kind: 'image',
    sourceType: 'uploaded',
    file,
    objectUrl,
    duration: 4,
    width: canvas.width,
    height: canvas.height,
    waveformPeaks: [],
    thumbnails: [objectUrl],
    dominantColors: ['#09090B', '#A1A1AA', '#FFFFFF'],
  };
}

/**
 * Generates a crisp transparent PNG pill badge (`2x >>`) composited cleanly in top-right
 * for SPEED_2X segments in both live preview and FFmpeg.wasm export.
 */
export async function createSpeed2xBadgeAsset(): Promise<MediaAsset> {
  const w = 300;
  const h = 104;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    // Sleek obsidian pill with crisp specular border
    const r = 44;
    const pad = 8;
    const bw = w - pad * 2;
    const bh = h - pad * 2;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, bw, bh, r);
    ctx.fillStyle = 'rgba(9, 9, 11, 0.88)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2x >>', w / 2, h / 2 + 2);
  }
  return canvasToPngAsset(canvas, 'badge-2x', 'vela-badge-2x.png');
}

/**
 * Generates a clean monochrome text banner PNG for OVERLAY segments.
 * Positioned in upper safe zone via `banner-top` so it never collides with bottom .ass subtitles.
 */
export async function createOverlayBannerAsset(
  rawText: string,
  aspectRatio: AspectRatio
): Promise<MediaAsset> {
  const portrait = aspectRatio === '9:16' || aspectRatio === '4:5';
  const w = portrait ? 920 : 1200;
  const h = portrait ? 190 : 176;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, w, h);

    const pad = 10;
    const bw = w - pad * 2;
    const bh = h - pad * 2;

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, bw, bh, 24);
    ctx.fillStyle = 'rgba(10, 10, 12, 0.88)';
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.stroke();
    ctx.restore();

    // Accent bar on left
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.roundRect(pad + 20, pad + 26, 6, bh - 52, 3);
    ctx.fill();

    const clean = (rawText || 'KEY POINT').trim();
    ctx.fillStyle = '#FAFAFA';
    ctx.font = portrait
      ? '700 40px Inter, system-ui, sans-serif'
      : '700 44px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    // Word-wrap up to 2 lines cleanly
    const words = clean.split(/\s+/);
    const maxW = bw - 82;
    const lines: string[] = [];
    let cur = '';
    for (const word of words) {
      const candidate = cur ? `${cur} ${word}` : word;
      if (ctx.measureText(candidate).width <= maxW) {
        cur = candidate;
      } else {
        if (cur) lines.push(cur);
        cur = word;
        if (lines.length === 1) break;
      }
    }
    if (cur && lines.length < 2) lines.push(cur);

    if (lines.length === 1) {
      ctx.fillText(lines[0], pad + 44, h / 2 + 2);
    } else {
      ctx.fillText(lines[0], pad + 44, h / 2 - 24);
      ctx.fillText(lines[1], pad + 44, h / 2 + 28);
    }
  }
  return canvasToPngAsset(canvas, 'overlay-banner', 'vela-overlay-banner.png');
}

/**
 * Fetches a real B-Roll image from `/api/broll` (HF Flux-Schnell primary, Wikimedia Commons real photo fallback).
 * Throws transparently if no image could be obtained — never returns fake placeholders.
 */
export async function fetchBrollImageAsset(
  prompt: string,
  segmentText: string,
  aspectRatio: AspectRatio,
  hfToken?: string
): Promise<{
  asset: MediaAsset;
  source: 'flux-schnell' | 'wikimedia-stock';
  notice?: string;
}> {
  const aspect: '16:9' | '9:16' | '1:1' =
    aspectRatio === '9:16' || aspectRatio === '4:5'
      ? '9:16'
      : aspectRatio === '1:1'
      ? '1:1'
      : '16:9';

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (hfToken?.trim()) {
    headers['x-hf-token'] = hfToken.trim();
  }

  const resp = await fetch(`${resolveApiBase()}/api/broll`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ prompt, segmentText, aspect }),
  });

  const payload = (await resp.json().catch(() => ({}))) as {
    ok?: boolean;
    source?: 'flux-schnell' | 'wikimedia-stock';
    mimeType?: string;
    dataUrl?: string;
    notice?: string;
    message?: string;
  };

  if (!resp.ok || !payload.dataUrl) {
    throw new Error(payload.message || `/api/broll Fehler (HTTP ${resp.status}).`);
  }

  const parts = payload.dataUrl.split(',', 2);
  if (parts.length !== 2) {
    throw new Error('Ungültige Bild-Daten von /api/broll erhalten.');
  }
  const mime = payload.mimeType || 'image/jpeg';
  const ext = mime.includes('png') ? 'png' : 'jpg';
  const bin = atob(parts[1]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  const file = new File([bytes], `broll-${Date.now()}.${ext}`, { type: mime });
  const objectUrl = URL.createObjectURL(file);
  const fallbackW = aspect === '9:16' ? 576 : aspect === '1:1' ? 768 : 1024;
  const fallbackH = aspect === '9:16' ? 1024 : aspect === '1:1' ? 768 : 576;
  const dims = await measureLoadedImage(objectUrl, fallbackW, fallbackH);

  const asset: MediaAsset = {
    id: `broll-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `B-Roll (${payload.source === 'flux-schnell' ? 'Flux' : 'Stock'})`,
    kind: 'image',
    sourceType: 'uploaded',
    file,
    objectUrl,
    duration: 4,
    width: dims.w,
    height: dims.h,
    waveformPeaks: [],
    thumbnails: [objectUrl],
    dominantColors: ['#09090B', '#52525B', '#FFFFFF'],
  };

  return {
    asset,
    source: payload.source || 'wikimedia-stock',
    notice: payload.notice,
  };
}
