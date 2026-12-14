import { GoogleGenAI } from '@google/genai';
import type { CutPlanGeneratedImage, CutPlanIntro } from '../bridge/cutPlan.types.ts';
import type { MediaAsset } from '../types/editor.ts';
import type { GeminiConfig } from '../types/edl.ts';

function dataUrlToBlob(b64: string, mimeType: string): Blob {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mimeType });
}

function extractImageFromInteraction(
  interaction: unknown
): { data: string; mimeType: string } | null {
  const obj = interaction as {
    output_image?: { data?: string; mime_type?: string } | null;
    steps?: Array<{
      type?: string;
      content?: Array<{ type?: string; data?: string; mime_type?: string }>;
    }>;
  };
  if (obj?.output_image?.data) {
    return {
      data: obj.output_image.data,
      mimeType: obj.output_image.mime_type || 'image/png',
    };
  }
  const steps = obj?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      const imgBlock = step.content.find((c) => c.type === 'image' && c.data);
      if (imgBlock?.data) {
        return {
          data: imgBlock.data,
          mimeType: imgBlock.mime_type || 'image/png',
        };
      }
    }
  }
  return null;
}

function dimensionsForAspect(aspect: CutPlanGeneratedImage['aspect']): { w: number; h: number } {
  if (aspect === '9:16') return { w: 720, h: 1280 };
  if (aspect === '1:1') return { w: 960, h: 960 };
  return { w: 1280, h: 720 };
}

