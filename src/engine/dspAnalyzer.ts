import type { MediaAsset } from '../types/editor.ts';
import type { CutPlanSegment } from '../bridge/cutPlan.types.ts';

export interface DspAnalysisResult {
  noiseFloorDb: number;
  gateThresholdDb: number;
  speechSegments: CutPlanSegment[];
  removedFillersCount: number;
  bestHookWindow: { start: number; end: number; score: number } | null;
  musicBeats: number[];
  estimatedBpm: number;
  summaryNote: string;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * First-order voice-band bandpass filter (120 Hz HP -> 3800 Hz LP)
 * isolating spoken vocal energy from low room rumble and high hiss.
 */
function computeVoiceBandRmsWindows(
  samples: Float32Array,
  sampleRate: number,
  windowSec = 0.01
): number[] {
  const winLen = Math.max(64, Math.floor(sampleRate * windowSec));
  const rcHp = 1 / (2 * Math.PI * 120);
  const dt = 1 / sampleRate;
  const alphaHp = rcHp / (rcHp + dt);
  const rcLp = 1 / (2 * Math.PI * 3800);
  const alphaLp = dt / (rcLp + dt);

  let prevX = 0;
  let hpY = 0;
  let lpY = 0;

  const out: number[] = [];
  for (let i = 0; i < samples.length; i += winLen) {
    const end = Math.min(samples.length, i + winLen);
    let sumSq = 0;
    for (let j = i; j < end; j++) {
      const x = samples[j];
      hpY = alphaHp * (hpY + x - prevX);
      prevX = x;
      lpY = lpY + alphaLp * (hpY - lpY);
      sumSq += lpY * lpY;
    }
    const rms = Math.sqrt(sumSq / Math.max(1, end - i));
    out.push(rms);
  }
  return out;
}

/** Detect kick/percussive beat timestamps in background music. */
export function detectMusicBeats(musicAsset?: MediaAsset): {
  beats: number[];
  bpm: number;
} {
  if (!musicAsset) return { beats: [], bpm: 120 };
  const dur = Math.max(1, musicAsset.duration);

  if (musicAsset.audioBuffer) {
    const ch = musicAsset.audioBuffer.getChannelData(0);
    const sr = musicAsset.audioBuffer.sampleRate;
    const hopSec = 0.02;
    const hop = Math.max(128, Math.floor(sr * hopSec));
    const rcLp = 1 / (2 * Math.PI * 170);
    const alphaLp = 1 / (rcLp * sr + 1);
    let lp = 0;

    const energies: number[] = [];
    for (let i = 0; i < ch.length; i += hop) {
      const end = Math.min(ch.length, i + hop);
      let s = 0;
      for (let j = i; j < end; j++) {
        lp = lp + alphaLp * (ch[j] - lp);
        s += lp * lp;
      }
      energies.push(Math.sqrt(s / Math.max(1, end - i)));
    }

    const beats: number[] = [];
    let lastBeat = -0.35;
    for (let i = 2; i < energies.length - 2; i++) {
      const localAvg =
        (energies[i - 2] + energies[i - 1] + energies[i + 1] + energies[i + 2]) / 4;
      const t = i * hopSec;
      if (
        energies[i] > localAvg * 1.38 &&
        energies[i] > 0.04 &&
        energies[i] >= energies[i - 1] &&
        energies[i] >= energies[i + 1] &&
        t - lastBeat >= 0.34
      ) {
        beats.push(Number(t.toFixed(2)));
        lastBeat = t;
      }
    }

    const bpm =
      beats.length >= 2
        ? clamp(Math.round((beats.length / dur) * 60), 75, 175)
        : 120;
    return { beats, bpm };
  }

  // Fallback to stored waveformPeaks
  const peaks = musicAsset.waveformPeaks || [];
  const beats: number[] = [];
  let last = -0.35;
  for (let i = 1; i < peaks.length - 1; i++) {
    const t = (i / Math.max(1, peaks.length)) * dur;
    if (peaks[i] > 0.55 && peaks[i] >= peaks[i - 1] && peaks[i] >= peaks[i + 1] && t - last >= 0.35) {
      beats.push(Number(t.toFixed(2)));
      last = t;
    }
  }
  const bpm = beats.length >= 2 ? clamp(Math.round((beats.length / dur) * 60), 75, 175) : 120;
  return { beats, bpm };
}

/**
 * Vela Cut Engine v2 Audio DSP Analyzer:
 * - Adaptive 15th-percentile noise floor estimation
 * - 10 ms vocal-band speech boundary detection with breath padding
 * - Isolated stutter / filler-blip rejection (< 250 ms islands)
 * - Retention Cold-Open Hook window scorer (2.2s - 2.8s)
 * - Musical beat onset tracker
 */
export function analyzeAudioDsp(
  mainAsset: MediaAsset,
  musicAsset?: MediaAsset,
  options?: { tight?: boolean }
): DspAnalysisResult {
  const dur = Math.max(0.5, mainAsset.duration);
  const tight = Boolean(options?.tight);
  const preRollSec = tight ? 0.075 : 0.095;
  const postRollSec = tight ? 0.095 : 0.12;
  const winSec = 0.01;

  const { beats: musicBeats, bpm: estimatedBpm } = detectMusicBeats(musicAsset);

  let rmsWindows: number[];
  if (mainAsset.audioBuffer && mainAsset.audioBuffer.length > 0) {
    rmsWindows = computeVoiceBandRmsWindows(
      mainAsset.audioBuffer.getChannelData(0),
      mainAsset.audioBuffer.sampleRate,
      winSec
    );
  } else if (mainAsset.waveformPeaks && mainAsset.waveformPeaks.length > 4) {
    // Expand peaks smoothly into 10ms resolution grid
    const count = Math.max(20, Math.round(dur / winSec));
    rmsWindows = Array.from({ length: count }, (_, idx) => {
      const pIdx = Math.min(
        mainAsset.waveformPeaks.length - 1,
        Math.floor((idx / count) * mainAsset.waveformPeaks.length)
      );
      return (mainAsset.waveformPeaks[pIdx] ?? 0.25) * 0.18;
    });
  } else {
    return {
      noiseFloorDb: -48,
      gateThresholdDb: -36,
      speechSegments: [{ start: 0, end: dur, reason: 'Durchgehender Take' }],
      removedFillersCount: 0,
      bestHookWindow: dur > 4 ? { start: 0.4, end: 2.9, score: 0.72 } : null,
      musicBeats,
      estimatedBpm,
      summaryNote: 'Keine getrennte Audiospur — vollständige Länge beibehalten',
    };
  }

  // Adaptive noise floor from 15th percentile
  const sorted = rmsWindows.slice().sort((a, b) => a - b);
  const p15 = sorted[Math.floor(sorted.length * 0.15)] ?? 0.002;
  const p85 = sorted[Math.floor(sorted.length * 0.85)] ?? 0.05;
  const noiseFloorDb = clamp(20 * Math.log10(Math.max(1e-5, p15)), -65, -26);
  const speechPeakDb = clamp(20 * Math.log10(Math.max(1e-4, p85)), -35, 0);

  // Adaptive gate between noise floor + 8.5 dB and speech peak - 12 dB
  const gateThresholdDb = clamp(
    Math.max(noiseFloorDb + (tight ? 9.5 : 8.0), Math.min(-26, speechPeakDb - 14)),
    -44,
    -24
  );
  const gateAmp = Math.pow(10, gateThresholdDb / 20);

  // Extract raw active islands
  const rawIslands: Array<{ start: number; end: number; peak: number }> = [];
  let runStart: number | null = null;
  let runPeak = 0;

  for (let i = 0; i < rmsWindows.length; i++) {
    const t = i * winSec;
    const amp = rmsWindows[i];
    if (amp >= gateAmp) {
      if (runStart === null) {
        runStart = t;
        runPeak = amp;
      } else if (amp > runPeak) {
        runPeak = amp;
      }
    } else if (runStart !== null) {
      rawIslands.push({ start: runStart, end: t, peak: runPeak });
      runStart = null;
      runPeak = 0;
    }
  }
  if (runStart !== null) {
    rawIslands.push({ start: runStart, end: dur, peak: runPeak });
  }

  // Reject isolated filler blips / stutters (< 240 ms surrounded by > 340 ms silence)
  let removedFillersCount = 0;
  const cleanIslands = rawIslands.filter((isl, idx) => {
    const len = isl.end - isl.start;
    if (len >= 0.24) return true;
    const prevEnd = idx > 0 ? rawIslands[idx - 1].end : 0;
    const nextStart = idx < rawIslands.length - 1 ? rawIslands[idx + 1].start : dur;
    const isolated = isl.start - prevEnd >= 0.34 && nextStart - isl.end >= 0.34;
    if (isolated) {
      removedFillersCount++;
      return false;
    }
    return true;
  });

  // Pad with breath margins and merge micro-pauses < 190ms
  const padded: CutPlanSegment[] = cleanIslands.map((isl) => ({
    start: clamp(Number((isl.start - preRollSec).toFixed(2)), 0, dur),
    end: clamp(Number((isl.end + postRollSec).toFixed(2)), 0, dur),
    reason: 'Aktive Sprache (DSP-Bandpass)',
  }));

  const mergeGap = tight ? 0.16 : 0.22;
  const merged: CutPlanSegment[] = [];
  for (const s of padded) {
    const last = merged[merged.length - 1];
    if (last && s.start <= last.end + mergeGap) {
      last.end = Math.max(last.end, s.end);
    } else {
      merged.push({ ...s });
    }
  }

  const speechSegments =
    merged.length > 0
      ? merged.filter((s) => s.end - s.start >= 0.3)
      : [{ start: 0, end: dur, reason: 'Durchgehender Take' }];

  // Score 2.5s Cold-Open Hook window (must be past 20% of video so it isn't the intro itself)
  let bestHookWindow: { start: number; end: number; score: number } | null = null;
  const hookDur = 2.5;
  const stepWin = Math.round(hookDur / winSec);
  if (dur >= 8 && rmsWindows.length > stepWin + 20) {
    const minIdx = Math.floor(rmsWindows.length * 0.22);
    let bestScore = -1;
    let bestIdx = minIdx;

    for (let i = minIdx; i <= rmsWindows.length - stepWin; i += 10) {
      let mean = 0;
      let peak = 0;
      for (let k = 0; k < stepWin; k++) {
        const v = rmsWindows[i + k];
        mean += v;
        if (v > peak) peak = v;
      }
      mean /= stepWin;
      let variance = 0;
      for (let k = 0; k < stepWin; k++) {
        const d = rmsWindows[i + k] - mean;
        variance += d * d;
      }
      const modScore = Math.sqrt(variance / stepWin);
      const score = mean * 0.65 + peak * 0.2 + modScore * 0.85;
      if (score > bestScore && mean >= gateAmp * 0.9) {
        bestScore = score;
        bestIdx = i;
      }
    }

    if (bestScore > 0) {
      const hs = Number((bestIdx * winSec).toFixed(2));
      const he = Number(Math.min(dur, hs + hookDur).toFixed(2));
      bestHookWindow = {
        start: hs,
        end: he,
        score: Number(clamp(bestScore * 6, 0.5, 0.99).toFixed(2)),
      };
    }
  }

  const totalKept = speechSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
  const cutSec = Math.max(0, dur - totalKept);

  return {
    noiseFloorDb: Number(noiseFloorDb.toFixed(1)),
    gateThresholdDb: Number(gateThresholdDb.toFixed(1)),
    speechSegments,
    removedFillersCount,
    bestHookWindow,
    musicBeats,
    estimatedBpm,
    summaryNote: `DSP Noise-Floor ${noiseFloorDb.toFixed(0)} dB · ${speechSegments.length} Sprachblöcke (${cutSec.toFixed(1)}s Stille, ${removedFillersCount} Fehlstarts entfernt)`,
  };
}
