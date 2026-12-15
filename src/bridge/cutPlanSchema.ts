import type {
  CutCaptionPreset,
  CutPlan,
  CutPlanAnimation,
  CutPlanContext,
  CutPlanGeneratedImage,
  CutPlanIntro,
  CutPlanOverlay,
  CutPlanSegment,
  CutPlanStats,
  OverlayAnimIn,
  OverlayAnimOut,
  OverlayLayout,
} from './cutPlan.types.ts';

const LAYOUTS: OverlayLayout[] = [
  'fullscreen',
  'pip-top-right',
  'pip-top-left',
  'pip-bottom',
  'center-card',
  'banner-top',
  'badge-top-right',
];
const ANIM_IN: OverlayAnimIn[] = ['fade', 'slide-up', 'slide-left', 'zoom-in', 'pop', 'none'];
const ANIM_OUT: OverlayAnimOut[] = ['fade', 'slide-down', 'zoom-out', 'none'];
const CAPTION_PRESETS: CutCaptionPreset[] = ['tiktok-pop', 'gaming-bold', 'minimal-lower', 'editorial-clean'];
const GEN_STYLES: CutPlanGeneratedImage['style'][] = ['cinematic', 'editorial', 'graphic-card', 'diagram'];
const GEN_ASPECTS: CutPlanGeneratedImage['aspect'][] = ['16:9', '9:16', '1:1'];
const ANIM_TYPES: CutPlanAnimation['type'][] = ['zoom-in', 'zoom-out', 'pan-left', 'pan-right', 'shake', 'pulse'];
const INTRO_STYLES: CutPlanIntro['style'][] = ['vercel-minimal', 'kinetic-bold', 'editorial-slate'];

/** JSON schema handed to Gemini via response_format. */
export const CUT_PLAN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    transcript: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          text: { type: 'string' },
          words: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                w: { type: 'string' },
                start: { type: 'number' },
                end: { type: 'number' },
              },
              required: ['w', 'start', 'end'],
            },
          },
        },
        required: ['start', 'end', 'text'],
      },
    },
    keepSegments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          speed: { type: 'number' },
          reason: { type: 'string' },
        },
        required: ['start', 'end'],
      },
    },
    overlays: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          assetRef: { type: 'string' },
          start: { type: 'number' },
          end: { type: 'number' },
          layout: { type: 'string', enum: LAYOUTS },
          animationIn: { type: 'string', enum: ANIM_IN },
          animationOut: { type: 'string', enum: ANIM_OUT },
          kenBurns: { type: 'boolean' },
          reason: { type: 'string' },
        },
        required: ['assetRef', 'start', 'end', 'layout', 'animationIn', 'animationOut', 'reason'],
      },
    },
    generatedImages: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          ref: { type: 'string' },
          prompt: { type: 'string' },
          style: { type: 'string', enum: GEN_STYLES },
          aspect: { type: 'string', enum: GEN_ASPECTS },
          start: { type: 'number' },
          end: { type: 'number' },
          layout: { type: 'string', enum: LAYOUTS },
          animationIn: { type: 'string', enum: ANIM_IN },
          reason: { type: 'string' },
        },
        required: ['ref', 'prompt', 'start', 'end', 'layout', 'animationIn', 'reason'],
      },
    },
    intro: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        subtitle: { type: 'string' },
        duration: { type: 'number' },
        style: { type: 'string', enum: INTRO_STYLES },
      },
      required: ['title', 'duration'],
    },
    animations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          type: { type: 'string', enum: ANIM_TYPES },
          intensity: { type: 'number' },
        },
        required: ['start', 'end', 'type', 'intensity'],
      },
    },
    captions: {
      type: 'object',
      properties: {
        presetId: { type: 'string', enum: CAPTION_PRESETS },
        lines: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              start: { type: 'number' },
              end: { type: 'number' },
              text: { type: 'string' },
              emphasis: { type: 'array', items: { type: 'string' } },
            },
            required: ['start', 'end', 'text'],
          },
        },
      },
      required: ['presetId', 'lines'],
    },
    audio: {
      type: 'object',
      properties: {
        voiceGainDb: { type: 'number' },
        voiceClarity: { type: 'boolean' },
        musicRef: { type: 'string' },
        musicGainDb: { type: 'number' },
        duckUnderSpeech: { type: 'boolean' },
        duckDb: { type: 'number' },
        musicFadeIn: { type: 'number' },
        musicFadeOut: { type: 'number' },
        targetLufs: { type: 'number' },
      },
      required: ['voiceGainDb', 'voiceClarity', 'musicGainDb', 'duckUnderSpeech'],
    },
    zooms: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          scale: { type: 'number' },
        },
        required: ['start', 'end', 'scale'],
      },
    },
    coldOpenHook: {
      type: 'object',
      properties: {
        start: { type: 'number' },
        end: { type: 'number' },
      },
      required: ['start', 'end'],
    },
  },
  required: ['title', 'summary', 'transcript', 'keepSegments', 'overlays', 'captions', 'audio'],
} as const;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Accepts numbers, "12.4", "00:12.4", "1:02", "00:01:02.5". */
export function parseTimeValue(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : NaN;
  if (typeof v !== 'string') return NaN;
  const s = v.trim().replace(',', '.').replace(/s$/i, '');
  if (!s) return NaN;
  if (!s.includes(':')) return Number(s);
  const parts = s.split(':').map(Number);
  if (parts.some((p) => !Number.isFinite(p))) return NaN;
  return parts.reduce((acc, p) => acc * 60 + p, 0);
}