function drawProceduralEditorialCanvas(
  w: number,
  h: number,
  heading: string,
  subline: string,
  badge: string,
  accentSeed: number
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const palettes = [
    ['#0070F3', '#00DFD8'],
    ['#7928CA', '#FF0080'],
    ['#00DFD8', '#F5A623'],
    ['#F5A623', '#FF4D4D'],
  ];
  const [c1, c2] = palettes[Math.abs(accentSeed) % palettes.length];

  // Deep obsidian background
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, w, h);

  // Subtle architectural grid
  ctx.strokeStyle = 'rgba(255,255,255,0.05)';
  ctx.lineWidth = 1;
  const step = Math.round(w / 14);
  for (let x = step; x < w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = step; y < h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Soft liquid ambient spotlight
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 10, w * 0.5, h * 0.48, w * 0.62);
  grad.addColorStop(0, `${c1}44`);
  grad.addColorStop(0.5, `${c2}22`);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Glass card panel
  const padX = Math.round(w * 0.08);
  const padY = Math.round(h * 0.14);
  const cardW = w - padX * 2;
  const cardH = h - padY * 2;

  ctx.save();
  ctx.fillStyle = 'rgba(12, 12, 16, 0.84)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(padX, padY, cardW, cardH, 24);
  ctx.fill();
  ctx.stroke();

  // Top spectrum hairline
  const lineGrad = ctx.createLinearGradient(padX, padY, padX + cardW, padY);
  lineGrad.addColorStop(0, c1);
  lineGrad.addColorStop(1, c2);
  ctx.strokeStyle = lineGrad;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(padX + 24, padY + 1);
  ctx.lineTo(padX + cardW - 24, padY + 1);
  ctx.stroke();

  // Badge pill
  ctx.font = '600 18px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.fillStyle = c2;
  ctx.fillText(badge.toUpperCase(), padX + 44, padY + 58);

  // Split triangle watermark on top right
  ctx.save();
  ctx.translate(padX + cardW - 96, padY + 34);
  ctx.scale(0.52, 0.52);
  ctx.beginPath();
  ctx.moveTo(15, 22);
  ctx.lineTo(38.5, 22);
  ctx.quadraticCurveTo(45.5, 44, 62.2, 61.5);
  ctx.lineTo(50, 82.5);
  ctx.closePath();
  ctx.fillStyle = '#18181B';
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2.5;
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(43.5, 22);
  ctx.lineTo(85, 22);
  ctx.lineTo(64.8, 57);
  ctx.quadraticCurveTo(49.5, 41, 43.5, 22);
  ctx.closePath();
  ctx.fillStyle = '#F5F5F7';
  ctx.fill();
  ctx.restore();

  // Word-wrapped main headline
  const fontSize = Math.round(Math.min(54, Math.max(30, w / 22)));
  ctx.font = `700 ${fontSize}px Inter, -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = '#FFFFFF';
  const words = heading.split(/\s+/).filter(Boolean);
  const maxTextW = cardW - 88;
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const cand = current ? `${current} ${word}` : word;
    if (ctx.measureText(cand).width > maxTextW && current) {
      lines.push(current);
      current = word;
    } else {
      current = cand;
    }
  }
  if (current) lines.push(current);

  const visibleLines = lines.slice(0, 4);
  const lineH = fontSize * 1.24;
  const startY = padY + cardH * 0.44 - ((visibleLines.length - 1) * lineH) / 2;
  visibleLines.forEach((ln, idx) => {
    ctx.fillText(ln, padX + 44, startY + idx * lineH);
  });

  // Subline
  if (subline) {
    ctx.font = '500 21px Inter, -apple-system, BlinkMacSystemFont, sans-serif';
    ctx.fillStyle = '#A1A1AA';
    ctx.fillText(subline.slice(0, 72), padX + 44, padY + cardH - 46);
  }
  ctx.restore();

  return canvas;
}

async function canvasToMediaAsset(
  canvas: HTMLCanvasElement,
  id: string,
  name: string,
  duration = 3
): Promise<MediaAsset> {
  const blob = await new Promise<Blob>((resolve) => {
    canvas.toBlob((b) => resolve(b || new Blob([], { type: 'image/png' })), 'image/png', 0.92);
  });
  const file = new File([blob], name, { type: 'image/png' });
  const objectUrl = URL.createObjectURL(blob);
  const thumb = canvas.toDataURL('image/jpeg', 0.72);
  return {
    id,
    name,
    kind: 'image',
    duration,
    width: canvas.width,
    height: canvas.height,
    sourceType: 'uploaded',
    objectUrl,
    file,
    waveformPeaks: [],
    thumbnails: [thumb],
    dominantColors: ['#000000', '#71717A', '#FFFFFF'],
  };
}

/**
 * Generates an AI image via `gemini-nano-banana-2.1` when Gemini API is connected,
 * or synthesizes a razor-sharp Vercel x Stripe graphic card offline for 0 € / key-free mode.
 */
export async function generateImageAsset(
  spec: CutPlanGeneratedImage,
  geminiConfig: GeminiConfig,
  seed = 0
): Promise<MediaAsset> {
  const { w, h } = dimensionsForAspect(spec.aspect);
  const safeName = `${spec.ref.replace(/[^a-z0-9_-]/gi, '_')}.png`;
  const id = `asset-gen-${spec.ref}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

  // 1) Try Gemini Nano Banana 2.1 when API Key is available
  if (geminiConfig.connected && geminiConfig.apiKey.trim()) {
    try {
      const ai = new GoogleGenAI({ apiKey: geminiConfig.apiKey.trim() });
      const interaction = await ai.interactions.create({
        model: 'gemini-nano-banana-2.1',
        response_modalities: ['image'],
        input: `Create a high-craft ${spec.style} visual (${spec.aspect}) for a luxury video overlay. Subject: ${spec.prompt}. Ultra-clean lighting, zero gibberish text, high contrast dark background.`,
      });
      const extracted = extractImageFromInteraction(interaction);
      if (extracted) {
        const blob = dataUrlToBlob(extracted.data, extracted.mimeType);
        const file = new File([blob], safeName, { type: extracted.mimeType });
        const objectUrl = URL.createObjectURL(blob);
        return {
          id,
          name: safeName,
          kind: 'image',
          duration: Math.max(1, spec.end - spec.start),
          width: w,
          height: h,
          sourceType: 'uploaded',
          objectUrl,
          file,
          waveformPeaks: [],
          thumbnails: [`data:${extracted.mimeType};base64,${extracted.data}`],
          dominantColors: ['#000000', '#71717A', '#FFFFFF'],
        };
      }
    } catch {
      // Fall back smoothly to procedural studio card
    }
  }

  // 2) Zero-key procedural high-contrast studio visual (100% browser Canvas -> real PNG File for FFmpeg)
  if (typeof document !== 'undefined') {
    const badge = `VELA VISUAL · ${spec.style.toUpperCase()}`;
    const canvas = drawProceduralEditorialCanvas(
      w,
      h,
      spec.prompt,
      spec.reason || 'Synchronisiert mit Video-Timing',
      badge,
      seed
    );
    return canvasToMediaAsset(canvas, id, safeName, Math.max(1.5, spec.end - spec.start));
  }

  return {
    id,
    name: safeName,
    kind: 'image',
    duration: Math.max(1.5, spec.end - spec.start),
    width: w,
    height: h,
    sourceType: 'uploaded',
    waveformPeaks: [],
    thumbnails: [],
    dominantColors: ['#000000', '#71717A', '#FFFFFF'],
  };
}

/** Creates a razor-sharp Intro title slate image (`intro_card.png`) for Canvas + FFmpeg rendering. */
export async function generateIntroCardAsset(intro: CutPlanIntro): Promise<MediaAsset> {
  const id = `asset-intro-${Date.now()}`;
  const name = 'intro_card.png';
  if (typeof document !== 'undefined') {
    const seed = intro.style === 'kinetic-bold' ? 3 : intro.style === 'editorial-slate' ? 1 : 0;
    const canvas = drawProceduralEditorialCanvas(
      1280,
      720,
      intro.title,
      intro.subtitle || 'VELA STUDIO MASTER SEQUENCE',
      'INTRO // OPENING SLATE',
      seed
    );
    return canvasToMediaAsset(canvas, id, name, intro.duration);
  }
  return {
    id,
    name,
    kind: 'image',
    duration: intro.duration,
    width: 1280,
    height: 720,
    sourceType: 'uploaded',
    waveformPeaks: [],
    thumbnails: [],
    dominantColors: ['#000000', '#71717A', '#FFFFFF'],
  };
}
