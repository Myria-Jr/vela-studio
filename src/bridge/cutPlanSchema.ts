import type {
  CutCaptionPreset,
  CutPlan,
  CutPlanContext,
  CutPlanOverlay,
  CutPlanSegment,
  CutPlanStats,
  OverlayAnimIn,
  OverlayAnimOut,
  OverlayLayout,
} from './cutPlan.types.ts';

const LAYOUTS: OverlayLayout[] = ['fullscreen', 'pip-top-right', 'pip-top-left', 'pip-bottom', 'center-card'];
const ANIM_IN: OverlayAnimIn[] = ['fade', 'slide-up', 'slide-left', 'zoom-in', 'pop', 'none'];
const ANIM_OUT: OverlayAnimOut[] = ['fade', 'slide-down', 'zoom-out', 'none'];
const CAPTION_PRESETS: CutCaptionPreset[] = ['tiktok-pop', 'gaming-bold', 'minimal-lower', 'editorial-clean'];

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

/** Sort, clamp and merge overlapping/adjacent ranges. */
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
      reason: s.reason,
    }))
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end) && s.end - s.start >= minLen)
    .sort((a, b) => a.start - b.start);

  const out: CutPlanSegment[] = [];
  for (const s of cleaned) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end + mergeGap) {
      last.end = Math.max(last.end, s.end);
    } else {
      out.push({ ...s });
    }
  }
  return out;
}

/** Map a source time to the output (post-cut) timeline. Returns null when inside a removed range. */
export function mapSourceToOutput(t: number, keep: CutPlanSegment[]): number | null {
  let acc = 0;
  for (const s of keep) {
    if (t < s.start) return null;
    if (t <= s.end) return acc + (t - s.start);
    acc += s.end - s.start;
  }
  return null;
}

/** Like mapSourceToOutput, but snaps times that fall inside a removed gap to the next kept segment. */
export function mapSourceToOutputSnap(t: number, keep: CutPlanSegment[]): number {
  let acc = 0;
  for (const s of keep) {
    if (t < s.start) return acc;
    if (t <= s.end) return acc + (t - s.start);
    acc += s.end - s.start;
  }
  return acc;
}

export class CutPlanValidationError extends Error {}

/**
 * Validate + repair a raw Gemini response into a safe CutPlan.
 * Never trusts the model: clamps every number, drops unknown refs, merges segments.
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

  // Keep segments (pad speech by ~100ms so words are never clipped)
  const PAD = 0.1;
  let keep = normalizeSegments(
    (Array.isArray(r.keepSegments) ? r.keepSegments : []).map((s: Record<string, unknown>) => ({
      start: parseTimeValue(s?.start) - PAD,
      end: parseTimeValue(s?.end) + PAD,
      reason: typeof s?.reason === 'string' ? s.reason : undefined,
    })),
    D
  );
  if (keep.length === 0) {
    keep = [{ start: 0, end: D, reason: 'Kein Schnitt nötig' }];
  }

  // Overlays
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
      return (
        ref &&
        ref.role === 'overlay' &&
        Number.isFinite(o.start) &&
        Number.isFinite(o.end) &&
        o.end - o.start >= 0.4
      );
    })
    .sort((a, b) => a.start - b.start);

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
    voiceClarity: a.voiceClarity === undefined ? true : Boolean(a.voiceClarity),
    musicRef,
    musicGainDb: clamp(num(a.musicGainDb, -16), -30, 0),
    duckUnderSpeech: a.duckUnderSpeech === undefined ? true : Boolean(a.duckUnderSpeech),
    duckDb: clamp(num(a.duckDb, -10), -24, 0),
    musicFadeIn: clamp(num(a.musicFadeIn, 1.2), 0, 6),
    musicFadeOut: clamp(num(a.musicFadeOut, 2), 0, 8),
    targetLufs: clamp(num(a.targetLufs, -14), -23, -9),
  };

  const zooms = (Array.isArray(r.zooms) ? (r.zooms as Record<string, unknown>[]) : [])
    .map((z) => ({
      start: clamp(parseTimeValue(z?.start), 0, D),
      end: clamp(parseTimeValue(z?.end), 0, D),
      scale: clamp(num(z?.scale, 1.1), 1, 1.35),
    }))
    .filter((z) => Number.isFinite(z.start) && Number.isFinite(z.end) && z.end - z.start >= 0.3)
    .slice(0, 40);

  let coldOpenHook: { start: number; end: number } | undefined;
  if (r.coldOpenHook && typeof r.coldOpenHook === 'object') {
    const h = r.coldOpenHook as Record<string, unknown>;
    const hs = clamp(parseTimeValue(h.start), 0, D);
    const he = clamp(parseTimeValue(h.end), 0, D);
    if (Number.isFinite(hs) && Number.isFinite(he) && he - hs >= 0.8 && he - hs <= 4.5) {
      coldOpenHook = { start: hs, end: he };
    }
  }

  let autoColorGrade: { exposure: number; contrast: number; shadows: number; saturation: number } | undefined;
  if (r.autoColorGrade && typeof r.autoColorGrade === 'object') {
    const cg = r.autoColorGrade as Record<string, unknown>;
    autoColorGrade = {
      exposure: clamp(num(cg.exposure, 0), -40, 40),
      contrast: clamp(num(cg.contrast, 10), -20, 40),
      shadows: clamp(num(cg.shadows, 6), -20, 40),
      saturation: clamp(num(cg.saturation, 6), -40, 40),
    };
  }

  return {
    title: String(r.title ?? '').trim().slice(0, 80) || 'Schnittplan',
    summary: String(r.summary ?? '').trim().slice(0, 600) || 'Schnittplan erstellt.',
    transcript,
    keepSegments: keep,
    overlays,
    captions: {
      presetId: pick(capRaw.presetId, CAPTION_PRESETS, 'tiktok-pop'),
      lines,
    },
    audio,
    zooms,
    coldOpenHook,
    autoColorGrade,
  };
}

export function computeCutPlanStats(plan: CutPlan, mainDuration: number): CutPlanStats {
  const kept = plan.keepSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
  return {
    removedSeconds: Math.max(0, mainDuration - kept),
    cutCount: Math.max(0, plan.keepSegments.length - 1),
    overlayCount: plan.overlays.length,
    captionLines: plan.captions.lines.length,
    finalDuration: kept,
  };
}

/** Extract the first JSON object from a model text response (handles ```json fences). */
export function extractJsonObject(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const fenced = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) {
      try {
        return JSON.parse(fenced[1]);
      } catch {
        /* fall through */
      }
    }
    const first = t.indexOf('{');
    const last = t.lastIndexOf('}');
    if (first >= 0 && last > first) {
      return JSON.parse(t.slice(first, last + 1));
    }
    throw new CutPlanValidationError('Gemini hat kein lesbares JSON geliefert.');
  }
}