function num(v: unknown, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function pick<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** Sort, clamp and merge overlapping/adjacent ranges (never merging across differing speeds). */
export function normalizeSegments(
  segs: CutPlanSegment[],
  duration: number,
  mergeGap = 0.05,
  minLen = 0.12
): CutPlanSegment[] {
  const cleaned = segs
    .map((s) => ({
      start: clamp(s.start, 0, duration),
      end: clamp(s.end, 0, duration),
      speed: typeof s.speed === 'number' && Number.isFinite(s.speed) ? clamp(s.speed, 0.25, 4.0) : undefined,
      reason: s.reason,
    }))
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end - s.start >= minLen)
    .sort((a, b) => a.start - b.start);

  const out: CutPlanSegment[] = [];
  for (const s of cleaned) {
    const last = out[out.length - 1];
    const lastSpeed = last?.speed ?? 1;
    const curSpeed = s.speed ?? 1;
    if (last && s.start <= last.end + mergeGap && Math.abs(lastSpeed - curSpeed) < 0.03) {
      last.end = Math.max(last.end, s.end);
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

/** Map a source time to the output (post-cut, speed-adjusted) timeline. Returns null when removed. */
export function mapSourceToOutput(t: number, keep: CutPlanSegment[]): number | null {
  let acc = 0;
  for (const s of keep) {
    const spd = Math.max(0.25, Math.min(4.0, s.speed ?? 1));
    if (t < s.start) return null;
    if (t <= s.end) return acc + (t - s.start) / spd;
    acc += (s.end - s.start) / spd;
  }
  return null;
}

/** Like mapSourceToOutput, but snaps times inside removed gaps to the next kept segment. */
export function mapSourceToOutputSnap(t: number, keep: CutPlanSegment[]): number {
  let acc = 0;
  for (const s of keep) {
    const spd = Math.max(0.25, Math.min(4.0, s.speed ?? 1));
    if (t < s.start) return acc;
    if (t <= s.end) return acc + (t - s.start) / spd;
    acc += (s.end - s.start) / spd;
  }
  return acc;
}

export class CutPlanValidationError extends Error {}

/**
 * Validate + repair a raw Gemini/local response into a safe CutPlan.
 * Never trusts the model: clamps every number, drops unknown refs, merges compatible segments.
 */
export function validateCutPlan(raw: unknown, ctx: CutPlanContext): CutPlan {
  if (!raw || typeof raw !== 'object') {
    throw new CutPlanValidationError('Der Schnittplan war kein gültiges JSON-Objekt.');
  }
  const r = raw as Record<string, unknown>;
  const D = Math.max(0.5, ctx.mainDuration);

  // Transcript
  const transcript = (Array.isArray(r.transcript) ? r.transcript : [])
    .map((l: Record<string, unknown>) => {
      const start = clamp(parseTimeValue(l?.start), 0, D);
      const end = clamp(parseTimeValue(l?.end), 0, D);
      const words = (Array.isArray(l?.words) ? (l.words as Record<string, unknown>[]) : [])
        .map((w) => ({
          w: String(w?.w ?? '').trim(),
          start: clamp(parseTimeValue(w?.start), 0, D),
          end: clamp(parseTimeValue(w?.end), 0, D),
        }))
        .filter((w) => w.w && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start);
      return { start, end, text: String(l?.text ?? '').trim(), words: words.length ? words : undefined };
    })
    .filter((l) => l.text && Number.isFinite(l.start) && Number.isFinite(l.end) && l.end > l.start)
    .sort((a, b) => a.start - b.start);

  // Keep segments (pad speech when speed === 1)
  const PAD = 0.08;
  let keep = normalizeSegments(
    (Array.isArray(r.keepSegments) ? r.keepSegments : []).map((s: Record<string, unknown>) => {
      const speedVal = typeof s?.speed === 'number' && Number.isFinite(s.speed) ? clamp(s.speed, 0.25, 4.0) : undefined;
      const pad = speedVal && Math.abs(speedVal - 1) > 0.05 ? 0 : PAD;
      return {
        start: parseTimeValue(s?.start) - pad,
        end: parseTimeValue(s?.end) + pad,
        speed: speedVal,
        reason: typeof s?.reason === 'string' ? s.reason : undefined,
      };
    }),
    D
  );
  if (keep.length === 0) {
    keep = [{ start: 0, end: D, reason: 'Durchgehender Take' }];
  }

  // Generated Images (max 4, validated alongside overlays)
  const generatedImages: CutPlanGeneratedImage[] = (Array.isArray(r.generatedImages) ? r.generatedImages : [])
    .slice(0, 4)
    .map((g: Record<string, unknown>, idx: number) => {
      const start = clamp(parseTimeValue(g?.start), 0, D - 0.4);
      let end = clamp(parseTimeValue(g?.end), start + 0.5, D);
      if (!Number.isFinite(end) || end - start < 0.5) end = clamp(start + 2.4, 0, D);
      const ref = String(g?.ref ?? `gen_img_${idx + 1}`).trim() || `gen_img_${idx + 1}`;
      return {
        ref,
        prompt: String(g?.prompt ?? '').trim() || 'Clean Apple hardware studio visual',
        style: pick(g?.style, GEN_STYLES, 'editorial'),
        aspect: pick(g?.aspect, GEN_ASPECTS, '16:9'),
        start: Number.isFinite(start) ? start : 0.4,
        end,
        layout: pick(g?.layout, LAYOUTS, 'center-card'),
        animationIn: pick(g?.animationIn, ANIM_IN, 'pop'),
        reason: String(g?.reason ?? '').trim() || 'Generierte Bildeinblendung',
      };
    })
    .filter((g) => g.end - g.start >= 0.4 && Boolean(g.prompt));

  const genRefSet = new Set(generatedImages.map((g) => g.ref));

  // Overlays (can target uploaded overlay assets OR materialized generatedImages)
  const refSet = new Map(ctx.refs.map((x) => [x.ref, x]));
  const overlays: CutPlanOverlay[] = (Array.isArray(r.overlays) ? r.overlays : [])
    .map((o: Record<string, unknown>) => {
      const ref = String(o?.assetRef ?? '').trim();
      const start = clamp(parseTimeValue(o?.start), 0, D);
      let end = clamp(parseTimeValue(o?.end), 0, D);
      if (Number.isFinite(start) && (!Number.isFinite(end) || end - start < 0.4)) {
        end = clamp(start + 2.5, 0, D);
      }
      return {
        assetRef: ref,
        start,
        end,
        layout: pick(o?.layout, LAYOUTS, 'pip-top-right'),
        animationIn: pick(o?.animationIn, ANIM_IN, 'fade'),
        animationOut: pick(o?.animationOut, ANIM_OUT, 'fade'),
        kenBurns: Boolean(o?.kenBurns),
        reason: String(o?.reason ?? '').trim() || 'Passend zum Gesagten',
      };
    })
    .filter((o) => {
      const ref = refSet.get(o.assetRef);
      const validTarget = (ref && ref.role === 'overlay') || genRefSet.has(o.assetRef);
      return (
        validTarget &&
        Number.isFinite(o.start) &&
        Number.isFinite(o.end) &&
        o.end - o.start >= 0.4
      );
    })
    .sort((a, b) => a.start - b.start);

  // Intro
  let intro: CutPlanIntro | undefined;
  if (r.intro && typeof r.intro === 'object') {
    const ir = r.intro as Record<string, unknown>;
    const title = String(ir.title ?? '').trim();
    if (title) {
      intro = {
        title: title.slice(0, 80),
        subtitle: typeof ir.subtitle === 'string' && ir.subtitle.trim() ? ir.subtitle.trim().slice(0, 120) : undefined,
        duration: clamp(num(ir.duration, 2.2), 1.2, 5.0),
        style: pick(ir.style, INTRO_STYLES, 'vercel-minimal'),
      };
    }
  }

  // Animations
  const animations: CutPlanAnimation[] = (Array.isArray(r.animations) ? r.animations : [])
    .slice(0, 16)
    .map((a: Record<string, unknown>) => {
      const start = clamp(parseTimeValue(a?.start), 0, D);
      const end = clamp(parseTimeValue(a?.end), start + 0.35, D);
      return {
        start,
        end,
        type: pick(a?.type, ANIM_TYPES, 'zoom-in'),
        intensity: clamp(num(a?.intensity, 0.65), 0.1, 1.0),
      };
    })
    .filter((a) => Number.isFinite(a.start) && Number.isFinite(a.end) && a.end - a.start >= 0.35);

  // Captions
  const capRaw = (r.captions && typeof r.captions === 'object' ? r.captions : {}) as Record<string, unknown>;
  let lines = (Array.isArray(capRaw.lines) ? (capRaw.lines as Record<string, unknown>[]) : [])
    .map((l) => ({
      start: clamp(parseTimeValue(l?.start), 0, D),
      end: clamp(parseTimeValue(l?.end), 0, D),
      text: String(l?.text ?? '').trim(),
      emphasis: Array.isArray(l?.emphasis) ? (l.emphasis as unknown[]).map(String).slice(0, 4) : undefined,
    }))
    .filter((l) => l.text && Number.isFinite(l.start) && Number.isFinite(l.end) && l.end > l.start)
    .sort((a, b) => a.start - b.start);
  if (lines.length === 0 && transcript.length > 0) {
    lines = transcript.map((t) => ({ start: t.start, end: t.end, text: t.text, emphasis: undefined }));
  }

  // Audio
  const a = (r.audio && typeof r.audio === 'object' ? r.audio : {}) as Record<string, unknown>;
  const musicRefCandidate = typeof a.musicRef === 'string' ? a.musicRef : undefined;
  const musicRef =
    musicRefCandidate && refSet.get(musicRefCandidate)?.role === 'music'
      ? musicRefCandidate
      : ctx.refs.find((x) => x.role === 'music')?.ref;

  const audio = {
    voiceGainDb: clamp(num(a.voiceGainDb, 2), -6, 9),
    voiceClarity: a.voiceClarity !== false,
    musicRef,
    musicGainDb: clamp(num(a.musicGainDb, -16), -32, 0),
    duckUnderSpeech: a.duckUnderSpeech !== false,
    duckDb: clamp(num(a.duckDb, -11), -22, -2),
    musicFadeIn: clamp(num(a.musicFadeIn, 1.0), 0, 5),
    musicFadeOut: clamp(num(a.musicFadeOut, 1.8), 0, 6),
    targetLufs: clamp(num(a.targetLufs, -14), -20, -9),
  };

  // Zooms
  const zooms = (Array.isArray(r.zooms) ? r.zooms : [])
    .map((z: Record<string, unknown>) => ({
      start: clamp(parseTimeValue(z?.start), 0, D),
      end: clamp(parseTimeValue(z?.end), 0, D),
      scale: clamp(num(z?.scale, 1.12), 1.02, 1.35),
    }))
    .filter((z) => Number.isFinite(z.start) && Number.isFinite(z.end) && z.end - z.start >= 0.4);

  return {
    title: String(r.title ?? 'Vela Cut Plan').trim() || 'Vela Cut Plan',
    summary: String(r.summary ?? 'Schnittplan bereit.').trim(),
    transcript,
    keepSegments: keep,
    overlays,
    generatedImages: generatedImages.length > 0 ? generatedImages : undefined,
    intro,
    animations: animations.length > 0 ? animations : undefined,
    captions: {
      presetId: pick(capRaw.presetId, CAPTION_PRESETS, 'tiktok-pop'),
      lines,
    },
    audio,
    zooms,
  };
}

export function extractJsonObject(text: string): unknown {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const first = cleaned.indexOf('{');
    const last = cleaned.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(cleaned.slice(first, last + 1));
    }
    throw new CutPlanValidationError('Die Antwort enthielt kein gültiges Schnittplan-JSON.');
  }
}

export function computeCutPlanStats(plan: CutPlan, originalDuration: number): CutPlanStats {
  const finalDuration = Number(
    plan.keepSegments
      .reduce((acc, s) => acc + (s.end - s.start) / Math.max(0.25, Math.min(4.0, s.speed ?? 1)), 0)
      .toFixed(2)
  );
  const keptSource = plan.keepSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
  const removedSeconds = Number(Math.max(0, originalDuration - keptSource).toFixed(2));
  const totalOverlays = plan.overlays.length + (plan.intro ? 1 : 0);
  return {
    removedSeconds,
    cutCount: plan.keepSegments.length,
    overlayCount: totalOverlays,
    captionLines: plan.captions.lines.length,
    finalDuration,
  };
}
