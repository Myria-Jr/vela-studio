import type { TranscriptSegment } from '../types/editor.ts';

let sharedAudioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext {
  if (!sharedAudioCtx) {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new AudioCtx();
  }
  return sharedAudioCtx;
}

export function extractWaveformPeaks(buffer: AudioBuffer, targetBuckets = 120): number[] {
  const ch0 = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch0.length / targetBuckets));
  const peaks: number[] = [];
  for (let i = 0; i < targetBuckets; i++) {
    const start = i * blockSize;
    const end = Math.min(ch0.length, start + blockSize);
    let maxVal = 0;
    const step = Math.max(1, Math.floor((end - start) / 24));
    for (let j = start; j < end; j += step) {
      const v = Math.abs(ch0[j]);
      if (v > maxVal) maxVal = v;
    }
    peaks.push(Math.min(1, maxVal));
  }
  return peaks;
}

export const KEYNOTE_RAW_SEGMENTS: TranscriptSegment[] = [
  {
    start: 0.2,
    end: 2.3,
    text: 'Great editing disappears into the story',
    words: [
      { word: 'Great', startOffset: 0.0, endOffset: 0.36 },
      { word: 'editing', startOffset: 0.36, endOffset: 0.78 },
      { word: 'disappears', startOffset: 0.78, endOffset: 1.32 },
      { word: 'into', startOffset: 1.32, endOffset: 1.56 },
      { word: 'the', startOffset: 1.56, endOffset: 1.74 },
      { word: 'story', startOffset: 1.74, endOffset: 2.1 },
    ],
  },
  // Room tone gap 2.3s - 3.5s
  {
    start: 3.5,
    end: 6.7,
    text: 'Every cut lands on a natural breath',
    words: [
      { word: 'Every', startOffset: 0.0, endOffset: 0.42 },
      { word: 'cut', startOffset: 0.42, endOffset: 0.78 },
      { word: 'lands', startOffset: 0.78, endOffset: 1.24 },
      { word: 'on', startOffset: 1.24, endOffset: 1.54 },
      { word: 'a', startOffset: 1.54, endOffset: 1.74 },
      { word: 'natural', startOffset: 1.74, endOffset: 2.38 },
      { word: 'breath', startOffset: 2.38, endOffset: 3.2 },
    ],
  },
  // Room tone gap 6.7s - 8.0s
  {
    start: 8.0,
    end: 11.4,
    text: 'Light and shadow shape the emotion',
    words: [
      { word: 'Light', startOffset: 0.0, endOffset: 0.48 },
      { word: 'and', startOffset: 0.48, endOffset: 0.78 },
      { word: 'shadow', startOffset: 0.78, endOffset: 1.36 },
      { word: 'shape', startOffset: 1.36, endOffset: 1.88 },
      { word: 'the', startOffset: 1.88, endOffset: 2.24 },
      { word: 'emotion', startOffset: 2.24, endOffset: 3.4 },
    ],
  },
  // Room tone gap 11.4s - 12.6s
  {
    start: 12.6,
    end: 15.1,
    text: 'Quiet confidence without visual noise',
    words: [
      { word: 'Quiet', startOffset: 0.0, endOffset: 0.48 },
      { word: 'confidence', startOffset: 0.48, endOffset: 1.08 },
      { word: 'without', startOffset: 1.08, endOffset: 1.54 },
      { word: 'visual', startOffset: 1.54, endOffset: 1.98 },
      { word: 'noise', startOffset: 1.98, endOffset: 2.5 },
    ],
  },
  // Room tone gap 15.1s - 16.0s
  {
    start: 16.0,
    end: 18.0,
    text: 'Crafted for creators in Vela Studio',
    words: [
      { word: 'Crafted', startOffset: 0.0, endOffset: 0.48 },
      { word: 'for', startOffset: 0.48, endOffset: 0.72 },
      { word: 'creators', startOffset: 0.72, endOffset: 1.15 },
      { word: 'in', startOffset: 1.15, endOffset: 1.35 },
      { word: 'Vela', startOffset: 1.35, endOffset: 1.68 },
      { word: 'Studio', startOffset: 1.68, endOffset: 2.0 },
    ],
  },
];

export const VIRAL_REF_SEGMENTS: TranscriptSegment[] = [
  {
    start: 0.1,
    end: 1.7,
    text: 'Hold the opening frame',
    words: [
      { word: 'Hold', startOffset: 0.0, endOffset: 0.35 },
      { word: 'the', startOffset: 0.35, endOffset: 0.65 },
      { word: 'opening', startOffset: 0.65, endOffset: 1.15 },
      { word: 'frame', startOffset: 1.15, endOffset: 1.6 },
    ],
  },
  {
    start: 1.7,
    end: 3.3,
    text: 'Cut tight on the cadence',
    words: [
      { word: 'Cut', startOffset: 0.0, endOffset: 0.36 },
      { word: 'tight', startOffset: 0.36, endOffset: 0.7 },
      { word: 'on', startOffset: 0.7, endOffset: 0.92 },
      { word: 'the', startOffset: 0.92, endOffset: 1.14 },
      { word: 'cadence', startOffset: 1.14, endOffset: 1.6 },
    ],
  },
  {
    start: 3.3,
    end: 5.0,
    text: 'Keep only what matters',
    words: [
      { word: 'Keep', startOffset: 0.0, endOffset: 0.35 },
      { word: 'only', startOffset: 0.35, endOffset: 0.75 },
      { word: 'what', startOffset: 0.75, endOffset: 1.12 },
      { word: 'matters', startOffset: 1.12, endOffset: 1.7 },
    ],
  },
];

