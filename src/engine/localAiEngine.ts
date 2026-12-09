import {
  CAPTION_STYLE_PRESETS,
  DEFAULT_COLOR_GRADE,
  LUT_PRESETS,
  SPEED_CURVE_PRESETS,
} from '../constants/presets';
import { AspectRatio, MediaAsset, TimelineTrack } from '../types/editor';
import {
  CompiledEDL,
  EDLOperation,
  ExecutionChecklistStep,
  StyleDNABlueprint,
} from '../types/edl';
import { renderProceduralDemoFrame } from './demoMedia';

export interface SilenceGap {
  start: number;
  end: number;
  duration: number;
}

export interface AiImpactStats {
  secondsSaved: number;
  cutsCount: number;
  captionsCount: number;
  styleLabel: string;
}

export function computeAiImpactStats(
  rawDuration: number,
  tracks: TimelineTrack[]
): AiImpactStats {
  const mainClips = tracks.find((t) => t.type === 'video-main')?.clips || [];
  const capClips = tracks.find((t) => t.type === 'captions')?.clips || [];
  const editedDur = mainClips.reduce((acc, c) => Math.max(acc, c.startTime + c.duration), 0);
  const saved = Math.max(0, Number((rawDuration - editedDur).toFixed(1)));
  const activeLutId = mainClips[0]?.colorGrade.lutId || 'none';
  const lutName = LUT_PRESETS.find((l) => l.id === activeLutId)?.name || 'Neutral Rec.709';
  return {
    secondsSaved: saved,
    cutsCount: mainClips.length,
    captionsCount: capClips.length,
    styleLabel: lutName,
  };
}

/**
 * Speech-aware silence detector with configurable breath padding:
 * - Tight creator mode (~40ms pre / 40ms post = 0.08s) for TikTok & Gaming commentary
 * - Relaxed editorial mode (~90ms pre / 115ms post) for natural vlog pacing
 */
export function detectSilenceGaps(
  asset: MediaAsset,
  thresholdDb = -36,
  minGapSec = 0.3,
  padding?: { preRollSec?: number; postRollSec?: number }
): SilenceGap[] {
  const buf = asset.audioBuffer;
  if (!buf) return [];

  const ch = buf.getChannelData(0);
  const sr = buf.sampleRate;
  const winSamples = Math.max(256, Math.floor(sr * 0.02));
  const thresholdAmp = Math.pow(10, thresholdDb / 20);
  const postRollSec = padding?.postRollSec ?? 0.115;
  const preRollSec = padding?.preRollSec ?? 0.09;

  const gaps: SilenceGap[] = [];
  let gapStart: number | null = null;

  for (let i = 0; i < ch.length; i += winSamples) {
    const endIdx = Math.min(ch.length, i + winSamples);
    let sumSq = 0;
    for (let j = i; j < endIdx; j++) {
      sumSq += ch[j] * ch[j];
    }
    const rms = Math.sqrt(sumSq / Math.max(1, endIdx - i));
    const t = i / sr;

    if (rms < thresholdAmp) {
      if (gapStart === null) gapStart = t;
    } else if (gapStart !== null) {
      const paddedStart = gapStart + postRollSec;
      const paddedEnd = t - preRollSec;
      const dur = paddedEnd - paddedStart;
      if (dur >= minGapSec) {
        gaps.push({
          start: Number(paddedStart.toFixed(2)),
          end: Number(paddedEnd.toFixed(2)),
          duration: Number(dur.toFixed(2)),
        });
      }
      gapStart = null;
    }
  }

  if (gapStart !== null) {
    const paddedStart = gapStart + postRollSec;
    const dur = asset.duration - paddedStart;
    if (dur >= minGapSec) {
      gaps.push({
        start: Number(paddedStart.toFixed(2)),
        end: Number(asset.duration.toFixed(2)),
        duration: Number(dur.toFixed(2)),
      });
    }
  }

  return gaps;
}

