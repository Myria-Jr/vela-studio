import { MediaAsset } from '../types/editor';
import { extractWaveformPeaks, getAudioContext } from './audioSynth';

export function revokeMediaAssetResources(asset: Pick<MediaAsset, 'objectUrl'>): void {
  if (asset.objectUrl && asset.objectUrl.startsWith('blob:')) {
    try {
      URL.revokeObjectURL(asset.objectUrl);
    } catch {
      // Ignore already-revoked URLs
    }
  }
}

function sampleDominantHexColors(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number
): [string, string, string] {
  try {
    const px = ctx.getImageData(0, 0, w, h).data;
    const rgbHex = (x: number, y: number) => {
      const idx = (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))) * 4;
      return (
        '#' +
        [px[idx], px[idx + 1], px[idx + 2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
      );
    };
    return [
      rgbHex(Math.floor(w * 0.2), Math.floor(h * 0.25)),
      rgbHex(Math.floor(w * 0.5), Math.floor(h * 0.5)),
      rgbHex(Math.floor(w * 0.8), Math.floor(h * 0.75)),
    ];
  } catch {
    return ['#161618', '#A1A1AA', '#EDEDED'];
  }
}

async function importImageFile(file: File, objectUrl: string): Promise<MediaAsset> {
  return new Promise<MediaAsset>((resolve) => {
    const img = new Image();
    img.decoding = 'async';

    const finish = (loaded: boolean) => {
      const natW = loaded && img.naturalWidth > 0 ? img.naturalWidth : 1080;
      const natH = loaded && img.naturalHeight > 0 ? img.naturalHeight : 1080;

      const thumbCanvas = document.createElement('canvas');
      const maxThumb = 240;
      const scale = Math.min(1, maxThumb / Math.max(natW, natH));
      thumbCanvas.width = Math.max(16, Math.round(natW * scale));
      thumbCanvas.height = Math.max(16, Math.round(natH * scale));
      const tCtx = thumbCanvas.getContext('2d', { willReadFrequently: true });

      let thumbDataUrl = objectUrl;
      let dominantColors: [string, string, string] = ['#161618', '#A1A1AA', '#EDEDED'];

      if (loaded && tCtx) {
        try {
          tCtx.drawImage(img, 0, 0, thumbCanvas.width, thumbCanvas.height);
          thumbDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.82);
          dominantColors = sampleDominantHexColors(tCtx, thumbCanvas.width, thumbCanvas.height);
        } catch {
          // Keep objectUrl fallback
        }
      }

      resolve({
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        kind: 'image',
        sourceType: 'uploaded',
        file,
        objectUrl,
        duration: 3.0,
        width: natW,
        height: natH,
        waveformPeaks: [],
        thumbnails: [thumbDataUrl],
        dominantColors,
      });
    };

    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = objectUrl;
  });
}

const MAX_BROWSER_FILE_BYTES = 500 * 1024 * 1024; // 500 MB safety cap for browser WASM memory
const VALID_MEDIA_EXT_RX = /\.(mp4|webm|mov|m4v|mkv|avi|png|jpe?g|webp|gif|svg|bmp|avif|mp3|wav|m4a|ogg|aac|flac)$/i;

