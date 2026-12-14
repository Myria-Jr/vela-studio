import type { MediaAsset } from '../types/editor.ts';

export interface VisionAnalysisResult {
  usableStart: number;
  usableEnd: number;
  sceneCuts: number[];
  subjectFocus: { x: number; y: number };
  meanLuma: number;
  suggestedGrade: {
    exposure: number;
    contrast: number;
    shadows: number;
    saturation: number;
  };
}

function defaultVisionResult(duration: number): VisionAnalysisResult {
  return {
    usableStart: 0,
    usableEnd: Number(Math.max(0.5, duration).toFixed(2)),
    sceneCuts: [],
    subjectFocus: { x: 0, y: -0.06 },
    meanLuma: 120,
    suggestedGrade: { exposure: 4, contrast: 10, shadows: 6, saturation: 6 },
  };
}

function lumaHistogram(px: Uint8ClampedArray): Float32Array {
  const bins = new Float32Array(16);
  const total = px.length / 4;
  for (let i = 0; i < px.length; i += 4) {
    const luma = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
    const bin = Math.min(15, Math.max(0, Math.floor((luma / 256) * 16)));
    bins[bin] += 1 / Math.max(1, total);
  }
  return bins;
}

function histogramDistance(a: Float32Array, b: Float32Array): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    d += Math.abs(a[i] - b[i]);
  }
  return d * 0.5; // 0..1
}

/**
 * Vela Cut Engine v2 Computer Vision Frame Analyzer:
 * - Samples frames across the raw video onto a compact 160x90 canvas
 * - Detects true visual scene cuts via 16-bin luma histogram jumps
 * - Detects black / static fumble frames at clip start & end
 * - Estimates main subject centroid (edge + warm skin-tone energy) for smart 9:16 reframing
 * - Computes auto-exposure & contrast lift for flat/dark source footage
 */
export async function analyzeVideoVision(asset: MediaAsset): Promise<VisionAnalysisResult> {
  const duration = Math.max(0.5, asset.duration);
  if (
    typeof document === 'undefined' ||
    asset.kind !== 'video' ||
    !asset.objectUrl ||
    asset.sourceType === 'procedural-demo'
  ) {
    return defaultVisionResult(duration);
  }

  return new Promise<VisionAnalysisResult>((resolve) => {
    const video = document.createElement('video');
    video.src = asset.objectUrl!;
    video.muted = true;
    video.playsInline = true;
    video.preload = 'metadata';

    const timeoutGuard = setTimeout(() => resolve(defaultVisionResult(duration)), 4500);
    const cleanup = () => {
      clearTimeout(timeoutGuard);
      video.removeAttribute('src');
      video.load();
    };

    video.onerror = () => {
      cleanup();
      resolve(defaultVisionResult(duration));
    };

    video.onloadedmetadata = async () => {
      const realDur = Number.isFinite(video.duration) && video.duration > 0.3 ? video.duration : duration;
      const W = 160;
      const H = 90;
      const canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        cleanup();
        resolve(defaultVisionResult(realDur));
        return;
      }

      const samples = Math.min(14, Math.max(6, Math.round(realDur * 0.8)));
      const times: number[] = [];
      for (let i = 0; i < samples; i++) {
        times.push(Math.min(realDur - 0.05, Math.max(0.02, (i / samples) * realDur)));
      }

      const frameStats: Array<{
        t: number;
        hist: Float32Array;
        meanLuma: number;
        focusX: number;
        focusY: number;
      }> = [];

      for (const t of times) {
        await new Promise<void>((resSeek) => {
          const done = () => {
            video.removeEventListener('seeked', done);
            resSeek();
          };
          video.addEventListener('seeked', done);
          video.currentTime = t;
          setTimeout(done, 240);
        });

        try {
          ctx.drawImage(video, 0, 0, W, H);
          const px = ctx.getImageData(0, 0, W, H).data;
          const hist = lumaHistogram(px);

          let lumaSum = 0;
          let weightSum = 0;
          let xWeighted = 0;
          let yWeighted = 0;

          for (let y = 1; y < H - 1; y += 2) {
            for (let x = 1; x < W - 1; x += 2) {
              const idx = (y * W + x) * 4;
              const r = px[idx];
              const g = px[idx + 1];
              const b = px[idx + 2];
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              lumaSum += luma;

              const rightIdx = (y * W + x + 1) * 4;
              const grad =
                Math.abs(r - px[rightIdx]) +
                Math.abs(g - px[rightIdx + 1]) +
                Math.abs(b - px[rightIdx + 2]);

              // Combine local edge contrast + warm human midtones
              const warmBias = r > g && g > b && luma > 45 && luma < 225 ? 18 : 0;
              const weight = grad * 0.35 + warmBias;
              if (weight > 4) {
                weightSum += weight;
                xWeighted += ((x / W) * 2 - 1) * weight;
                yWeighted += ((y / H) * 2 - 1) * weight;
              }
            }
          }

          const countPx = Math.ceil((H - 2) / 2) * Math.ceil((W - 2) / 2);
          frameStats.push({
            t,
            hist,
            meanLuma: lumaSum / Math.max(1, countPx),
            focusX: weightSum > 0 ? xWeighted / weightSum : 0,
            focusY: weightSum > 0 ? yWeighted / weightSum : -0.05,
          });
        } catch {
          // Skip unreadable frame
        }
      }

      cleanup();
      if (frameStats.length === 0) {
        resolve(defaultVisionResult(realDur));
        return;
      }

      // Scene cut detection + black/fumble edge trimming
      const sceneCuts: number[] = [];
      for (let i = 1; i < frameStats.length; i++) {
        const dist = histogramDistance(frameStats[i - 1].hist, frameStats[i].hist);
        if (dist > 0.32) {
          sceneCuts.push(Number(frameStats[i].t.toFixed(2)));
        }
      }

      let usableStart = 0;
      if (frameStats[0].meanLuma < 14 && frameStats.length > 2 && frameStats[1].meanLuma > 25) {
        usableStart = Number(frameStats[1].t.toFixed(2));
      }
      let usableEnd = Number(realDur.toFixed(2));
      const last = frameStats[frameStats.length - 1];
      const prev = frameStats[frameStats.length - 2];
      if (last.meanLuma < 14 && prev && prev.meanLuma > 25) {
        usableEnd = Number(last.t.toFixed(2));
      }

      const avgLuma =
        frameStats.reduce((acc, s) => acc + s.meanLuma, 0) / frameStats.length;
      const avgFocusX =
        frameStats.reduce((acc, s) => acc + s.focusX, 0) / frameStats.length;
      const avgFocusY =
        frameStats.reduce((acc, s) => acc + s.focusY, 0) / frameStats.length;

      // Balanced auto-grade adjustment from luminance target (~124)
      const exposureLift = Math.max(-18, Math.min(24, Math.round((122 - avgLuma) * 0.35)));
      const shadowsLift = avgLuma < 105 ? 14 : 6;

      resolve({
        usableStart,
        usableEnd: Math.max(usableStart + 0.5, usableEnd),
        sceneCuts,
        subjectFocus: {
          x: Number(Math.max(-0.55, Math.min(0.55, avgFocusX)).toFixed(2)),
          y: Number(Math.max(-0.45, Math.min(0.45, avgFocusY)).toFixed(2)),
        },
        meanLuma: Math.round(avgLuma),
        suggestedGrade: {
          exposure: exposureLift,
          contrast: 12,
          shadows: shadowsLift,
          saturation: 8,
        },
      });
    };
  });
}