export async function analyzeReferenceVideoLocally(
  referenceAsset: MediaAsset,
  onProgress?: (pct: number, stage: string) => void
): Promise<StyleDNABlueprint> {
  const w = 160;
  const h = 90;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;

  let videoEl: HTMLVideoElement | null = null;
  if (referenceAsset.sourceType === 'uploaded' && referenceAsset.objectUrl) {
    videoEl = document.createElement('video');
    videoEl.src = referenceAsset.objectUrl;
    videoEl.muted = true;
    videoEl.playsInline = true;
    await new Promise<void>((res) => {
      videoEl!.onloadeddata = () => res();
      setTimeout(res, 600);
    });
  }

  const sampleCount = 20;
  const dur = Math.max(1, referenceAsset.duration);
  let prevFrame: Uint8ClampedArray | null = null;
  const cutTimes: number[] = [];
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumLuma = 0;
  let sumLumaSq = 0;
  let sumSat = 0;
  let totalPixels = 0;

  for (let i = 0; i < sampleCount; i++) {
    const t = (i / sampleCount) * (dur - 0.1);
    onProgress?.(
      Math.round(((i + 1) / sampleCount) * 78),
      `Sampling cut tempo & contrast at ${t.toFixed(1)}s`
    );

    if (videoEl) {
      await new Promise<void>((res) => {
        const done = () => {
          videoEl!.removeEventListener('seeked', done);
          res();
        };
        videoEl!.addEventListener('seeked', done);
        videoEl!.currentTime = t;
        setTimeout(done, 250);
      });
      ctx.drawImage(videoEl, 0, 0, w, h);
    } else {
      renderProceduralDemoFrame(
        ctx,
        referenceAsset.demoSceneId || 'viral-reference',
        t,
        w,
        h
      );
    }

    const px = ctx.getImageData(0, 0, w, h).data;
    let frameDiff = 0;
    const step = 16;
    for (let p = 0; p < px.length; p += 4 * step) {
      const r = px[p];
      const g = px[p + 1];
      const b = px[p + 2];
      sumR += r;
      sumG += g;
      sumB += b;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      sumLuma += luma;
      sumLumaSq += luma * luma;
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      sumSat += mx > 0 ? (mx - mn) / mx : 0;
      totalPixels++;

      if (prevFrame) {
        frameDiff +=
          Math.abs(r - prevFrame[p]) +
          Math.abs(g - prevFrame[p + 1]) +
          Math.abs(b - prevFrame[p + 2]);
      }
    }

    const avgDiffPerSample = frameDiff / Math.max(1, px.length / (4 * step));
    if (prevFrame && avgDiffPerSample > 28) {
      cutTimes.push(t);
    }
    prevFrame = new Uint8ClampedArray(px);
    await new Promise((r) => setTimeout(r, 25));
  }

  onProgress?.(92, 'Matching pacing rhythm, zoom curve & creator caption style...');
  await new Promise((r) => setTimeout(r, 90));

  const meanR = sumR / Math.max(1, totalPixels);
  const meanB = sumB / Math.max(1, totalPixels);
  const meanLuma = sumLuma / Math.max(1, totalPixels);
  const stdLuma = Math.sqrt(Math.max(0, sumLumaSq / Math.max(1, totalPixels) - meanLuma * meanLuma));
  const avgSat = sumSat / Math.max(1, totalPixels);

  const warmthScore = Math.round(Math.max(-18, Math.min(24, (meanR - meanB) * 0.3)));
  const contrastScore = Math.round(Math.max(-8, Math.min(26, (stdLuma - 38) * 0.5)));
  const satScore = Math.round(Math.max(-18, Math.min(18, (avgSat - 0.28) * 75)));

  const peaks = referenceAsset.waveformPeaks || [];
  const highEnergyPeaks = peaks.filter((p) => p > 0.58).length;
  const energyRatio = highEnergyPeaks / Math.max(1, peaks.length);
  const isVertical = referenceAsset.height > referenceAsset.width;

  const detectedAvgCut =
    cutTimes.length >= 2
      ? Number(Math.max(1.15, Math.min(3.4, dur / (cutTimes.length + 1))).toFixed(2))
      : referenceAsset.demoSceneId === 'vertical-creator' || isVertical
      ? 1.35
      : energyRatio > 0.28
      ? 1.5
      : 2.2;

  const isGamingStyle = contrastScore >= 14 && (detectedAvgCut <= 1.65 || /leak|game|fortnite|news/i.test(referenceAsset.name));
  const isStoryteller = !isGamingStyle && (detectedAvgCut <= 1.75 || isVertical);

  const lutId = isGamingStyle
    ? 'gaming-clarity'
    : isStoryteller
    ? 'creator-crisp'
    : warmthScore > 6
    ? 'warm-stone'
    : 'apple-noir';
  const presetLut = LUT_PRESETS.find((l) => l.id === lutId)?.grade || {};

  const gaps = detectSilenceGaps(
    referenceAsset,
    isStoryteller || isGamingStyle ? -34 : -37,
    isStoryteller || isGamingStyle ? 0.18 : 0.3,
    isStoryteller || isGamingStyle
      ? { preRollSec: 0.04, postRollSec: 0.04 }
      : { preRollSec: 0.09, postRollSec: 0.115 }
  );
  const jumpCutCadence =
    detectedAvgCut <= 1.7 ? 'snappy' : detectedAvgCut <= 2.5 ? 'balanced' : 'cinematic';

  const punchScale = isGamingStyle ? 1.14 : isStoryteller ? 1.12 : 1.06;
  const captionPreset = isGamingStyle
    ? CAPTION_STYLE_PRESETS['gaming-news']
    : isStoryteller
    ? CAPTION_STYLE_PRESETS['tiktok-storyteller']
    : CAPTION_STYLE_PRESETS['clean-vlog'];
  const styleTitle = isGamingStyle
    ? 'Gaming / Leaker Match'
    : isStoryteller
    ? 'TikTok Storyteller Match'
    : 'Clean Creator Match';

  onProgress?.(100, 'Reference Creator Profile Ready');

  return {
    id: `ref-${Date.now()}`,
    name: `${referenceAsset.name.replace(/\.[^.]+$/, '')} • ${styleTitle}`,
    sourceVideoName: referenceAsset.name,
    createdAt: new Date().toISOString(),
    summary: `Detected ${detectedAvgCut}s cut tempo (${cutTimes.length || 6} edits), ${Math.round(
      punchScale * 100
    )}% push zooms, ${
      isGamingStyle ? 'Gaming Clarity Boost' : isStoryteller ? 'Creator Crisp' : 'Warm Stone'
    } contrast, and ${captionPreset.presetId} captions.`,
    pacing: {
      enabled: true,
      avgClipDurationSec: detectedAvgCut,
      silenceThresholdDb: isStoryteller || isGamingStyle ? -34 : -37,
      minSilenceGapSec: gaps.length > 0 ? 0.18 : 0.24,
      jumpCutCadence,
      beatSyncStrength: jumpCutCadence === 'snappy' ? 0.92 : 0.56,
    },
    motion: {
      enabled: true,
      punchInScale: punchScale,
      alternatingZoom: jumpCutCadence === 'snappy',
      cameraShakeIntensity: isGamingStyle ? 0.12 : 0.03,
      dominantTransition: isGamingStyle ? 'zoom-through' : isStoryteller ? 'none' : 'cross-dissolve',
      transitionDurationSec: jumpCutCadence === 'snappy' ? 0.22 : 0.36,
    },
    color: {
      enabled: true,
      lutId,
      grade: {
        ...DEFAULT_COLOR_GRADE,
        ...presetLut,
        contrast: Math.round(((presetLut.contrast ?? 16) + contrastScore) / 2),
        temperature: Math.round(((presetLut.temperature ?? 0) + warmthScore) / 2),
        saturation: Math.round(((presetLut.saturation ?? 4) + satScore) / 2),
      },
      paletteHex: referenceAsset.dominantColors || ['#161618', '#A8A5A0', '#D6D3CD'],
    },
    captions: {
      enabled: true,
      style: captionPreset,
    },
    audio: {
      enabled: true,
      musicDuckDb: -16,
      sfxDensity: isGamingStyle || isStoryteller ? 'high' : 'subtle',
      preferredSfx: isGamingStyle ? 'whoosh' : 'pop',
    },
  };
}