export async function importLocalMediaFile(file: File): Promise<MediaAsset> {
  if (!file || file.size === 0) {
    throw new Error(`Die Datei "${file?.name || 'Unbekannt'}" ist leer (0 Bytes).`);
  }
  if (file.size > MAX_BROWSER_FILE_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(0);
    throw new Error(
      `"${file.name}" ist ${mb} MB groß. Im Browser-FFmpeg.wasm-Modus werden Dateien bis maximal 500 MB unterstützt (ideal bis ca. 150 MB / 5 Min.).`
    );
  }
  const hasMediaMime =
    file.type.startsWith('video/') ||
    file.type.startsWith('image/') ||
    file.type.startsWith('audio/');
  if (!hasMediaMime && !VALID_MEDIA_EXT_RX.test(file.name)) {
    throw new Error(
      `Nicht unterstütztes Dateiformat: "${file.name}". Erlaubt sind Videos (MP4, WebM, MOV), Bilder (PNG, JPG, WebP) und Audio (MP3, WAV, M4A).`
    );
  }

  const objectUrl = URL.createObjectURL(file);
  const isImage =
    file.type.startsWith('image/') ||
    /\.(png|jpe?g|webp|gif|svg|bmp|avif)$/i.test(file.name);

  if (isImage) {
    return importImageFile(file, objectUrl);
  }

  const isAudio =
    file.type.startsWith('audio/') || /\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(file.name);

  let audioBuffer: AudioBuffer | undefined;
  let waveformPeaks: number[] = [];
  try {
    const arr = await file.arrayBuffer();
    const ctx = getAudioContext();
    audioBuffer = await ctx.decodeAudioData(arr.slice(0));
    waveformPeaks = extractWaveformPeaks(audioBuffer, 120);
  } catch {
    // Fallback below will derive visual motion/energy peaks for videos without browser-decodable audio
  }

  if (isAudio) {
    const duration = audioBuffer?.duration || 10;
    return {
      id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: file.name,
      kind: 'audio',
      sourceType: 'uploaded',
      file,
      objectUrl,
      duration,
      width: 0,
      height: 0,
      audioBuffer,
      waveformPeaks: waveformPeaks.length ? waveformPeaks : new Array(100).fill(0.28),
      thumbnails: [],
      dominantColors: ['#161618', '#A1A1AA', '#EDEDED'],
    };
  }

  return new Promise<MediaAsset>((resolve) => {
    const video = document.createElement('video');
    video.src = objectUrl;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const fallbackResolve = () => {
      resolve({
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        kind: 'video',
        sourceType: 'uploaded',
        file,
        objectUrl,
        duration: audioBuffer?.duration || 12,
        width: 1920,
        height: 1080,
        audioBuffer,
        waveformPeaks: waveformPeaks.length ? waveformPeaks : new Array(100).fill(0.24),
        thumbnails: [],
        dominantColors: ['#161618', '#A1A1AA', '#EDEDED'],
      });
    };

    video.onerror = fallbackResolve;
    video.onloadedmetadata = async () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 12;
      const width = video.videoWidth || 1920;
      const height = video.videoHeight || 1080;

      const thumbs: string[] = [];
      let dominantColors: [string, string, string] = ['#161618', '#A1A1AA', '#EDEDED'];
      const thumbCanvas = document.createElement('canvas');
      thumbCanvas.width = 160;
      thumbCanvas.height = 90;
      const tCtx = thumbCanvas.getContext('2d', { willReadFrequently: true });

      const sampleCount = 8;
      const visualEnergyPeaks: number[] = [];
      let prevPx: Uint8ClampedArray | null = null;

      for (let i = 0; i < sampleCount; i++) {
        const sampleTime = Math.min(duration - 0.05, Math.max(0, (i / sampleCount) * duration));
        try {
          await new Promise<void>((resSeek) => {
            const onSeeked = () => {
              video.removeEventListener('seeked', onSeeked);
              resSeek();
            };
            video.addEventListener('seeked', onSeeked);
            video.currentTime = sampleTime;
            setTimeout(onSeeked, 350);
          });
          if (tCtx) {
            tCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
            thumbs.push(thumbCanvas.toDataURL('image/jpeg', 0.72));
            const px = tCtx.getImageData(0, 0, thumbCanvas.width, thumbCanvas.height).data;

            if (i === 1) {
              dominantColors = sampleDominantHexColors(tCtx, thumbCanvas.width, thumbCanvas.height);
            }

            if (prevPx) {
              let diff = 0;
              for (let p = 0; p < px.length; p += 32) {
                diff += Math.abs(px[p] - prevPx[p]) + Math.abs(px[p + 1] - prevPx[p + 1]);
              }
              visualEnergyPeaks.push(Math.min(1, Math.max(0.15, diff / ((px.length / 32) * 80))));
            } else {
              visualEnergyPeaks.push(0.45);
            }
            prevPx = new Uint8ClampedArray(px);
          }
        } catch {
          visualEnergyPeaks.push(0.25);
        }
      }

      const finalPeaks =
        waveformPeaks.length > 0
          ? waveformPeaks
          : Array.from({ length: 100 }, (_, idx) => {
              const mapped = visualEnergyPeaks[Math.floor((idx / 100) * visualEnergyPeaks.length)] ?? 0.25;
              return Number((mapped * (0.7 + 0.3 * Math.sin(idx * 0.6))).toFixed(2));
            });

      resolve({
        id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        kind: 'video',
        sourceType: 'uploaded',
        file,
        objectUrl,
        duration,
        width,
        height,
        audioBuffer,
        waveformPeaks: finalPeaks,
        thumbnails: thumbs,
        dominantColors,
      });
    };
  });
}
