import type { DemoSceneId, MediaAsset } from '../types/editor.ts';
import {
  KEYNOTE_RAW_SEGMENTS,
  VIRAL_REF_SEGMENTS,
  extractWaveformPeaks,
  synthesizeKeynoteRawAudio,
  synthesizeMusicBed,
  synthesizeSfx,
  synthesizeViralReferenceAudio,
} from './audioSynth.ts';

export function renderProceduralDemoFrame(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  sceneId: DemoSceneId,
  sourceTime: number,
  width: number,
  height: number
) {
  ctx.save();

  if (sceneId === 'keynote-raw') {
    // 5 authentic brushed-titanium & tungsten studio lighting setups across 18s dailies
    const chapter = Math.min(4, Math.floor(sourceTime / 3.6));
    const palettes: Array<[string, string, string]> = [
      ['#090a0d', '#181b22', '#e5d4b7'],
      ['#080a0d', '#151c26', '#cbd5e1'],
      ['#0b0908', '#221c16', '#e7c68e'],
      ['#090a0c', '#1b2024', '#d6dde5'],
      ['#08080a', '#1b1b20', '#f4f4f5'],
    ];
    const [c0, c1, accent] = palettes[chapter];

    const bg = ctx.createRadialGradient(
      width * (0.48 + 0.06 * Math.sin(sourceTime * 0.5)),
      height * (0.36 + 0.04 * Math.cos(sourceTime * 0.4)),
      width * 0.05,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.85
    );
    bg.addColorStop(0, c1);
    bg.addColorStop(0.58, c0);
    bg.addColorStop(1, '#040405');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Subtle architectural studio cyclorama grid
    ctx.strokeStyle = 'rgba(255,255,255,0.035)';
    ctx.lineWidth = 1;
    const horizonY = height * 0.7;
    for (let i = -5; i <= 5; i++) {
      ctx.beginPath();
      ctx.moveTo(width * 0.5 + i * width * 0.07, horizonY);
      ctx.lineTo(width * 0.5 + i * width * 0.25, height);
      ctx.stroke();
    }

    // Brushed titanium prime cinema lens barrel
    const cx = width * 0.5 + Math.sin(sourceTime * 0.55) * width * 0.018;
    const cy = height * 0.47 + Math.cos(sourceTime * 0.45) * height * 0.012;
    const radius = Math.min(width, height) * 0.22;

    const rim = ctx.createRadialGradient(cx, cy, radius * 0.45, cx, cy, radius * 1.9);
    rim.addColorStop(0, accent + '2e');
    rim.addColorStop(0.6, accent + '0c');
    rim.addColorStop(1, 'transparent');
    ctx.fillStyle = rim;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Titanium machined housing
    const ringGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    ringGrad.addColorStop(0, 'rgba(255,255,255,0.34)');
    ringGrad.addColorStop(0.5, 'rgba(161,161,170,0.12)');
    ringGrad.addColorStop(1, 'rgba(255,255,255,0.06)');
    ctx.fillStyle = 'rgba(11, 12, 15, 0.88)';
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = Math.max(2, width * 0.004);
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner multi-coated cinema glass element
    const inSpeech = KEYNOTE_RAW_SEGMENTS.some((s) => sourceTime >= s.start && sourceTime <= s.end);
    const pulse = inSpeech ? 1 + 0.045 * Math.sin(sourceTime * 14) : 0.96;
    const innerGrad = ctx.createRadialGradient(
      cx - radius * 0.22,
      cy - radius * 0.22,
      radius * 0.04,
      cx,
      cy,
      radius * 0.72 * pulse
    );
    innerGrad.addColorStop(0, 'rgba(255,252,245,0.86)');
    innerGrad.addColorStop(0.24, accent);
    innerGrad.addColorStop(0.76, '#14171d');
    innerGrad.addColorStop(1, '#050608');
    ctx.fillStyle = innerGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.72 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Precision focus ring markings
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(sourceTime * 0.22);
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = Math.max(1.2, width * 0.002);
    ctx.setLineDash([radius * 0.35, radius * 0.2]);
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Authentic camera monitor slate HUD
    const badgeW = Math.min(width * 0.48, 370);
    const badgeH = Math.max(30, height * 0.05);
    const bx = width * 0.5 - badgeW * 0.5;
    const by = height * 0.13;
    ctx.fillStyle = 'rgba(18, 18, 22, 0.72)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = 1;
    roundRectPath(ctx, bx, by, badgeW, badgeH, badgeH * 0.45);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = inSpeech ? '#e7c68e' : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(bx + badgeH * 0.45, by + badgeH * 0.5, Math.max(3.5, badgeH * 0.12), 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(244,244,245,0.88)';
    ctx.font = `500 ${Math.round(badgeH * 0.34)}px Inter, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const statusText = inSpeech
      ? `A001_C00${chapter + 1} • 24FPS • DIALOGUE`
      : `A001_C00${chapter + 1} • 24FPS • ROOM TONE`;
    ctx.fillText(statusText, width * 0.5 + badgeH * 0.15, by + badgeH * 0.52);

    // Corner frame registration marks so 100% frame boundaries remain visibly verifiable
    const m = Math.max(10, Math.min(width, height) * 0.022);
    const arm = Math.max(12, Math.min(width, height) * 0.045);
    ctx.strokeStyle = 'rgba(245,245,247,0.38)';
    ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.0025);
    ctx.beginPath();
    ctx.moveTo(m, m + arm); ctx.lineTo(m, m); ctx.lineTo(m + arm, m);
    ctx.moveTo(width - m - arm, m); ctx.lineTo(width - m, m); ctx.lineTo(width - m, m + arm);
    ctx.moveTo(m, height - m - arm); ctx.lineTo(m, height - m); ctx.lineTo(m + arm, height - m);
    ctx.moveTo(width - m - arm, height - m); ctx.lineTo(width - m, height - m); ctx.lineTo(width - m, height - m - arm);
    ctx.stroke();
  } else if (sceneId === 'vertical-creator') {
    // High-contrast 9:16 Vertical Creator / Gaming commentary frame with crisp edge registration
    const cutIdx = Math.floor(sourceTime / 1.45);
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, cutIdx % 2 === 0 ? '#0b0b0e' : '#121215');
    bg.addColorStop(0.5, '#19191d');
    bg.addColorStop(1, '#09090b');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.45 + Math.sin(sourceTime * 1.4) * height * 0.015;
    const cardW = width * 0.72;
    const cardH = height * 0.34;
    ctx.fillStyle = 'rgba(28, 28, 32, 0.86)';
    ctx.strokeStyle = 'rgba(245, 245, 247, 0.25)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, cx - cardW / 2, cy - cardH / 2, cardW, cardH, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F5F5F7';
    ctx.font = `800 ${Math.round(width * 0.072)}px Inter, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const hooks = ['NO WAY.', 'WAIT FOR IT', 'NEW UPDATE', 'LOOK CLOSER', 'CLIPPED'];
    ctx.fillText(hooks[cutIdx % hooks.length], cx, cy - cardH * 0.08);

    ctx.fillStyle = '#D6D3CD';
    ctx.font = `600 ${Math.round(width * 0.036)}px Inter, sans-serif`;
    ctx.fillText(`VERTICAL 9:16 • ${(sourceTime).toFixed(1)}s`, cx, cy + cardH * 0.16);

    const m = Math.max(10, Math.min(width, height) * 0.025);
    const arm = Math.max(14, Math.min(width, height) * 0.055);
    ctx.strokeStyle = 'rgba(245,245,247,0.45)';
    ctx.lineWidth = Math.max(1.5, Math.min(width, height) * 0.003);
    ctx.beginPath();
    ctx.moveTo(m, m + arm); ctx.lineTo(m, m); ctx.lineTo(m + arm, m);
    ctx.moveTo(width - m - arm, m); ctx.lineTo(width - m, m); ctx.lineTo(width - m, m + arm);
    ctx.moveTo(m, height - m - arm); ctx.lineTo(m, height - m); ctx.lineTo(m + arm, height - m);
    ctx.moveTo(width - m - arm, height - m); ctx.lineTo(width - m, height - m); ctx.lineTo(width - m, height - m - arm);
    ctx.stroke();
  } else if (sceneId === 'viral-reference') {
    // Graded editorial reference cut (Kodak 2383 warm tungsten + slate, cuts every 1.65s)
    const cutIdx = Math.floor(sourceTime / 1.65);
    const localT = sourceTime % 1.65;
    const isWarm = cutIdx % 2 === 0;
    const punchScale = cutIdx % 2 === 1 ? 1.07 : 1.0;

    const bg = ctx.createLinearGradient(0, 0, width, height);
    if (isWarm) {
      bg.addColorStop(0, '#0c0d10');
      bg.addColorStop(0.52, '#1d1914');
      bg.addColorStop(1, '#5c3c22');
    } else {
      bg.addColorStop(0, '#0a0c10');
      bg.addColorStop(0.52, '#162028');
      bg.addColorStop(1, '#7c4e28');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    ctx.translate(width / 2, height / 2);
    ctx.scale(punchScale, punchScale);
    ctx.translate(-width / 2, -height / 2);

    const cx = width * 0.5;
    const cy = height * 0.47;
    const r = Math.min(width, height) * 0.21;
    const glow = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r * 1.8);
    glow.addColorStop(0, isWarm ? 'rgba(217,155,82,0.34)' : 'rgba(148,176,192,0.28)');
    glow.addColorStop(1, 'transparent');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = 'rgba(16, 17, 20, 0.8)';
    ctx.strokeStyle = 'rgba(255,255,255,0.24)';
    ctx.lineWidth = 1.5;
    roundRectPath(ctx, cx - r * 1.12, cy - r * 0.68, r * 2.24, r * 1.36, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F4F4F5';
    ctx.font = `700 ${Math.round(Math.min(width, height) * 0.056)}px Inter, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const words = ['FRAME 01', 'TIGHT CUT', 'KODAK 2383', 'PUSH 107%', 'WARM KEY', 'MASTER'];
    ctx.fillText(words[cutIdx % words.length], cx, cy - r * 0.1);

    ctx.fillStyle = '#E7C68E';
    ctx.font = `600 ${Math.round(Math.min(width, height) * 0.03)}px Inter, sans-serif`;
    ctx.fillText(`REF CUT #${cutIdx + 1} • ${(1.65 - localT).toFixed(1)}s`, cx, cy + r * 0.3);
  } else {
    // Anamorphic tungsten & silver bokeh B-Roll
    const bg = ctx.createLinearGradient(0, 0, width, height);
    bg.addColorStop(0, '#070709');
    bg.addColorStop(1, '#141519');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    for (let i = 0; i < 4; i++) {
      const phase = sourceTime * (0.7 + i * 0.2) + i * 1.4;
      const gx = width * (0.25 + 0.5 * (0.5 + 0.5 * Math.sin(phase)));
      const gy = height * (0.28 + 0.44 * (0.5 + 0.5 * Math.cos(phase * 0.8)));
      const rad = Math.min(width, height) * (0.26 + i * 0.05);
      const colors = ['#e7c68e', '#cbd5e1', '#b58d6b', '#94a3b8'];
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
      g.addColorStop(0, colors[i] + '44');
      g.addColorStop(1, 'transparent');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(gx, gy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = 'rgba(244,244,245,0.75)';
    ctx.font = `500 ${Math.round(Math.min(width, height) * 0.034)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ANAMORPHIC TUNGSTEN B-ROLL', width * 0.5, height * 0.5);
  }

  ctx.restore();
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export function generateDemoThumbnails(sceneId: DemoSceneId, duration: number, count = 8): string[] {
  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 90;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  const urls: string[] = [];
  for (let i = 0; i < count; i++) {
    const t = (i / Math.max(1, count - 1)) * Math.max(0.5, duration - 0.1);
    renderProceduralDemoFrame(ctx, sceneId, t, canvas.width, canvas.height);
    urls.push(canvas.toDataURL('image/jpeg', 0.72));
  }
  return urls;
}

export function createInitialDemoAssets(): MediaAsset[] {
  const keynoteAudio = synthesizeKeynoteRawAudio(18.0);
  const viralAudio = synthesizeViralReferenceAudio(12.0);
  const musicAudio = synthesizeMusicBed(20.0);
  const whooshAudio = synthesizeSfx('whoosh');
  const riserAudio = synthesizeSfx('riser');
  const popAudio = synthesizeSfx('pop');
  const shutterAudio = synthesizeSfx('shutter');

  return [
    {
      id: 'asset-keynote-raw',
      name: 'Studio Hardware Dailies.mov',
      kind: 'video',
      sourceType: 'procedural-demo',
      demoSceneId: 'keynote-raw',
      duration: 18.0,
      width: 1920,
      height: 1080,
      audioBuffer: keynoteAudio,
      waveformPeaks: extractWaveformPeaks(keynoteAudio, 140),
      thumbnails: generateDemoThumbnails('keynote-raw', 18.0, 10),
      dominantColors: ['#d4c3a3', '#94a3b8', '#181b22'],
      transcriptSegments: KEYNOTE_RAW_SEGMENTS,
    },
    {
      id: 'asset-viral-reference',
      name: 'Editorial Reference Cut.mov',
      kind: 'video',
      sourceType: 'procedural-demo',
      demoSceneId: 'viral-reference',
      duration: 12.0,
      width: 1080,
      height: 1920,
      audioBuffer: viralAudio,
      waveformPeaks: extractWaveformPeaks(viralAudio, 100),
      thumbnails: generateDemoThumbnails('viral-reference', 12.0, 8),
      dominantColors: ['#c89b6c', '#64748b', '#14161a'],
      transcriptSegments: VIRAL_REF_SEGMENTS,
    },
    {
      id: 'asset-vertical-creator',
      name: 'Vertical Creator Cut (9-16).mp4',
      kind: 'video',
      sourceType: 'procedural-demo',
      demoSceneId: 'vertical-creator',
      duration: 14.0,
      width: 1080,
      height: 1920,
      audioBuffer: keynoteAudio,
      waveformPeaks: extractWaveformPeaks(keynoteAudio, 110),
      thumbnails: generateDemoThumbnails('vertical-creator', 14.0, 8),
      dominantColors: ['#161618', '#A8A5A0', '#D6D3CD'],
      transcriptSegments: KEYNOTE_RAW_SEGMENTS,
    },
    {
      id: 'asset-liquid-broll',
      name: 'Anamorphic Tungsten Bokeh.mov',
      kind: 'video',
      sourceType: 'procedural-demo',
      demoSceneId: 'liquid-broll',
      duration: 8.0,
      width: 1920,
      height: 1080,
      waveformPeaks: new Array(60).fill(0.05),
      thumbnails: generateDemoThumbnails('liquid-broll', 8.0, 6),
      dominantColors: ['#d6d3cd', '#a8a5a0', '#161618'],
    },
    {
      id: 'asset-music-midnight',
      name: 'Analog Score Bed (120 BPM).wav',
      kind: 'audio',
      sourceType: 'procedural-demo',
      sfxKind: 'music-bed',
      duration: 20.0,
      width: 0,
      height: 0,
      audioBuffer: musicAudio,
      waveformPeaks: extractWaveformPeaks(musicAudio, 140),
      thumbnails: [],
      dominantColors: ['#cbd5e1', '#94a3b8', '#0f172a'],
    },
    {
      id: 'asset-sfx-whoosh',
      name: 'Soft Air Transition.wav',
      kind: 'audio',
      sourceType: 'procedural-demo',
      sfxKind: 'whoosh',
      duration: whooshAudio.duration,
      width: 0,
      height: 0,
      audioBuffer: whooshAudio,
      waveformPeaks: extractWaveformPeaks(whooshAudio, 32),
      thumbnails: [],
      dominantColors: ['#cbd5e1', '#e2e8f0', '#0f172a'],
    },
    {
      id: 'asset-sfx-riser',
      name: 'Sub Tension Swell.wav',
      kind: 'audio',
      sourceType: 'procedural-demo',
      sfxKind: 'riser',
      duration: riserAudio.duration,
      width: 0,
      height: 0,
      audioBuffer: riserAudio,
      waveformPeaks: extractWaveformPeaks(riserAudio, 32),
      thumbnails: [],
      dominantColors: ['#d4c3a3', '#e2e8f0', '#0f172a'],
    },
    {
      id: 'asset-sfx-pop',
      name: 'Soft Mechanical Tick.wav',
      kind: 'audio',
      sourceType: 'procedural-demo',
      sfxKind: 'pop',
      duration: popAudio.duration,
      width: 0,
      height: 0,
      audioBuffer: popAudio,
      waveformPeaks: extractWaveformPeaks(popAudio, 24),
      thumbnails: [],
      dominantColors: ['#cbd5e1', '#e2e8f0', '#0f172a'],
    },
    {
      id: 'asset-sfx-shutter',
      name: 'Leica Shutter Click.wav',
      kind: 'audio',
      sourceType: 'procedural-demo',
      sfxKind: 'shutter',
      duration: shutterAudio.duration,
      width: 0,
      height: 0,
      audioBuffer: shutterAudio,
      waveformPeaks: extractWaveformPeaks(shutterAudio, 24),
      thumbnails: [],
      dominantColors: ['#e7c68e', '#e2e8f0', '#0f172a'],
    },
  ];
}

export async function encodeDemoAssetToFile(asset: MediaAsset): Promise<File> {
  if (asset.file) return asset.file;
  const w = 480;
  const h = 270;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const stream = canvas.captureStream(15);
  const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
    ? 'video/webm;codecs=vp8'
    : 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 600_000 });
  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  return new Promise<File>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      resolve(new File([blob], asset.name.replace(/\.[^.]+$/, '.webm'), { type: 'video/webm' }));
    };
    recorder.start();
    const totalMs = Math.min(3500, asset.duration * 1000);
    const start = performance.now();
    const tick = () => {
      const elapsed = performance.now() - start;
      const t = (elapsed / totalMs) * asset.duration;
      renderProceduralDemoFrame(ctx, asset.demoSceneId || 'keynote-raw', t, w, h);
      if (elapsed < totalMs) {
        requestAnimationFrame(tick);
      } else {
        recorder.stop();
      }
    };
    tick();
  });
}
