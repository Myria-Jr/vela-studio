import type {
  BridgeAssetRef,
  CutPlanAnimation,
  CutPlanGeneratedImage,
  CutPlanIntro,
  CutPlanSegment,
  CutPlanTranscriptLine,
  OverlayAnimIn,
  OverlayLayout,
} from './cutPlan.types.ts';

export interface SpeedDirective {
  start: number;
  end: number;
  speed: number;
  reason: string;
}

export interface RemoveDirective {
  start: number;
  end: number;
}

export interface OverlayPlacementDirective {
  assetRef: string;
  start: number;
  end: number;
  layout: OverlayLayout;
  animationIn: OverlayAnimIn;
  reason: string;
}

export interface ParsedPromptDirectives {
  speedRanges: SpeedDirective[];
  removeRanges: RemoveDirective[];
  intro?: CutPlanIntro;
  animations: CutPlanAnimation[];
  overlayPlacements: OverlayPlacementDirective[];
  generatedImages: CutPlanGeneratedImage[];
  explicitTranscript?: CutPlanTranscriptLine[];
}

function parseClockOrSec(val: string): number {
  const clean = val.trim().replace(',', '.');
  if (clean.includes(':')) {
    const [m, s] = clean.split(':').map(Number);
    if (Number.isFinite(m) && Number.isFinite(s)) return m * 60 + s;
  }
  const n = Number(clean);
  return Number.isFinite(n) ? n : NaN;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function findTranscriptAnchor(
  query: string,
  transcript: CutPlanTranscriptLine[],
  duration: number
): { start: number; end: number; matchedText?: string } | null {
  if (!query || transcript.length === 0) return null;
  const words = query
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  if (words.length === 0) return null;

  let bestScore = 0;
  let bestLine: CutPlanTranscriptLine | null = null;
  for (const line of transcript) {
    const low = line.text.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (low.includes(w)) score += w.length;
    }
    if (score > bestScore) {
      bestScore = score;
      bestLine = line;
    }
  }
  if (!bestLine || bestScore === 0) return null;
  return {
    start: clamp(bestLine.start, 0.1, Math.max(0.5, duration - 1.2)),
    end: clamp(Math.max(bestLine.end, bestLine.start + 2.2), 0.5, duration),
    matchedText: bestLine.text,
  };
}

/**
 * Deterministic natural-language multi-directive parser (DE & EN).
 * Extracts exact timestamps, 2x speed segments, trims, intros, animations,
 * multi-image placement anchors, and AI image generation instructions.
 */