export function synthesizeKeynoteRawAudio(duration = 18.0): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = 22050;
  const length = Math.floor(duration * sampleRate);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  const activeWindows = KEYNOTE_RAW_SEGMENTS.map((s) => [s.start, s.end] as const);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const inSpeech = activeWindows.some(([a, b]) => t >= a && t <= b);
    if (!inSpeech) {
      data[i] = Math.sin(t * 120) * 0.0007 + (Math.random() - 0.5) * 0.0009;
      continue;
    }

    const syllableEnv = Math.pow(0.5 + 0.5 * Math.sin(t * Math.PI * 9.6), 0.75);
    const f0 = 132 + 18 * Math.sin(t * 2.1) + 9 * Math.sin(t * 5.7);
    const formant1 = Math.sin(2 * Math.PI * f0 * t) * 0.34;
    const formant2 = Math.sin(2 * Math.PI * (f0 * 2.02) * t) * 0.19;
    const formant3 = Math.sin(2 * Math.PI * (f0 * 3.1) * t) * 0.11;
    const breath = (Math.random() - 0.5) * 0.03;
    data[i] = (formant1 + formant2 + formant3 + breath) * syllableEnv * 0.72;
  }

  return buffer;
}

export function synthesizeViralReferenceAudio(duration = 12.0): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = 22050;
  const length = Math.floor(duration * sampleRate);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const beatPos = (t * (124 / 60)) % 1;
    const kick =
      Math.exp(-beatPos * 14) *
      Math.sin(2 * Math.PI * (55 + 85 * Math.exp(-beatPos * 20)) * t) *
      0.38;
    const cutBoundary = t % 1.65;
    const whoosh =
      cutBoundary < 0.18
        ? (Math.random() - 0.5) * Math.sin((cutBoundary / 0.18) * Math.PI) * 0.28
        : 0;
    const vocal = Math.sin(2 * Math.PI * 158 * t) * (0.5 + 0.5 * Math.sin(t * 22)) * 0.24;
    data[i] = Math.max(-0.95, Math.min(0.95, kick + whoosh + vocal));
  }
  return buffer;
}

export function synthesizeMusicBed(duration = 20.0): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = 22050;
  const length = Math.floor(duration * sampleRate);
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);

  const chords = [
    [130.81, 196.0, 246.94, 293.66],
    [110.0, 164.81, 220.0, 261.63],
    [87.31, 130.81, 174.61, 220.0],
    [98.0, 146.83, 196.0, 246.94],
  ];

  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / 2.5) % chords.length;
    const chord = chords[chordIdx];
    const beat = (t * 2.0) % 1;
    const kick =
      Math.exp(-beat * 12) *
      Math.sin(2 * Math.PI * (48 + 80 * Math.exp(-beat * 18)) * t) *
      0.38;
    const hat =
      beat > 0.48 && beat < 0.56
        ? (Math.random() - 0.5) * Math.exp(-(beat - 0.48) * 60) * 0.14
        : 0;

    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n++) {
      const freq = chord[n];
      padL += Math.sin(2 * Math.PI * freq * t + n * 0.3) * 0.08;
      padR += Math.sin(2 * Math.PI * (freq * 1.003) * t + n * 0.7) * 0.08;
    }

    const sidechain = 0.58 + 0.42 * Math.min(1, beat * 2.2);
    left[i] = Math.max(-0.95, Math.min(0.95, kick + hat + padL * sidechain));
    right[i] = Math.max(-0.95, Math.min(0.95, kick + hat + padR * sidechain));
  }

  return buffer;
}

export function synthesizeSfx(kind: 'whoosh' | 'riser' | 'pop' | 'shutter'): AudioBuffer {
  const ctx = getAudioContext();
  const sampleRate = 22050;
  const duration = kind === 'riser' ? 0.9 : kind === 'whoosh' ? 0.45 : 0.22;
  const length = Math.floor(duration * sampleRate);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  let prev = 0;
  for (let i = 0; i < length; i++) {
    const t = i / sampleRate;
    const p = t / duration;
    if (kind === 'whoosh') {
      const env = Math.sin(p * Math.PI);
      const raw = (Math.random() * 2 - 1) * env;
      prev = prev * 0.75 + raw * 0.25;
      data[i] = prev * 0.75 + Math.sin(2 * Math.PI * (140 + p * 260) * t) * env * 0.16;
    } else if (kind === 'riser') {
      const env = Math.pow(p, 1.8) * (1 - Math.max(0, (p - 0.9) * 10));
      const freq = 90 + Math.pow(p, 2) * 840;
      data[i] = (Math.sin(2 * Math.PI * freq * t) * 0.5 + (Math.random() - 0.5) * 0.2) * env * 0.6;
    } else if (kind === 'pop') {
      const env = Math.exp(-p * 14);
      const freq = 420 * Math.exp(-p * 3.5) + 90;
      data[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.75;
    } else {
      const env = Math.exp(-p * 24) + (p > 0.35 ? Math.exp(-(p - 0.35) * 26) * 0.65 : 0);
      data[i] = ((Math.random() * 2 - 1) * 0.55 + Math.sin(2 * Math.PI * 1100 * t) * 0.2) * env;
    }
  }
  return buffer;
}
