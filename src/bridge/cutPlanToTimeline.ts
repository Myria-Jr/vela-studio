import { CAPTION_STYLE_PRESETS, DEFAULT_COLOR_GRADE } from '../constants/presets.ts';
import type { CaptionStyle, CaptionWord, Keyframe, MediaAsset, TimelineClip, TimelineTrack } from '../types/editor.ts';
import type { BridgeAssetRef, CutCaptionPreset, CutPlan, CutPlanSegment } from './cutPlan.types.ts';
import { computeCutPlanStats, mapSourceToOutputSnap } from './cutPlanSchema.ts';
import { DEFAULT_ANIM_DURATION } from './overlayGeometry.ts';

export const CAPTION_PRESET_MAP: Record<CutCaptionPreset, string> = {
  'tiktok-pop': 'tiktok-storyteller',
  'gaming-bold': 'gaming-news',
  'minimal-lower': 'clean-vlog',
  'editorial-clean': 'viral-shorts',
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

const r3 = (n: number) => Number(n.toFixed(3));

export const dbToLinear = (db: number) => Math.pow(10, db / 20);

function baseClip(partial: Partial<TimelineClip> & Pick<TimelineClip, 'trackId' | 'type' | 'name'>): TimelineClip {
  return {
    id: uid('clip'),
    startTime: 0,
    duration: 1,
    sourceIn: 0,
    sourceOut: 1,
    transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
    keyframes: [],
    speedCurve: { presetId: 'normal', points: [{ t: 0, v: 1 }, { t: 1, v: 1 }] },
    freezeFrameAt: null,
    colorGrade: { ...DEFAULT_COLOR_GRADE },
    transitionIn: 'none',
    transitionDuration: 0,
    volume: 1,
    muted: false,
    fadeIn: 0,
    fadeOut: 0,
    aiOrigin: 'cut-bridge',
    ...partial,
  };
}

/** Eased punch-in keyframes for zooms and explicit CutPlanAnimations intersecting a segment. */
function animationKeyframesForSegment(plan: CutPlan, seg: CutPlanSegment): Keyframe[] {
  const spd = Math.max(0.25, Math.min(4.0, seg.speed ?? 1));
  const kfs: Keyframe[] = [];

  for (const z of plan.zooms) {
    const a = Math.max(seg.start, z.start);
    const b = Math.min(seg.end, z.end);
    if (b - a < 0.3) continue;
    const t0 = (a - seg.start) / spd;
    const t1 = (b - seg.start) / spd;
    const ramp = Math.min(0.42, (t1 - t0) / 3);
    kfs.push(
      { id: uid('kf'), timeOffset: r3(t0), property: 'scale', value: 1, easing: 'ease-in-out' },
      { id: uid('kf'), timeOffset: r3(t0 + ramp), property: 'scale', value: z.scale, easing: 'ease-in-out' },
      { id: uid('kf'), timeOffset: r3(t1 - ramp), property: 'scale', value: z.scale, easing: 'ease-in-out' },
      { id: uid('kf'), timeOffset: r3(t1), property: 'scale', value: 1, easing: 'ease-in-out' }
    );
  }

  for (const anim of plan.animations || []) {
    const a = Math.max(seg.start, anim.start);
    const b = Math.min(seg.end, anim.end);
    if (b - a < 0.3) continue;
    const t0 = (a - seg.start) / spd;
    const t1 = (b - seg.start) / spd;
    const tMid = (t0 + t1) / 2;
    const intensity = Math.max(0.15, Math.min(1.0, anim.intensity));

    if (anim.type === 'zoom-in' || anim.type === 'pulse') {
      const peakScale = 1 + 0.16 * intensity;
      kfs.push(
        { id: uid('kf'), timeOffset: r3(t0), property: 'scale', value: 1, easing: 'ease-out' },
        { id: uid('kf'), timeOffset: r3(tMid), property: 'scale', value: r3(peakScale), easing: 'apple-spring' },
        { id: uid('kf'), timeOffset: r3(t1), property: 'scale', value: 1, easing: 'ease-in-out' }
      );
    } else if (anim.type === 'zoom-out') {
      const peakScale = 1 + 0.18 * intensity;
      kfs.push(
        { id: uid('kf'), timeOffset: r3(t0), property: 'scale', value: r3(peakScale), easing: 'ease-out' },
        { id: uid('kf'), timeOffset: r3(t1), property: 'scale', value: 1, easing: 'ease-in-out' }
      );
    } else if (anim.type === 'pan-left' || anim.type === 'pan-right') {
      const deltaX = (anim.type === 'pan-left' ? -36 : 36) * intensity;
      kfs.push(
        { id: uid('kf'), timeOffset: r3(t0), property: 'scale', value: 1.08, easing: 'ease-in-out' },
        { id: uid('kf'), timeOffset: r3(t0), property: 'x', value: 0, easing: 'ease-in-out' },
        { id: uid('kf'), timeOffset: r3(tMid), property: 'x', value: Math.round(deltaX), easing: 'ease-in-out' },
        { id: uid('kf'), timeOffset: r3(t1), property: 'x', value: 0, easing: 'ease-in-out' },
        { id: uid('kf'), timeOffset: r3(t1), property: 'scale', value: 1, easing: 'ease-in-out' }
      );
    } else if (anim.type === 'shake') {
      const amp = Math.round(14 * intensity);
      const q1 = t0 + (t1 - t0) * 0.25;
      const q2 = t0 + (t1 - t0) * 0.5;
      const q3 = t0 + (t1 - t0) * 0.75;
      kfs.push(
        { id: uid('kf'), timeOffset: r3(t0), property: 'x', value: 0, easing: 'linear' },
        { id: uid('kf'), timeOffset: r3(q1), property: 'x', value: -amp, easing: 'linear' },
        { id: uid('kf'), timeOffset: r3(q2), property: 'x', value: amp, easing: 'linear' },
        { id: uid('kf'), timeOffset: r3(q3), property: 'x', value: -amp * 0.5, easing: 'linear' },
        { id: uid('kf'), timeOffset: r3(t1), property: 'x', value: 0, easing: 'linear' }
      );
    }
  }

  return kfs.sort((x, y) => x.timeOffset - y.timeOffset);
}

export interface CutPlanApplyInput {
  plan: CutPlan;
  prevTracks: TimelineTrack[];
  assets: MediaAsset[];
  mainAssetId: string;
  refs: BridgeAssetRef[];
  introAssetId?: string;
}

export function cutPlanToTracks({
  plan,
  prevTracks,
  assets,
  mainAssetId,
  refs,
  introAssetId,
}: CutPlanApplyInput): {
  tracks: TimelineTrack[];
  finalDuration: number;
} {
  const mainAsset = assets.find((a) => a.id === mainAssetId);
  const mainDuration = mainAsset?.duration ?? 0;
  const keep = plan.keepSegments;
  const stats = computeCutPlanStats(plan, mainDuration);
  const refMap = new Map(refs.map((r) => [r.ref, r]));

  const prevMain = prevTracks.find((t) => t.type === 'video-main')?.clips[0];
  const baseGrade =
    prevMain && prevMain.assetId === mainAssetId ? { ...prevMain.colorGrade } : { ...DEFAULT_COLOR_GRADE };
  const grade = plan.autoColorGrade
    ? {
        ...baseGrade,
        exposure: Math.round((baseGrade.exposure + plan.autoColorGrade.exposure) / 2),
        contrast: Math.max(baseGrade.contrast, plan.autoColorGrade.contrast),
        shadows: Math.max(baseGrade.shadows, plan.autoColorGrade.shadows),
        saturation: Math.max(baseGrade.saturation, plan.autoColorGrade.saturation),
      }
    : baseGrade;
  const reframeTransform = prevMain && prevMain.assetId === mainAssetId ? { ...prevMain.transform } : undefined;
  const voiceVolume = Math.min(1.6, 0.9 * dbToLinear(plan.audio.voiceGainDb));

  // 1) Primary track — speed-aware segments
  let cursor = 0;
  const mainClips: TimelineClip[] = keep.map((seg, i) => {
    const srcDur = seg.end - seg.start;
    const spd = Math.max(0.25, Math.min(4.0, seg.speed ?? 1));
    const outDur = r3(Math.max(0.15, srcDur / spd));
    const speedPreset =
      spd >= 1.75 ? 'montage-burst' : spd <= 0.65 ? 'bullet-time' : 'normal';

    const clip = baseClip({
      trackId: 'track-video-main',
      type: 'video-main',
      name: `${(mainAsset?.name || 'Clip').replace(/\.[^.]+$/, '')} · ${i + 1}${Math.abs(spd - 1) > 0.05 ? ` (${spd}x)` : ''}`,
      assetId: mainAssetId,
      startTime: r3(cursor),
      duration: outDur,
      sourceIn: r3(seg.start),
      sourceOut: r3(seg.end),
      transform: reframeTransform || { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
      keyframes: animationKeyframesForSegment(plan, seg),
      speedCurve: {
        presetId: speedPreset,
        points: [
          { t: 0, v: spd },
          { t: 1, v: spd },
        ],
      },
      colorGrade: { ...grade },
      volume: voiceVolume,
      gainDb: plan.audio.voiceGainDb,
      role: 'voice',
      fadeIn: i === 0 ? 0 : 0.02,
      fadeOut: i === keep.length - 1 ? 0 : 0.02,
      planReason: seg.reason,
    });
    cursor += outDur;
    return clip;
  });

  // 2) Overlay track — Intro card + Multi-Image / Generated Visuals with animation
  const overlayClips: TimelineClip[] = [];

  if (plan.intro && introAssetId) {
    const introDur = r3(Math.min(plan.intro.duration, Math.max(1.2, stats.finalDuration * 0.45)));
    overlayClips.push(
      baseClip({
        trackId: 'track-video-overlay',
        type: 'video-overlay',
        name: `Intro · ${plan.intro.title}`,
        assetId: introAssetId,
        startTime: 0,
        duration: introDur,
        sourceIn: 0,
        sourceOut: introDur,
        transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
        muted: true,
        volume: 0,
        overlayLayout: 'fullscreen',
        animationIn: 'fade',
        animationOut: 'fade',
        animationDuration: 0.35,
        kenBurns: true,
        planReason: `Intro (${plan.intro.style})`,
      })
    );
  }

  for (const ov of plan.overlays) {
    const ref = refMap.get(ov.assetRef);
    if (!ref) continue;
    const asset = assets.find((a) => a.id === ref.assetId);
    if (!asset) continue;
    let start = mapSourceToOutputSnap(ov.start, keep);
    if (plan.intro && start < Math.min(plan.intro.duration, stats.finalDuration * 0.4)) {
      start = Math.min(stats.finalDuration - 0.8, plan.intro.duration);
    }
    const end = mapSourceToOutputSnap(ov.end, keep);
    let dur = end - start;
    if (dur < 0.5) dur = Math.min(2.6, Math.max(0.8, stats.finalDuration - start));
    if (dur < 0.4) continue;
    if (asset.kind === 'video') dur = Math.min(dur, asset.duration);

    overlayClips.push(
      baseClip({
        trackId: 'track-video-overlay',
        type: 'video-overlay',
        name: asset.name.replace(/\.[^.]+$/, ''),
        assetId: asset.id,
        startTime: r3(start),
        duration: r3(dur),
        sourceIn: 0,
        sourceOut: r3(asset.kind === 'video' ? Math.min(asset.duration, dur) : dur),
        transform: {
          scale: 1,
          x: 0,
          y: 0,
          rotation: 0,
          opacity: 1,
          borderRadius: ov.layout === 'fullscreen' ? 0 : 18,
        },
        muted: true,
        volume: 0,
        overlayLayout: ov.layout,
        animationIn: ov.animationIn,
        animationOut: ov.animationOut,
        animationDuration: DEFAULT_ANIM_DURATION,
        kenBurns: ov.kenBurns,
        planReason: ov.reason,
      })
    );
  }

  overlayClips.sort((a, b) => a.startTime - b.startTime);
  for (let i = 0; i < overlayClips.length - 1; i++) {
    const a = overlayClips[i];
    const b = overlayClips[i + 1];
    if (a.startTime + a.duration > b.startTime) {
      const trimmed = b.startTime - a.startTime;
      if (trimmed >= 0.4) {
        a.duration = r3(trimmed);
        a.sourceOut = r3(a.sourceIn + a.duration);
      } else {
        b.startTime = r3(a.startTime + Math.min(a.duration, 1.4));
      }
    }
  }
  const safeOverlays = overlayClips.filter(
    (c, i, arr) =>
      c.startTime < stats.finalDuration - 0.25 &&
      (i === 0 || c.startTime >= arr[i - 1].startTime + arr[i - 1].duration - 0.01)
  );

  // 3) Captions — word timings mapped through cut & segment speeds
  const styleKey = CAPTION_PRESET_MAP[plan.captions.presetId] || 'tiktok-storyteller';
  const style: CaptionStyle = { ...(CAPTION_STYLE_PRESETS[styleKey] || CAPTION_STYLE_PRESETS['hormozi-pop']) };
  if (plan.captions.highlightColor) {
    style.activeWordColor = plan.captions.highlightColor;
  }
  const allWords = plan.transcript.flatMap((l) => l.words || []);
  const captionClips: TimelineClip[] = [];
  for (const line of plan.captions.lines) {
    const tlStart = mapSourceToOutputSnap(line.start, keep);
    const tlEnd = mapSourceToOutputSnap(line.end, keep);
    const dur = tlEnd - tlStart;
    if (dur < 0.18) continue;

    let words: CaptionWord[] = allWords
      .filter((w) => (w.start + w.end) / 2 >= line.start - 0.05 && (w.start + w.end) / 2 <= line.end + 0.05)
      .map((w) => ({
        word: w.w,
        startOffset: r3(Math.max(0, mapSourceToOutputSnap(w.start, keep) - tlStart)),
        endOffset: r3(Math.min(dur, Math.max(0.06, mapSourceToOutputSnap(w.end, keep) - tlStart))),
      }))
      .filter((w) => w.endOffset > w.startOffset);

    const tokens = line.text.split(/\s+/).filter(Boolean);
    if (words.length === 0 || Math.abs(words.length - tokens.length) > Math.max(2, tokens.length * 0.4)) {
      const step = dur / Math.max(1, tokens.length);
      words = tokens.map((t, i) => ({ word: t, startOffset: r3(i * step), endOffset: r3((i + 1) * step) }));
    }

    captionClips.push(
      baseClip({
        trackId: 'track-captions',
        type: 'captions',
        name: line.text,
        startTime: r3(tlStart),
        duration: r3(dur),
        sourceIn: 0,
        sourceOut: r3(dur),
        volume: 0,
        muted: true,
        captionText: line.text,
        captionWords: words,
        captionStyle: { ...style },
      })
    );
  }

  // 4) Audio — music bed with ducking + fades
  const prevAudio = prevTracks.find((t) => t.type === 'audio-sfx')?.clips || [];
  const keptAudio = prevAudio.filter((c) => c.aiOrigin !== 'cut-bridge' && c.role !== 'music');
  const audioClips: TimelineClip[] = [...keptAudio];
  const musicRef = plan.audio.musicRef ? refMap.get(plan.audio.musicRef) : undefined;
  const musicAsset = musicRef ? assets.find((a) => a.id === musicRef.assetId) : undefined;
  if (musicAsset && stats.finalDuration > 0.5) {
    const dur = Math.min(stats.finalDuration, musicAsset.duration);
    audioClips.push(
      baseClip({
        trackId: 'track-audio-sfx',
        type: 'audio-sfx',
        name: musicAsset.name.replace(/\.[^.]+$/, ''),
        assetId: musicAsset.id,
        startTime: 0,
        duration: r3(dur),
        sourceIn: 0,
        sourceOut: r3(dur),
        volume: Math.min(1, dbToLinear(plan.audio.musicGainDb)),
        gainDb: plan.audio.musicGainDb,
        role: 'music',
        fadeIn: plan.audio.musicFadeIn,
        fadeOut: Math.min(plan.audio.musicFadeOut, dur / 3),
        duckUnderSpeech: plan.audio.duckUnderSpeech,
      })
    );
  }

  const tracks = prevTracks.map((t) => {
    if (t.type === 'video-main') return { ...t, clips: mainClips };
    if (t.type === 'video-overlay') return { ...t, clips: safeOverlays };
    if (t.type === 'captions') return { ...t, clips: captionClips };
    if (t.type === 'audio-sfx') return { ...t, clips: audioClips };
    if (t.type === 'fx') return { ...t, clips: [] };
    return t;
  });

  return { tracks, finalDuration: r3(cursor) };
}