export function parsePromptDirectives(
  prompt: string,
  duration: number,
  refs: BridgeAssetRef[],
  transcript: CutPlanTranscriptLine[]
): ParsedPromptDirectives {
  const D = Math.max(1, duration);
  const p = prompt.trim();
  const low = p.toLowerCase();

  // 1) Explicit Speed Ranges (e.g. "von 0:04 bis 0:08 2x speed", "ab 5s 2x", "zwischen 2 und 6 sekunden doppelt so schnell", "zeitlupe")
  const speedRanges: SpeedDirective[] = [];
  const timeToken = '(\\d+:\\d{1,2}|\\d+(?:[.,]\\d+)?)\\s*(?:s|sec|sek|sekunden|seconds)?';

  const rangeSpeedRx = new RegExp(
    `(?:von|zwischen|from|at|ab)\\s*${timeToken}\\s*(?:bis|und|to|-|–)\\s*${timeToken}[^\\n.,;]*?(\\d+(?:[.,]\\d+)?)\\s*(?:x|fach|×)\\s*(?:speed|tempo|geschwindigkeit|schneller)?`,
    'gi'
  );
  for (const m of p.matchAll(rangeSpeedRx)) {
    const a = parseClockOrSec(m[1]);
    const b = parseClockOrSec(m[2]);
    const spd = clamp(Number(m[3].replace(',', '.')), 0.25, 4.0);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a + 0.15) {
      speedRanges.push({
        start: clamp(a, 0, D),
        end: clamp(b, 0, D),
        speed: spd,
        reason: `${spd}x Speed (${a.toFixed(1)}s–${b.toFixed(1)}s)`,
      });
    }
  }

  // Fallback: "ab 5s 2x speed" or "bei sekunde 4 2x speed" (3s burst)
  if (speedRanges.length === 0) {
    const singleSpeedRx = new RegExp(
      `(?:ab|bei|at|from)\\s*(?:sekunde\\s*|sec\\s*|second\\s*)?${timeToken}[^\\n.,;]*?(?:(\\d+(?:[.,]\\d+)?)\\s*(?:x|fach|×)|doppelt|zeitlupe|slow[-\\s]?mo)`,
      'gi'
    );
    for (const m of p.matchAll(singleSpeedRx)) {
      const a = parseClockOrSec(m[1]);
      if (!Number.isFinite(a) || a >= D - 0.3) continue;
      let spd = m[2] ? Number(m[2].replace(',', '.')) : 2.0;
      if (/zeitlupe|slow/i.test(m[0]) && !m[2]) spd = 0.5;
      if (/doppelt/i.test(m[0]) && !m[2]) spd = 2.0;
      spd = clamp(spd, 0.25, 4.0);
      const end = clamp(a + 3.0, a + 0.5, D);
      speedRanges.push({
        start: clamp(a, 0, D),
        end,
        speed: spd,
        reason: `${spd}x Speed ab ${a.toFixed(1)}s`,
      });
    }
  }

  // Global speed fallback: "2x speed" / "doppelt so schnell" without timestamp -> first active middle slice or explicit request
  if (speedRanges.length === 0) {
    const globalMatch = low.match(/\b(\d+(?:[.,]\d+)?)\s*(?:x|fach|×)\s*(?:speed|tempo|geschwindigkeit|schnell)?\b/);
    if (globalMatch) {
      const spd = clamp(Number(globalMatch[1].replace(',', '.')), 0.25, 4.0);
      if (Math.abs(spd - 1) > 0.05) {
        const wantsWhole = /ganze|komplett|alles|entire|whole|full/i.test(low);
        const start = wantsWhole ? 0 : clamp(D * 0.28, 0, Math.max(0, D - 1.5));
        const end = wantsWhole ? D : clamp(start + Math.min(3.5, D * 0.28), start + 0.6, D);
        speedRanges.push({
          start,
          end,
          speed: spd,
          reason: wantsWhole ? `Gesamtes Video ${spd}x` : `Dynamic ${spd}x Burst`,
        });
      }
    }
  }

  // 2) Explicit Cut / Trim Ranges
  const removeRanges: RemoveDirective[] = [];
  const startTrimRx = /(?:erste|anfang|start|first)\s*(\d+(?:[.,]\d+)?)\s*(?:s|sec|sek|sekunden|seconds)?\s*(?:weg|ab|cut|kürz|entfern|schneid)/i;
  const endTrimRx = /(?:letzte|ende|end|last)\s*(\d+(?:[.,]\d+)?)\s*(?:s|sec|sek|sekunden|seconds)?\s*(?:weg|ab|cut|kürz|entfern|schneid)/i;
  const rmRangeRx = new RegExp(
    `(?:schneide?|entfern|cut|remove)[^\\n.,;]*?${timeToken}\\s*(?:bis|to|-)\\s*${timeToken}\\s*(?:weg|raus|ab|cut|remove)?`,
    'gi'
  );

  const stM = p.match(startTrimRx);
  if (stM) {
    const sec = clamp(Number(stM[1].replace(',', '.')), 0.2, D * 0.6);
    removeRanges.push({ start: 0, end: sec });
  }
  const enM = p.match(endTrimRx);
  if (enM) {
    const sec = clamp(Number(enM[1].replace(',', '.')), 0.2, D * 0.6);
    removeRanges.push({ start: Math.max(0, D - sec), end: D });
  }
  for (const m of p.matchAll(rmRangeRx)) {
    const a = parseClockOrSec(m[1]);
    const b = parseClockOrSec(m[2]);
    if (Number.isFinite(a) && Number.isFinite(b) && b > a + 0.15) {
      removeRanges.push({ start: clamp(a, 0, D), end: clamp(b, 0, D) });
    }
  }

  // 3) Intro Card Directive
  let intro: CutPlanIntro | undefined;
  if (/\bintro\b|vorspann|titelcard|title\s*card/i.test(low)) {
    const quoted = p.match(/intro[^"'\n]*["'„]([^"'“”\n]{2,64})["'“”]/i);
    const title = quoted?.[1]?.trim() || 'VELA STUDIO CUT';
    const subtitle = /gaming|leak/i.test(low)
      ? 'HIGH-ENERGY BRIEFING'
      : /doku|vlog|apple|editorial/i.test(low)
      ? 'EDITORIAL SEQUENCE'
      : 'STUDIO EDITION';
    const style: CutPlanIntro['style'] = /gaming|bold|knallig/i.test(low)
      ? 'kinetic-bold'
      : /vlog|editorial|ruhig/i.test(low)
      ? 'editorial-slate'
      : 'vercel-minimal';
    intro = {
      title,
      subtitle,
      duration: clamp(Math.min(2.4, D * 0.22), 1.4, 3.0),
      style,
    };
  }

  // 4) Animation Directives (zoom, pan, shake, pulse)
  const animations: CutPlanAnimation[] = [];
  const animType: CutPlanAnimation['type'] = /shake|wackel/i.test(low)
    ? 'shake'
    : /pulse|beat/i.test(low)
    ? 'pulse'
    : /zoom[- ]?out|rauszoom/i.test(low)
    ? 'zoom-out'
    : /pan[- ]?left|schwenk links/i.test(low)
    ? 'pan-left'
    : /pan[- ]?right|schwenk rechts/i.test(low)
    ? 'pan-right'
    : 'zoom-in';

  const animTimeRx = new RegExp(`(?:animation|zoom|shake|pulse|effekt)[^\\n.,;]*?(?:bei|ab|at)\\s*${timeToken}`, 'gi');
  for (const m of p.matchAll(animTimeRx)) {
    const start = parseClockOrSec(m[1]);
    if (Number.isFinite(start) && start < D - 0.3) {
      animations.push({
        start: clamp(start, 0, D),
        end: clamp(start + 1.6, start + 0.4, D),
        type: animType,
        intensity: 0.72,
      });
    }
  }
  if (animations.length === 0 && /\banimation\b|\bshake\b|\bpulse\b|beweg/i.test(low)) {
    const mid = clamp(D * 0.38, 0.2, Math.max(0.5, D - 1.5));
    animations.push({
      start: mid,
      end: clamp(mid + 1.6, mid + 0.5, D),
      type: animType,
      intensity: 0.68,
    });
  }

  // 5) Multi-Image Placements for uploaded images (matching timestamps, relative anchors, or transcript sentences)
  const overlayRefs = refs.filter((r) => r.role === 'overlay');
  const overlayPlacements: OverlayPlacementDirective[] = [];
  const wantsFullscreen = /vollbild|fullscreen/i.test(low);
  const layouts: OverlayLayout[] = wantsFullscreen
    ? ['fullscreen']
    : ['center-card', 'pip-top-right', 'pip-top-left', 'pip-bottom'];
  const animsIn: OverlayAnimIn[] = ['pop', 'slide-up', 'zoom-in', 'slide-left'];

  // Extract explicit timestamps mentioned for images (e.g. "bild 1 bei 3s", "bild bei 0:06")
  const explicitTimes: number[] = [];
  const imgTimeRx = new RegExp(`(?:bild|image|foto|grafik|overlay)\\s*(?:\\d+)?[^\\n.;]*?(?:bei|ab|at)\\s*${timeToken}`, 'gi');
  for (const m of p.matchAll(imgTimeRx)) {
    const sec = parseClockOrSec(m[1]);
    if (Number.isFinite(sec) && sec >= 0 && sec < D - 0.4) {
      explicitTimes.push(sec);
    }
  }

  // Extract topic phrase if user wrote "zu dem Satz ..." / "wenn ich ... sage"
  const phraseMatch = p.match(
    /(?:zu dem satz|wenn ich(?:\s+über)?|passend zu|zum thema|at the sentence|when i say)\s*["'„]?([^.,;\n"'“”]{3,60})/i
  );
  const phraseAnchor = phraseMatch ? findTranscriptAnchor(phraseMatch[1], transcript, D) : null;

  overlayRefs.forEach((ref, idx) => {
    const dur = clamp(D / Math.max(3, overlayRefs.length * 1.5), 1.8, 3.4);
    let start: number;
    let reason = `Automatisch platziert (${ref.name})`;

    if (typeof explicitTimes[idx] === 'number') {
      start = explicitTimes[idx];
      reason = `Präzise auf ${start.toFixed(1)}s gesetzt`;
    } else if (idx === 0 && phraseAnchor) {
      start = phraseAnchor.start;
      reason = `Ausgerichtet auf Satz: „${(phraseAnchor.matchedText || '').slice(0, 34)}“`;
    } else if (overlayRefs.length === 1 && /anfang|beginn|start/i.test(low)) {
      start = 0.35;
      reason = 'Zum Start platziert';
    } else if (overlayRefs.length === 1 && /ende|schluss|end/i.test(low)) {
      start = Math.max(0.3, D - dur - 0.25);
      reason = 'Zum Schluss platziert';
    } else {
      const ratio = (idx + 0.5) / (overlayRefs.length + 0.4);
      start = clamp(ratio * (D - dur), 0.25, Math.max(0.25, D - 0.9));
      const matchedLine = transcript.find((l) => start >= l.start - 0.5 && start <= l.end + 0.5);
      if (matchedLine) {
        reason = `Passend zu: „${matchedLine.text.slice(0, 34)}${matchedLine.text.length > 34 ? '…' : ''}“`;
      }
    }

    overlayPlacements.push({
      assetRef: ref.ref,
      start: Number(start.toFixed(2)),
      end: Number(clamp(start + dur, start + 0.6, D).toFixed(2)),
      layout: layouts[idx % layouts.length],
      animationIn: animsIn[idx % animsIn.length],
      reason,
    });
  });

  // 6) AI Image Generation Requests ("erstelle ein bild ...", "generiere 2 bilder ...", "erzeuge bild von ...")
  const generatedImages: CutPlanGeneratedImage[] = [];
  const genMatch = p.match(
    /(?:erstell|generier|mach|zeig|design|generate|create)\w*\s*(?:mir\s*)?(?:bitte\s*)?(?:noch\s*)?(?:(\d+)\s*)?(?:ein\s+|eine\s+|an\s+|a\s+|passende\s*)?(?:bild(?:er)?|grafik(?:en)?|image(?:s)?|visual(?:s)?)\s*(?:von|über|mit|für|zu|of|about|showing)?\s*([^.;\n]*)/i
  );

  if (genMatch) {
    const count = clamp(genMatch[1] ? Number(genMatch[1]) : 1, 1, 3);
    const subjectRaw = (genMatch[2] || '').trim().replace(/^(und|and|,)+/i, '').trim();
    for (let i = 0; i < count; i++) {
      const lineRef = transcript[Math.min(transcript.length - 1, Math.floor(((i + 0.5) / count) * transcript.length))];
      const explicitAt = p.match(new RegExp(`(?:bei|ab|at)\\s*(?:sekunde\\s*)?${timeToken}`, 'i'));
      const slotStart = explicitAt && i === 0
        ? clamp(parseClockOrSec(explicitAt[1]), 0.2, Math.max(0.5, D - 1.2))
        : lineRef
        ? clamp(lineRef.start + 0.1, 0.2, Math.max(0.5, D - 1.2))
        : clamp(((i + 0.5) / (count + 0.6)) * (D - 1.8), 0.25, Math.max(0.4, D - 1.2));
      const dur = clamp(D / Math.max(3, count * 1.8), 1.8, 3.2);
      const topic = subjectRaw || lineRef?.text || p;
      generatedImages.push({
        ref: `gen_img_${i + 1}`,
        prompt: topic.slice(0, 140),
        style: /diagram|chart|statistik|zahl/i.test(low)
          ? 'diagram'
          : /grafik|card|titel/i.test(low)
          ? 'graphic-card'
          : /foto|cinematic|szene/i.test(low)
          ? 'cinematic'
          : 'editorial',
        aspect: wantsFullscreen ? '16:9' : '16:9',
        start: Number(slotStart.toFixed(2)),
        end: Number(clamp(slotStart + dur, slotStart + 0.6, D).toFixed(2)),
        layout: i % 2 === 0 ? 'center-card' : 'pip-top-right',
        animationIn: 'pop',
        reason: `KI-Visual erstellt: „${topic.slice(0, 32)}${topic.length > 32 ? '…' : ''}“`,
      });
    }
  }

  // 7) Explicit spoken script override in prompt ("ich sage: ..." / "untertitel: ..." / "text: ...")
  let explicitTranscript: CutPlanTranscriptLine[] | undefined;
  const scriptMatch = p.match(
    /(?:ich sage|gesagt wird|untertitel\s*(?:text)?|spoken\s*text|transkript)\s*[:\-]\s*["'„]?([^"'“”\n]{6,220})["'“”]?/i
  );
  if (scriptMatch?.[1]) {
    const rawWords = scriptMatch[1].trim().split(/\s+/).filter(Boolean);
    if (rawWords.length >= 2) {
      const chunkSize = Math.min(5, Math.max(3, Math.ceil(rawWords.length / Math.max(1, Math.round(D / 2.6)))));
      const chunks: string[][] = [];
      for (let i = 0; i < rawWords.length; i += chunkSize) {
        chunks.push(rawWords.slice(i, i + chunkSize));
      }
      const lineDur = D / chunks.length;
      explicitTranscript = chunks.map((words, idx) => {
        const lStart = Number((idx * lineDur).toFixed(2));
        const lEnd = Number(Math.min(D, (idx + 1) * lineDur - 0.05).toFixed(2));
        const step = (lEnd - lStart) / words.length;
        return {
          start: lStart,
          end: Math.max(lStart + 0.35, lEnd),
          text: words.join(' '),
          words: words.map((w, wi) => ({
            w,
            start: Number((lStart + wi * step).toFixed(2)),
            end: Number((lStart + (wi + 1) * step).toFixed(2)),
          })),
        };
      });
    }
  }

  return {
    speedRanges,
    removeRanges,
    intro,
    animations,
    overlayPlacements,
    generatedImages,
    explicitTranscript,
  };
}

/** Splits base speech segments cleanly at speed-override and remove-range boundaries. */
export function applySegmentDirectives(
  baseSegments: CutPlanSegment[],
  speedRanges: SpeedDirective[],
  removeRanges: RemoveDirective[]
): CutPlanSegment[] {
  let working = baseSegments.map((s) => ({ ...s }));

  // First subtract explicit removeRanges
  for (const rm of removeRanges) {
    const next: CutPlanSegment[] = [];
    for (const seg of working) {
      if (rm.end <= seg.start || rm.start >= seg.end) {
        next.push(seg);
        continue;
      }
      if (rm.start > seg.start + 0.15) {
        next.push({ ...seg, end: rm.start });
      }
      if (rm.end < seg.end - 0.15) {
        next.push({ ...seg, start: rm.end });
      }
    }
    working = next;
  }

  // Then split/tag speedRanges accurately
  for (const sp of speedRanges) {
    const next: CutPlanSegment[] = [];
    let anyHit = false;
    for (const seg of working) {
      if (sp.end <= seg.start || sp.start >= seg.end) {
        next.push(seg);
        continue;
      }
      anyHit = true;
      if (sp.start > seg.start + 0.12) {
        next.push({ ...seg, end: sp.start });
      }
      next.push({
        start: Math.max(seg.start, sp.start),
        end: Math.min(seg.end, sp.end),
        speed: sp.speed,
        reason: sp.reason,
      });
      if (sp.end < seg.end - 0.12) {
        next.push({ ...seg, start: sp.end });
      }
    }
    // If speed range fell completely across a cut gap, still honor it directly
    if (!anyHit && sp.end - sp.start >= 0.35) {
      next.push({ start: sp.start, end: sp.end, speed: sp.speed, reason: sp.reason });
    }
    working = next;
  }

  return working
    .filter((s) => s.end - s.start >= 0.18)
    .sort((a, b) => a.start - b.start);
}