export function compileStyleDnaToEDL(
  dna: StyleDNABlueprint,
  matchIntensity: number,
  targetAsset: MediaAsset | undefined
): CompiledEDL {
  const ops: EDLOperation[] = [];
  const steps: ExecutionChecklistStep[] = [];
  const intensity = Math.max(0.25, Math.min(1.0, matchIntensity));

  if (dna.pacing.enabled) {
    if (targetAsset) {
      const gaps = detectSilenceGaps(
        targetAsset,
        dna.pacing.silenceThresholdDb,
        dna.pacing.minSilenceGapSec
      );
      if (gaps.length > 0) {
        ops.push({
          op: 'slice_and_remove_ranges',
          description: `Trim ${gaps.length} silent gaps with natural breath padding`,
          removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
        });
        steps.push({
          id: 'step-silence',
          label: `Trimmed ${gaps.length} silent gaps with natural breath padding`,
          status: 'pending',
        });
      }
    }

    const scaledDur = Number((dna.pacing.avgClipDurationSec + (1 - intensity) * 0.9).toFixed(2));
    ops.push({
      op: 'subdivide_clips_by_rhythm',
      description: `Shape cuts around ${scaledDur}s editorial cadence`,
      targetClipDurationSec: scaledDur,
    });
    steps.push({
      id: 'step-rhythm',
      label: `Shaped editorial rhythm (${scaledDur}s avg shot)`,
      status: 'pending',
    });
  }

  if (dna.motion.enabled) {
    const zoomTarget = Number((1 + (dna.motion.punchInScale - 1) * intensity).toFixed(3));
    ops.push({
      op: 'set_clip_keyframes',
      description: `Apply smooth ease-in-out ${Math.round(zoomTarget * 100)}% optical push framing`,
      alternatingOnly: dna.motion.alternatingZoom,
      keyframes: [
        { timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
        { timeOffset: 99, property: 'scale', value: zoomTarget, easing: 'ease-in-out' },
      ],
    });
    ops.push({
      op: 'set_transitions',
      description: `Apply ${dna.motion.dominantTransition} transitions`,
      transition: dna.motion.dominantTransition,
      duration: dna.motion.transitionDurationSec,
    });
    steps.push({
      id: 'step-motion',
      label: `Added eased ${Math.round(zoomTarget * 100)}% optical motion & transitions`,
      status: 'pending',
    });
  }

  if (dna.color.enabled) {
    const g = dna.color.grade;
    ops.push({
      op: 'set_color_grade',
      description: `Matched ${dna.color.lutId} filmic grade (${Math.round(intensity * 100)}%)`,
      grade: {
        ...g,
        exposure: Math.round(g.exposure * intensity),
        contrast: Math.round(g.contrast * intensity),
        highlights: Math.round(g.highlights * intensity),
        shadows: Math.round(g.shadows * intensity),
        temperature: Math.round(g.temperature * intensity),
        tint: Math.round(g.tint * intensity),
        saturation: Math.round(g.saturation * intensity),
        vignette: Math.round(g.vignette * intensity),
        grain: Math.round(g.grain * intensity),
        lutIntensity: Number((g.lutIntensity * intensity).toFixed(2)),
      },
    });
    steps.push({
      id: 'step-color',
      label: `Matched reference color grading`,
      status: 'pending',
    });
  }

  if (dna.captions.enabled) {
    ops.push({
      op: 'generate_captions',
      description: `Synced word-timed subtitles`,
      style: dna.captions.style,
    });
    steps.push({
      id: 'step-captions',
      label: `Synced word-timed subtitles`,
      status: 'pending',
    });
  }

  if (dna.audio.enabled && dna.audio.sfxDensity !== 'none') {
    ops.push({
      op: 'inject_sfx_on_cuts',
      description: `Placed subtle ${dna.audio.preferredSfx} transitions on cuts`,
      sfxKind: dna.audio.preferredSfx,
      volume: dna.audio.sfxDensity === 'high' ? 0.55 : 0.35,
      everyNthCut: dna.audio.sfxDensity === 'high' ? 1 : 2,
    });
    ops.push({
      op: 'configure_music_ducking',
      description: `Balanced score bed (${dna.audio.musicDuckDb} dB under dialogue)`,
      duckUnderSpeech: true,
      musicVolume: 0.42,
    });
    steps.push({
      id: 'step-audio',
      label: `Balanced score bed and cut audio`,
      status: 'pending',
    });
  }

  const summaryLabels = steps.map((s) => s.label.toLowerCase()).join(', ');
  return {
    id: `edl-ref-${Date.now()}`,
    title: `Reference Match: ${dna.name}`,
    reasoning: summaryLabels
      ? `${summaryLabels.charAt(0).toUpperCase() + summaryLabels.slice(1)}.`
      : `Matched "${dna.sourceVideoName}" at ${Math.round(intensity * 100)}%.`,
    engine: 'local-neural',
    executionSteps: steps,
    operations: ops,
  };
}

export function compilePromptLocally(
  prompt: string,
  targetAsset: MediaAsset | undefined,
  currentTracks: TimelineTrack[],
  currentAspectRatio: AspectRatio
): CompiledEDL {
  const lower = prompt.toLowerCase();
  const ops: EDLOperation[] = [];
  const steps: ExecutionChecklistStep[] = [];

  // Signature Creator Profile 1: TikTok Viral Commentary / Storyteller (EntenKönig-inspired)
  if (/tiktok|storyteller|enten|commentary/.test(lower)) {
    const gaps = targetAsset
      ? detectSilenceGaps(targetAsset, -34, 0.18, { preRollSec: 0.04, postRollSec: 0.04 })
      : [];
    if (gaps.length > 0) {
      ops.push({
        op: 'slice_and_remove_ranges',
        description: `Tightly removed ${gaps.length} silent pauses (0.08s breath padding)`,
        removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
      });
      steps.push({
        id: 'tt-sil',
        label: `Removed ${gaps.length} silent pauses (0.08s breath padding)`,
        status: 'pending',
      });
    }
    ops.push(
      {
        op: 'subdivide_clips_by_rhythm',
        description: 'Built snappy 1.35s commentary jump-cut rhythm',
        targetClipDurationSec: 1.35,
      },
      {
        op: 'set_clip_keyframes',
        description: 'Added alternating 100% -> 112% emphasis zoom pushes',
        alternatingOnly: true,
        keyframes: [
          { timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
          { timeOffset: 99, property: 'scale', value: 1.12, easing: 'ease-in-out' },
        ],
      },
      {
        op: 'set_color_grade',
        description: 'Applied Creator Punch Crisp grade',
        grade: LUT_PRESETS.find((l) => l.id === 'creator-crisp')!.grade,
      },
      {
        op: 'generate_captions',
        description: 'Synced center-bottom pop-in word-by-word captions',
        style: CAPTION_STYLE_PRESETS['tiktok-storyteller'],
      },
      {
        op: 'inject_sfx_on_cuts',
        description: 'Placed pop cues on emphasis switches',
        sfxKind: 'pop',
        volume: 0.42,
        everyNthCut: 2,
      },
      {
        op: 'set_headline_badge',
        description: 'Disabled news banner for clean storytelling focus',
        badge: { enabled: false, tag: '', text: '' },
      },
      {
        op: 'set_chapter_markers',
        description: 'Marked Hook, Story Beat & Payoff cues',
        markers: [
          { timeRatio: 0.0, label: 'Hook', kind: 'hook' },
          { timeRatio: 0.34, label: 'Topic Switch', kind: 'topic' },
          { timeRatio: 0.72, label: 'Punchline Peak', kind: 'highlight' },
        ],
      }
    );
    steps.push(
      { id: 'tt-cut', label: 'Snappy 1.35s commentary pacing', status: 'pending' },
      { id: 'tt-zoom', label: 'Alternating 112% emphasis zooms', status: 'pending' },
      { id: 'tt-cap', label: 'Pop-in word-highlighted captions', status: 'pending' },
      { id: 'tt-sfx', label: 'Pop/whoosh cut cues & highlight markers', status: 'pending' }
    );
    return {
      id: `edl-tiktok-${Date.now()}`,
      title: 'TikTok Viral Commentary',
      reasoning:
        'Trimmed dead air to 0.08s breaths, set a snappy 1.35s commentary rhythm with 112% emphasis pushes, added center-bottom pop captions, and placed cue markers.',
      engine: 'local-neural',
      executionSteps: steps,
      operations: ops,
    };
  }

  // Signature Creator Profile 2: Gaming & Fortnite Leaker / News
  if (/gaming|fortnite|leaker|leak|news|update/.test(lower)) {
    const gaps = targetAsset
      ? detectSilenceGaps(targetAsset, -33, 0.16, { preRollSec: 0.04, postRollSec: 0.04 })
      : [];
    if (gaps.length > 0) {
      ops.push({
        op: 'slice_and_remove_ranges',
        description: `Stripped ${gaps.length} pauses for rapid-fire news delivery`,
        removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
      });
      steps.push({
        id: 'gm-sil',
        label: `Stripped ${gaps.length} dead-air gaps`,
        status: 'pending',
      });
    }
    ops.push(
      {
        op: 'subdivide_clips_by_rhythm',
        description: 'Set rapid 1.4s news cut cadence',
        targetClipDurationSec: 1.4,
      },
      {
        op: 'set_clip_keyframes',
        description: 'Applied 100% -> 114% punch micro-zoom reveals',
        alternatingOnly: true,
        keyframes: [
          { timeOffset: 0, property: 'scale', value: 1.0, easing: 'apple-spring' },
          { timeOffset: 99, property: 'scale', value: 1.14, easing: 'ease-out' },
        ],
      },
      {
        op: 'set_transitions',
        description: 'Added punchy zoom-through reveals on cuts',
        transition: 'zoom-through',
        duration: 0.22,
      },
      {
        op: 'add_fx_layer',
        description: 'Added subtle impact shake clarity layer',
        fxType: 'camera-shake',
        intensity: 0.22,
      },
      {
        op: 'set_color_grade',
        description: 'Applied Gaming Clarity Boost',
        grade: LUT_PRESETS.find((l) => l.id === 'gaming-clarity')!.grade,
      },
      {
        op: 'generate_captions',
        description: 'Synced heavy uppercase gaming news captions',
        style: CAPTION_STYLE_PRESETS['gaming-news'],
      },
      {
        op: 'set_headline_badge',
        description: 'Enabled floating LEAK // UPDATE top banner',
        badge: { enabled: true, tag: 'LEAK // UPDATE', text: 'NEW PATCH DETAILS' },
      },
      {
        op: 'inject_sfx_on_cuts',
        description: 'Placed punchy whoosh cues on reveals',
        sfxKind: 'whoosh',
        volume: 0.48,
        everyNthCut: 1,
      },
      {
        op: 'set_chapter_markers',
        description: 'Placed Breaking Hook, Leak & Patch markers',
        markers: [
          { timeRatio: 0.0, label: 'Breaking Hook', kind: 'hook' },
          { timeRatio: 0.38, label: 'Leak Reveal', kind: 'highlight' },
          { timeRatio: 0.75, label: 'Map / Patch Detail', kind: 'topic' },
        ],
      }
    );
    steps.push(
      { id: 'gm-cut', label: 'Rapid 1.4s news cut pacing + 114% zooms', status: 'pending' },
      { id: 'gm-grade', label: 'Gaming Clarity Boost contrast grade', status: 'pending' },
      { id: 'gm-cap', label: 'Heavy uppercase outlined captions + LEAK banner', status: 'pending' }
    );
    return {
      id: `edl-gaming-${Date.now()}`,
      title: 'Gaming & Leaker News',
      reasoning:
        'Assembled a rapid 1.4s news pace with 114% micro-zooms, Gaming Clarity contrast, heavy uppercase captions, whoosh cues, and a top LEAK // UPDATE banner.',
      engine: 'local-neural',
      executionSteps: steps,
      operations: ops,
    };
  }

  // Signature Creator Profile 3: Fast-Cut Viral Shorts / Reel
  if (/fast-cut|shorts|hook|speed\s*ramp\s*burst/.test(lower) && !/make\s*cuts\s*\d+%/.test(lower)) {
    const gaps = targetAsset
      ? detectSilenceGaps(targetAsset, -35, 0.22, { preRollSec: 0.05, postRollSec: 0.05 })
      : [];
    if (gaps.length > 0) {
      ops.push({
        op: 'slice_and_remove_ranges',
        description: `Trimmed ${gaps.length} pauses for hook retention`,
        removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
      });
    }
    ops.push(
      {
        op: 'subdivide_clips_by_rhythm',
        description: 'Built rhythmic 1.5s reel cadence',
        targetClipDurationSec: 1.5,
      },
      {
        op: 'set_speed_curve',
        description: 'Applied jump-in speed burst on opening hook',
        targetClipIndex: 0,
        speedCurve: SPEED_CURVE_PRESETS['jump-in'],
      },
      {
        op: 'set_transitions',
        description: 'Applied crisp whip-pan transitions',
        transition: 'whip-pan',
        duration: 0.24,
      },
      {
        op: 'set_color_grade',
        description: 'Applied Creator Punch Crisp grade',
        grade: LUT_PRESETS.find((l) => l.id === 'creator-crisp')!.grade,
      },
      {
        op: 'generate_captions',
        description: 'Added modern slide-up Shorts captions',
        style: CAPTION_STYLE_PRESETS['viral-shorts'],
      },
      {
        op: 'set_headline_badge',
        description: 'Cleared banner overlay',
        badge: { enabled: false, tag: '', text: '' },
      },
      {
        op: 'set_chapter_markers',
        description: 'Added Hook & Burst markers',
        markers: [
          { timeRatio: 0.0, label: '2s Hook Burst', kind: 'hook' },
          { timeRatio: 0.5, label: 'Mid Rhythm Drop', kind: 'highlight' },
        ],
      }
    );
    steps.push(
      { id: 'vs-1', label: 'Built hook-heavy 1.5s rhythmic cuts', status: 'pending' },
      { id: 'vs-2', label: 'Applied jump-in speed-ramp opening', status: 'pending' },
      { id: 'vs-3', label: 'Synced modern slide-up captions', status: 'pending' }
    );
    return {
      id: `edl-shorts-${Date.now()}`,
      title: 'Fast-Cut Viral Reel / Shorts',
      reasoning:
        'Configured a hook-first opening speed burst, 1.5s rhythmic cuts, whip-pan transitions, and modern slide-up subtitles.',
      engine: 'local-neural',
      executionSteps: steps,
      operations: ops,
    };
  }

  // Signature Creator Profile 4: Clean Creator Vlog / Editorial
  if (/clean\s*creator|vlog|warm\s*stone|natural\s*human/.test(lower)) {
    const gaps = targetAsset
      ? detectSilenceGaps(targetAsset, -38, 0.34, { preRollSec: 0.09, postRollSec: 0.115 })
      : [];
    if (gaps.length > 0) {
      ops.push({
        op: 'slice_and_remove_ranges',
        description: `Trimmed ${gaps.length} long pauses with relaxed breath padding`,
        removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
      });
    }
    ops.push(
      {
        op: 'subdivide_clips_by_rhythm',
        description: 'Shaped calm 2.4s conversational vlog pacing',
        targetClipDurationSec: 2.4,
      },
      {
        op: 'set_clip_keyframes',
        description: 'Added gentle 106% ease-in-out framing',
        alternatingOnly: true,
        keyframes: [
          { timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
          { timeOffset: 99, property: 'scale', value: 1.06, easing: 'ease-in-out' },
        ],
      },
      {
        op: 'set_color_grade',
        description: 'Applied Clean Vlog Warm Stone film grade',
        grade: LUT_PRESETS.find((l) => l.id === 'warm-stone')!.grade,
      },
      {
        op: 'generate_captions',
        description: 'Synced minimal lowercase frosted captions',
        style: CAPTION_STYLE_PRESETS['clean-vlog'],
      },
      {
        op: 'configure_music_ducking',
        description: 'Ducked ambient score bed under speech',
        duckUnderSpeech: true,
        musicVolume: 0.38,
      },
      {
        op: 'set_headline_badge',
        description: 'Cleared banner overlay',
        badge: { enabled: false, tag: '', text: '' },
      }
    );
    steps.push(
      { id: 'cv-1', label: 'Shaped natural 2.4s vlog pacing', status: 'pending' },
      { id: 'cv-2', label: 'Applied Warm Stone neutral film grade', status: 'pending' },
      { id: 'cv-3', label: 'Synced minimal lowercase captions + score bed', status: 'pending' }
    );
    return {
      id: `edl-vlog-${Date.now()}`,
      title: 'Clean Creator Vlog',
      reasoning:
        'Balanced natural 2.4s vlog pacing, applied Warm Stone film grading, synced minimal lowercase captions, and tucked a ducked score bed beneath speech.',
      engine: 'local-neural',
      executionSteps: steps,
      operations: ops,
    };
  }

  if (/silence|pause|awkward|dead\s*air|filler|breath|trim|tighten\s*dialogue/.test(lower)) {
    const tight = /tight|0\.08|aggressive/.test(lower);
    const gaps = targetAsset
      ? detectSilenceGaps(
          targetAsset,
          tight ? -34 : -36,
          tight ? 0.18 : 0.28,
          tight ? { preRollSec: 0.04, postRollSec: 0.04 } : { preRollSec: 0.09, postRollSec: 0.115 }
        )
      : [];
    if (gaps.length > 0) {
      ops.push({
        op: 'slice_and_remove_ranges',
        description: `Trim ${gaps.length} silent gaps with ${tight ? '0.08s tight' : 'natural'} breath padding`,
        removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
      });
      steps.push({
        id: 'p-silence',
        label: `Trimmed ${gaps.length} silent gaps`,
        status: 'pending',
      });
    }
  }

  const tighterMatch = lower.match(/(\d+)\s*%?\s*(tighter|faster|shorter)/);
  if (tighterMatch || /tighter|faster\s*cuts|snappier/.test(lower)) {
    const pct = tighterMatch ? Math.min(45, Math.max(10, Number(tighterMatch[1]))) : 20;
    const factor = Number((1 - pct / 100).toFixed(2));
    ops.push({
      op: 'tighten_cuts',
      description: `Tightened cut durations by ${pct}%`,
      factor,
    });
    steps.push({
      id: 'p-tighten',
      label: `Tightened pacing by ${pct}%`,
      status: 'pending',
    });
  } else if (/snappy|viral|reel|fast|editorial|rhythmic|tighten\s*dialogue/.test(lower)) {
    ops.push({
      op: 'subdivide_clips_by_rhythm',
      description: 'Structured natural editorial cuts (~1.8s avg shot)',
      targetClipDurationSec: 1.8,
    });
    steps.push({
      id: 'p-snappy',
      label: 'Structured natural editorial cut cadence',
      status: 'pending',
    });
  }

  if (/remove.*zoom|no\s*zoom|clear.*zoom|reset.*zoom/.test(lower)) {
    let idx: number | undefined;
    if (/second|2nd|clip\s*2/.test(lower)) idx = 1;
    else if (/first|1st|clip\s*1/.test(lower)) idx = 0;
    else if (/third|3rd|clip\s*3/.test(lower)) idx = 2;
    ops.push({
      op: 'set_clip_keyframes',
      description:
        idx !== undefined
          ? `Removed framing motion on clip #${idx + 1}`
          : 'Reset framing motion across clips',
      targetClipIndex: idx,
      clearKeyframes: true,
    });
    steps.push({
      id: 'p-rm-zoom',
      label: idx !== undefined ? `Cleared zoom on clip #${idx + 1}` : 'Reset clip framing motion',
      status: 'pending',
    });
  } else if (/zoom|punch|emphasize|dynamic|push|framing|tighten\s*dialogue/.test(lower)) {
    ops.push({
      op: 'set_clip_keyframes',
      description: 'Added smooth ease-in-out optical framing pushes (100% to 107%)',
      alternatingOnly: true,
      keyframes: [
        { timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
        { timeOffset: 99, property: 'scale', value: 1.07, easing: 'ease-in-out' },
      ],
    });
    steps.push({
      id: 'p-zoom',
      label: 'Added smooth ease-in-out optical framing',
      status: 'pending',
    });
  }

  if (/noir|moody|dark|keynote/.test(lower)) {
    const lut = LUT_PRESETS.find((l) => l.id === 'apple-noir')!;
    ops.push({
      op: 'set_color_grade',
      description: 'Applied Keynote Studio Noir grade',
      grade: lut.grade,
    });
    steps.push({
      id: 'p-lut-noir',
      label: 'Applied Keynote Studio Noir grading',
      status: 'pending',
    });
  } else if (/teal|amber|slate|cinematic/.test(lower)) {
    const lut = LUT_PRESETS.find((l) => l.id === 'teal-orange')!;
    ops.push({
      op: 'set_color_grade',
      description: 'Applied Cinema Amber & Slate grade',
      grade: lut.grade,
    });
    steps.push({
      id: 'p-lut-teal',
      label: 'Applied Cinema Amber & Slate grading',
      status: 'pending',
    });
  } else if (/kodak|35mm|documentary|film|warm|golden/.test(lower)) {
    const lut = LUT_PRESETS.find((l) =>
      l.id === (/golden/.test(lower) ? 'golden-hour' : 'kodak-2383')
    )!;
    ops.push({
      op: 'set_color_grade',
      description: `Applied ${lut.name} color look`,
      grade: lut.grade,
    });
    steps.push({
      id: 'p-lut-film',
      label: `Graded with ${lut.name}`,
      status: 'pending',
    });
  } else if (/black\s*and\s*white|mono|b&w|silver/.test(lower)) {
    const lut = LUT_PRESETS.find((l) => l.id === 'silver-mono')!;
    ops.push({
      op: 'set_color_grade',
      description: 'Applied Leica Silver Mono grade',
      grade: lut.grade,
    });
    steps.push({
      id: 'p-lut-mono',
      label: 'Graded in Leica Silver Monochrome',
      status: 'pending',
    });
  }

  const hasCaptionsAlready =
    (currentTracks.find((t) => t.type === 'captions')?.clips.length ?? 0) > 0;
  if (/minimal|white|lowercase|clean|subtle/.test(lower) && /caption|subtitle|text/.test(lower)) {
    const preset = CAPTION_STYLE_PRESETS['minimal-apple'];
    ops.push({
      op: hasCaptionsAlready ? 'update_caption_style' : 'generate_captions',
      description: 'Styled minimal lowercase frosted subtitles',
      style: preset,
    });
    steps.push({
      id: 'p-cap-min',
      label: 'Synced minimal lowercase subtitles',
      status: 'pending',
    });
  } else if (/caption|subtitle|transcri|dialogue/.test(lower)) {
    const preset = CAPTION_STYLE_PRESETS['hormozi-pop'];
    ops.push({
      op: 'generate_captions',
      description: 'Synced word-timed subtitles',
      style: preset,
    });
    steps.push({
      id: 'p-cap-bold',
      label: 'Synced word-timed subtitles',
      status: 'pending',
    });
  }

  if (/whoosh|riser|pop|sfx|sound|air/.test(lower)) {
    const sfxKind = /riser|swell/.test(lower)
      ? 'riser'
      : /pop|tick/.test(lower)
      ? 'pop'
      : /shutter/.test(lower)
      ? 'shutter'
      : 'whoosh';
    ops.push({
      op: 'inject_sfx_on_cuts',
      description: `Added subtle ${sfxKind} transitions on cuts`,
      sfxKind,
      volume: 0.38,
      everyNthCut: 1,
    });
    steps.push({
      id: 'p-sfx',
      label: 'Placed subtle transition audio on cuts',
      status: 'pending',
    });
  }

  if (/music|score|duck|bed|beat/.test(lower)) {
    ops.push({
      op: 'configure_music_ducking',
      description: 'Balanced score bed (-15 dB under dialogue)',
      duckUnderSpeech: true,
      musicVolume: 0.4,
    });
    steps.push({
      id: 'p-music',
      label: 'Balanced score bed under dialogue',
      status: 'pending',
    });
  }

  if (/speed\s*ramp|montage|slow\s*mo|bullet/.test(lower)) {
    const preset = /slow\s*mo|bullet/.test(lower)
      ? SPEED_CURVE_PRESETS['bullet-time']
      : SPEED_CURVE_PRESETS['montage-burst'];
    ops.push({
      op: 'set_speed_curve',
      description: `Applied ${preset.presetId} velocity curve`,
      speedCurve: preset,
    });
    steps.push({
      id: 'p-speed',
      label: `Applied ${preset.presetId} velocity curve`,
      status: 'pending',
    });
  }

  if (/9:16|vertical|reframe|shorts|reels/.test(lower)) {
    ops.push({
      op: 'auto_reframe',
      description: 'Reframed composition to 9:16 vertical',
      aspectRatio: '9:16',
      scaleBoost: 1.06,
    });
    steps.push({
      id: 'p-reframe',
      label: 'Reframed composition for 9:16 vertical',
      status: 'pending',
    });
  }

  if (/whip\s*pan|flash|dissolve|transition/.test(lower)) {
    const tr = /whip/.test(lower)
      ? 'whip-pan'
      : /flash/.test(lower)
      ? 'flash'
      : 'cross-dissolve';
    ops.push({
      op: 'set_transitions',
      description: `Applied ${tr} cut transitions`,
      transition: tr,
      duration: 0.3,
    });
    steps.push({
      id: 'p-trans',
      label: `Added ${tr} transitions`,
      status: 'pending',
    });
  }

  if (/halation|glow|flare|shake|grain/.test(lower)) {
    const fxType = /halation|glow/.test(lower)
      ? 'halation-glow'
      : /flare/.test(lower)
      ? 'anamorphic-flare'
      : /shake/.test(lower)
      ? 'camera-shake'
      : 'film-grain';
    ops.push({
      op: 'add_fx_layer',
      description: `Added ${fxType} optical layer`,
      fxType,
      intensity: 0.55,
    });
    steps.push({
      id: 'p-fx',
      label: `Layered ${fxType} optics`,
      status: 'pending',
    });
  }

  if (ops.length === 0) {
    const lut = LUT_PRESETS.find((l) => l.id === 'apple-noir')!;
    ops.push(
      {
        op: 'subdivide_clips_by_rhythm',
        description: 'Balanced shot rhythm at ~2.1s',
        targetClipDurationSec: 2.1,
      },
      {
        op: 'set_clip_keyframes',
        description: 'Added smooth 106% ease-in-out framing pushes',
        alternatingOnly: true,
        keyframes: [
          { timeOffset: 0, property: 'scale', value: 1.0, easing: 'ease-in-out' },
          { timeOffset: 99, property: 'scale', value: 1.06, easing: 'ease-in-out' },
        ],
      },
      {
        op: 'set_color_grade',
        description: 'Applied Keynote Studio Noir grading',
        grade: lut.grade,
      },
      {
        op: 'generate_captions',
        description: 'Synced clean minimal subtitles',
        style: CAPTION_STYLE_PRESETS['minimal-apple'],
      }
    );
    steps.push(
      { id: 'f-1', label: 'Balanced shot rhythm', status: 'pending' },
      { id: 'f-2', label: 'Added smooth optical framing', status: 'pending' },
      { id: 'f-3', label: 'Applied Keynote Studio Noir grading', status: 'pending' },
      { id: 'f-4', label: 'Synced minimal subtitles', status: 'pending' }
    );
  }

  const joined = steps.map((s) => s.label).join(', ');
  return {
    id: `edl-dir-${Date.now()}`,
    title: prompt.length > 48 ? prompt.slice(0, 46) + '…' : prompt,
    reasoning: `${joined} on ${currentAspectRatio}.`,
    engine: 'local-neural',
    executionSteps: steps,
    operations: ops,
  };
}
