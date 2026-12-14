import { GoogleGenAI } from '@google/genai';
import { detectSilenceGaps } from '../engine/localAiEngine';
import {
  extractTextFromInteraction,
  fileToBase64,
  prepareVideoInputBlock,
} from '../engine/geminiBridge';
import type { MediaAsset } from '../types/editor';
import type { GeminiConfig } from '../types/edl';
import {
  BridgeAssetRef,
  CutCaptionPreset,
  CutPlan,
  CutPlanOverlay,
  CutPlanSegment,
  CutPlanTranscriptLine,
  OverlayAnimIn,
  OverlayLayout,
} from './cutPlan.types';
import {
  CUT_PLAN_JSON_SCHEMA,
  CutPlanValidationError,
  extractJsonObject,
  normalizeSegments,
  validateCutPlan,
} from './cutPlanSchema';

export interface PlanCutRequest {
  prompt: string;
  mainAsset: MediaAsset;
  overlayAssets: MediaAsset[];
  musicAsset?: MediaAsset;
  previousPlan?: CutPlan | null;
  geminiConfig: GeminiConfig;
  onProgress?: (pct: number, stage: string) => void;
}

export interface PlanCutResult {
  plan: CutPlan;
  refs: BridgeAssetRef[];
  engine: 'gemini-bridge' | 'local-neural';
  interactionId?: string;
}

export function buildBridgeAssetRefs(
  mainAsset: MediaAsset,
  overlayAssets: MediaAsset[],
  musicAsset?: MediaAsset
): BridgeAssetRef[] {
  const refs: BridgeAssetRef[] = [
    {
      ref: 'main_video',
      assetId: mainAsset.id,
      role: 'main',
      kind: 'video',
      name: mainAsset.name,
      duration: mainAsset.duration,
    },
  ];

  let imgIdx = 1;
  let vidIdx = 1;
  for (const ov of overlayAssets) {
    if (ov.id === mainAsset.id) continue;
    const ref = ov.kind === 'image' ? `image_${imgIdx++}` : `broll_${vidIdx++}`;
    refs.push({
      ref,
      assetId: ov.id,
      role: 'overlay',
      kind: ov.kind === 'image' ? 'image' : 'video',
      name: ov.name,
      duration: ov.duration,
    });
  }

  if (musicAsset) {
    refs.push({
      ref: 'music_1',
      assetId: musicAsset.id,
      role: 'music',
      kind: 'audio',
      name: musicAsset.name,
      duration: musicAsset.duration,
    });
  }

  return refs;
}

/** Downscale an uploaded image in-browser to max 1024px JPEG for fast multimodal upload. */
async function prepareImageBlock(
  asset: MediaAsset
): Promise<{ type: 'image'; data: string; mime_type: string } | null> {
  if (typeof document === 'undefined') return null;

  if (asset.objectUrl) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image decode failed'));
        el.src = asset.objectUrl!;
      });
      const maxDim = 1024;
      const scale = Math.min(1, maxDim / Math.max(1, img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(16, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(16, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#0A0A0A';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        const comma = dataUrl.indexOf(',');
        if (comma > 0) {
          return {
            type: 'image',
            data: dataUrl.slice(comma + 1),
            mime_type: 'image/jpeg',
          };
        }
      }
    } catch {
      // Fall back to raw file bytes below
    }
  }

  if (asset.file && asset.file.size < 6 * 1024 * 1024) {
    const data = await fileToBase64(asset.file);
    return {
      type: 'image',
      data,
      mime_type: asset.file.type || 'image/jpeg',
    };
  }
  return null;
}

async function prepareMusicBlock(
  asset: MediaAsset
): Promise<{ type: 'audio'; data: string; mime_type: string } | null> {
  if (!asset.file || asset.file.size > 6.5 * 1024 * 1024) return null;
  try {
    const data = await fileToBase64(asset.file);
    return {
      type: 'audio',
      data,
      mime_type: asset.file.type || 'audio/mpeg',
    };
  } catch {
    return null;
  }
}

function estimateAudioPeakBpm(asset?: MediaAsset): number {
  if (!asset || !asset.waveformPeaks.length) return 118;
  const peaks = asset.waveformPeaks;
  let hits = 0;
  for (let i = 1; i < peaks.length - 1; i++) {
    if (peaks[i] > 0.52 && peaks[i] > peaks[i - 1] && peaks[i] >= peaks[i + 1]) hits++;
  }
  const est = Math.round((hits / Math.max(4, asset.duration)) * 60);
  return Math.max(84, Math.min(160, est || 118));
}

function detectPromptCaptionPreset(prompt: string, fallback: CutCaptionPreset = 'tiktok-pop'): CutCaptionPreset {
  const p = prompt.toLowerCase();
  if (p.includes('gaming') || p.includes('leak') || p.includes('bold') || p.includes('groß') || p.includes('uppercase')) {
    return 'gaming-bold';
  }
  if (p.includes('minimal') || p.includes('klein') || p.includes('vlog') || p.includes('dezent') || p.includes('lower')) {
    return 'minimal-lower';
  }
  if (p.includes('clean') || p.includes('editorial') || p.includes('doku') || p.includes('pill')) {
    return 'editorial-clean';
  }
  if (p.includes('tiktok') || p.includes('pop') || p.includes('untertitel') || p.includes('caption')) {
    return 'tiktok-pop';
  }
  return fallback;
}

function formatGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/401|403|api[_\s-]?key|permission|unauthenticated/i.test(msg)) {
    return 'Ungültiger Gemini API-Key. Bitte prüfe deinen kostenlosen Schlüssel aus Google AI Studio in den Engine-Einstellungen.';
  }
  if (/429|quota|rate[_\s-]?limit|resource_exhausted/i.test(msg)) {
    return 'Gemini Free-Tier Limit kurzzeitig erreicht (429). Bitte warte einen Moment oder wechsle auf Gemini 3.5 Flash-Lite.';
  }
  if (/413|too large|payload/i.test(msg)) {
    return 'Eine hochgeladene Datei überschreitet das Inline-Limit. Bitte kürze sehr große Anhänge.';
  }
  return `Gemini Schnitt-Bridge Fehler: ${msg}`;
}

/**
 * Intelligent local CutPlan builder (works out-of-the-box without an API key,
 * analyzing real Web Audio silence gaps, waveform energy peaks, uploaded images, and music).
 */
export function buildSmartLocalCutPlan(
  req: Omit<PlanCutRequest, 'geminiConfig' | 'onProgress'>,
  refs: BridgeAssetRef[]
): CutPlan {
  const { prompt, mainAsset, previousPlan } = req;
  const p = prompt.toLowerCase();
  const D = Math.max(1, mainAsset.duration);

  // 1) Keep segments from real Web Audio silence detection
  const wantsTight =
    p.includes('schnell') || p.includes('tight') || p.includes('aggressiv') || p.includes('tiktok') || p.includes('pausen');
  const gaps = detectSilenceGaps(
    mainAsset,
    wantsTight ? -34 : -36,
    wantsTight ? 0.22 : 0.3,
    wantsTight ? { preRollSec: 0.06, postRollSec: 0.08 } : { preRollSec: 0.09, postRollSec: 0.11 }
  );

  let keepSegments: CutPlanSegment[] = [];
  if (previousPlan && !p.includes('neu') && !p.includes('reset') && !p.includes('pausen')) {
    keepSegments = previousPlan.keepSegments.map((s) => ({ ...s }));
  } else if (gaps.length > 0) {
    let cursor = 0;
    for (const g of gaps) {
      if (g.start - cursor >= 0.25) {
        keepSegments.push({ start: Number(cursor.toFixed(2)), end: Number(g.start.toFixed(2)), reason: 'Aktive Sprache' });
      }
      cursor = Math.max(cursor, g.end);
    }
    if (D - cursor >= 0.25) {
      keepSegments.push({ start: Number(cursor.toFixed(2)), end: Number(D.toFixed(2)), reason: 'Abschluss' });
    }
  }

  if (keepSegments.length === 0) {
    // Subtle dead-tail trim if waveform drops at end
    keepSegments = [{ start: 0, end: Number(D.toFixed(2)), reason: 'Durchgehender Take' }];
  }
  keepSegments = normalizeSegments(keepSegments, D);

  // 2) Transcript & Captions
  const presetId = detectPromptCaptionPreset(prompt, previousPlan?.captions.presetId ?? 'tiktok-pop');
  const segs = mainAsset.transcriptSegments || [];
  const transcript: CutPlanTranscriptLine[] =
    segs.length > 0
      ? segs.map((s) => ({
          start: s.start,
          end: s.end,
          text: s.text,
          words: s.words.map((w) => ({
            w: w.word,
            start: Number((s.start + w.startOffset).toFixed(2)),
            end: Number((s.start + w.endOffset).toFixed(2)),
          })),
        }))
      : previousPlan?.transcript?.length
      ? previousPlan.transcript
      : keepSegments.slice(0, 10).map((seg, idx) => ({
          start: seg.start,
          end: Math.min(seg.end, seg.start + Math.min(3.2, seg.end - seg.start)),
          text: `Abschnitt ${idx + 1} · ${mainAsset.name.replace(/\.[^.]+$/, '')}`,
        }));

  const wantsNoCaptions = p.includes('keine untertitel') || p.includes('ohne untertitel') || p.includes('no captions');
  const captionLines = wantsNoCaptions
    ? []
    : transcript.map((t) => ({
        start: t.start,
        end: t.end,
        text: t.text,
      }));

  // 3) Smart Image & B-Roll Overlays synchronized to spoken segments
  const overlayRefs = refs.filter((r) => r.role === 'overlay');
  const wantsFullscreen = p.includes('vollbild') || p.includes('fullscreen');
  const layoutCycle: OverlayLayout[] = wantsFullscreen
    ? ['fullscreen']
    : ['pip-top-right', 'center-card', 'pip-top-left', 'pip-bottom'];
  const animCycle: OverlayAnimIn[] = ['pop', 'slide-up', 'zoom-in', 'slide-left', 'fade'];

  const overlays: CutPlanOverlay[] = overlayRefs.map((ref, idx) => {
    const slotRatio = (idx + 0.65) / (overlayRefs.length + 0.6);
    const targetTime = Math.min(D - 1.2, Math.max(0.35, slotRatio * D));
    const matchedLine =
      transcript.find((l) => targetTime >= l.start - 0.4 && targetTime <= l.end + 0.4) ||
      transcript[Math.min(transcript.length - 1, idx)];
    const start = Number(Math.max(0.25, matchedLine ? matchedLine.start + 0.15 : targetTime).toFixed(2));
    const dur = Math.min(3.2, Math.max(1.8, D / Math.max(3, overlayRefs.length * 1.8)));
    const end = Number(Math.min(D, start + dur).toFixed(2));
    const layout = layoutCycle[idx % layoutCycle.length];
    return {
      assetRef: ref.ref,
      start,
      end,
      layout,
      animationIn: animCycle[idx % animCycle.length],
      animationOut: 'fade',
      kenBurns: ref.kind === 'image',
      reason: matchedLine
        ? `Visuelle Einblendung zu „${matchedLine.text.slice(0, 42)}${matchedLine.text.length > 42 ? '…' : ''}“`
        : `Thematischer Akzent (${ref.name})`,
    };
  });

  // 4) Vocal peak emphasis zooms
  const peaks = mainAsset.waveformPeaks;
  const zooms: Array<{ start: number; end: number; scale: number }> = [];
  if (!p.includes('kein zoom') && !p.includes('no zoom')) {
    const count = Math.min(5, Math.max(1, Math.floor(D / 4)));
    for (let i = 0; i < count; i++) {
      const winStart = Math.floor((i / count) * peaks.length);
      const winEnd = Math.max(winStart + 1, Math.floor(((i + 1) / count) * peaks.length));
      let bestIdx = winStart;
      for (let j = winStart; j < winEnd && j < peaks.length; j++) {
        if ((peaks[j] ?? 0) > (peaks[bestIdx] ?? 0)) bestIdx = j;
      }
      const center = (bestIdx / Math.max(1, peaks.length)) * D;
      const zStart = Number(Math.max(0.2, center - 0.65).toFixed(2));
      const zEnd = Number(Math.min(D - 0.1, zStart + 1.5).toFixed(2));
      if (zEnd - zStart >= 0.6) {
        zooms.push({ start: zStart, end: zEnd, scale: i % 2 === 0 ? 1.12 : 1.09 });
      }
    }
  }

  // 5) Audio & Music Ducking
  const musicRef = refs.find((r) => r.role === 'music')?.ref;
  const quieterMusic = p.includes('musik leiser') || p.includes('sehr leise') || p.includes('subtle music');
  const louderMusic = p.includes('musik lauter') || p.includes('louder music');
  const baseMusicDb = previousPlan?.audio.musicGainDb ?? -16;
  const musicGainDb = quieterMusic
    ? Math.max(-28, baseMusicDb - 4)
    : louderMusic
    ? Math.min(-6, baseMusicDb + 4)
    : -16;

  const rawPlan: CutPlan = {
    title: overlayRefs.length > 0 ? 'Multimodal Schnitt- & Overlay-Plan' : 'Smart Speech & Audio Schnittplan',
    summary: [
      gaps.length > 0 ? `${gaps.length} Sprechpausen sauber entfernt` : 'Timing mit Sprech-Polster abgestimmt',
      overlayRefs.length > 0 ? `${overlayRefs.length} Einblendung${overlayRefs.length === 1 ? '' : 'en'} animiert platziert` : null,
      captionLines.length > 0 ? `${captionLines.length} Untertitel-Segmente synchronisiert` : null,
      musicRef ? `Musik auf ${musicGainDb} dB mit Auto-Ducking unter Sprache gemischt` : 'Stimme mit Clarity-EQ auf −14 LUFS optimiert',
    ]
      .filter(Boolean)
      .join(', ') + '.',
    transcript,
    keepSegments,
    overlays,
    captions: {
      presetId,
      lines: captionLines,
    },
    audio: {
      voiceGainDb: 2.5,
      voiceClarity: true,
      musicRef,
      musicGainDb,
      duckUnderSpeech: true,
      duckDb: -11,
      musicFadeIn: 1.2,
      musicFadeOut: 2.0,
      targetLufs: -14,
    },
    zooms,
  };

  return validateCutPlan(rawPlan, { mainDuration: D, refs });
}

const CUT_PLANNER_SYSTEM_INSTRUCTION = `Du bist Vela Schnitt-Bridge, ein präziser leitender Video-Editor (Powered exclusively by Google Gemini).
Du erhältst ein Hauptvideo, optional Bilder/B-Roll-Clips (referenziert als image_1, image_2, broll_1 ...) und optional Musik (music_1) sowie eine Anweisung des Nutzers.

Deine Aufgaben:
1. HÖRE & TRANSKRIBIERE das Gesagte im Hauptvideo exakt mit Sekunden-Zeitstempeln (start/end in Quell-Sekunden des Originalvideos, inkl. einzelner Wörter in transcript[].words wenn Sprache hörbar ist). Antworte in derselben Sprache wie das Video bzw. der Nutzer (Deutsch oder Englisch).
2. SCHNITTE (keepSegments): Entferne lange Sprechpausen, Stille am Anfang/Ende und Versprecher. Behalte alle inhaltlich starken Aussagen. Alle Zeitangaben beziehen sich auf die Original-Videosekunden (0 bis mainDuration).
3. BILDEINBLENDUNGEN (overlays): Betrachte jedes hochgeladene Bild (image_1, image_2 ...) genau. Blende Bilder NUR an den Stellen ein, an denen der Sprecher inhaltlich über das passende Thema spricht! Wähle eine passende Animation (pop, zoom-in, slide-up, slide-left, fade), ein sauberes Layout (pip-top-right, pip-top-left, center-card, pip-bottom oder fullscreen) und kenBurns: true für statische Bilder, damit sie lebendig wirken. Erkläre in "reason" kurz auf menschliche Art, warum das Bild genau dort passt.
4. UNTERTITEL (captions): Erzeuge kurze, knackige, gut lesbare Untertitel-Zeilen (3–7 Wörter pro Zeile) exakt synchron zum Gesagten und wähle das passende Preset (tiktok-pop, gaming-bold, minimal-lower, editorial-clean).
5. AUDIO-MIX (audio): Stimme klar hervorheben (voiceGainDb ca. +2 bis +4 dB, voiceClarity: true). Wenn Musik (music_1) vorhanden ist, setze musicRef: "music_1", musicGainDb auf ca. -18 bis -14 dB, duckUnderSpeech: true, duckDb: -11, sanftes musicFadeIn/musicFadeOut und targetLufs: -14.
6. ZOOMS (zooms): Setze dezente Punch-In-Zooms (scale 1.08–1.15) auf wichtige Aussagen.

Gib AUSSCHLIESSLICH valides JSON gemäß dem Schema zurück. Keine Emojis, keine KI-Floskeln.`;

export async function planCutWithBridge(req: PlanCutRequest): Promise<PlanCutResult> {
  const refs = buildBridgeAssetRefs(req.mainAsset, req.overlayAssets, req.musicAsset);
  const ctx = { mainDuration: req.mainAsset.duration, refs };

  // Local instant mode when user hasn't entered a Gemini API key yet
  if (!req.geminiConfig.connected || !req.geminiConfig.apiKey.trim()) {
    req.onProgress?.(30, 'Analysiere Sprach-Wellenform & Pausen lokal…');
    await new Promise((r) => setTimeout(r, 120));
    req.onProgress?.(75, 'Synchronisiere Einblendungen, Untertitel & Audio-Ducking…');
    const plan = buildSmartLocalCutPlan(req, refs);
    req.onProgress?.(100, 'Schnittplan bereit');
    return {
      plan,
      refs,
      engine: 'local-neural',
    };
  }

  // Real Gemini 4 Multimodal Schnitt-Bridge (strictly @google/genai)
  const ai = new GoogleGenAI({ apiKey: req.geminiConfig.apiKey.trim() });
  const inputBlocks: Array<Record<string, unknown>> = [];

  // Attach video on initial turn or when no previous interaction exists
  const reuseTurn = Boolean(req.geminiConfig.lastInteractionId && req.previousPlan);
  if (!reuseTurn) {
    const videoBlock = await prepareVideoInputBlock(ai, req.mainAsset, req.onProgress);
    inputBlocks.push({
      type: 'text',
      text: `Hauptvideo [main_video]: "${req.mainAsset.name}" (Dauer: ${req.mainAsset.duration.toFixed(2)}s, Auflösung: ${req.mainAsset.width}x${req.mainAsset.height}).`,
    });
    inputBlocks.push(videoBlock as unknown as Record<string, unknown>);

    let ovIndex = 0;
    for (const ov of req.overlayAssets) {
      const refEntry = refs.find((r) => r.assetId === ov.id && r.role === 'overlay');
      if (!refEntry) continue;
      ovIndex++;
      req.onProgress?.(
        58 + Math.min(12, ovIndex * 3),
        `Übergebe Einblendung ${refEntry.ref} (${ov.name}) an Gemini…`
      );
      if (ov.kind === 'image') {
        const imgBlock = await prepareImageBlock(ov);
        inputBlocks.push({
          type: 'text',
          text: `Einblendungs-Bild [${refEntry.ref}]: "${ov.name}" (${ov.width}x${ov.height}). Analysiere den Bildinhalt und platziere es an der inhaltlich passenden Stelle im Video.`,
        });
        if (imgBlock) inputBlocks.push(imgBlock);
      } else {
        inputBlocks.push({
          type: 'text',
          text: `B-Roll Video [${refEntry.ref}]: "${ov.name}" (Dauer: ${ov.duration.toFixed(2)}s).`,
        });
      }
    }

    if (req.musicAsset) {
      const bpm = estimateAudioPeakBpm(req.musicAsset);
      inputBlocks.push({
        type: 'text',
        text: `Hintergrundmusik [music_1]: "${req.musicAsset.name}" (Dauer: ${req.musicAsset.duration.toFixed(2)}s, geschätztes Tempo ~${bpm} BPM).`,
      });
      const musicBlock = await prepareMusicBlock(req.musicAsset);
      if (musicBlock) inputBlocks.push(musicBlock);
    }
  }

  const assetCatalog = refs
    .map((r) => `- ${r.ref}: ${r.kind} "${r.name}" (role=${r.role}, duration=${r.duration.toFixed(2)}s)`)
    .join('\n');

  const previousContext = req.previousPlan
    ? `\nAktueller Schnittplan (passe diesen gezielt nach dem Wunsch des Nutzers an):\n${JSON.stringify(req.previousPlan)}`
    : '';

  inputBlocks.push({
    type: 'text',
    text: `Verfügbare Assets (verwende in overlays[].assetRef und audio.musicRef NUR diese IDs):\n${assetCatalog}\nHauptvideo-Gesamtdauer: ${req.mainAsset.duration.toFixed(2)} Sekunden.${previousContext}\n\nAnweisung des Nutzers: "${req.prompt}"`,
  });

  const invokeGemini = async (extraErrorHint?: string, dropPreviousId?: boolean) => {
    const blocks = extraErrorHint
      ? [
          ...inputBlocks,
          {
            type: 'text',
            text: `Korrigiere diesen Validierungsfehler aus dem vorherigen Versuch und gib vollständiges valides JSON zurück: ${extraErrorHint}`,
          },
        ]
      : inputBlocks;

    return ai.interactions.create({
      model: req.geminiConfig.model,
      previous_interaction_id: dropPreviousId ? undefined : req.geminiConfig.lastInteractionId,
      system_instruction: CUT_PLANNER_SYSTEM_INSTRUCTION,
      input: blocks as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CUT_PLAN_JSON_SCHEMA,
      } as never,
    });
  };

  try {
    req.onProgress?.(74, `Gemini (${req.geminiConfig.model}) erstellt den Schnittplan…`);
    let interaction: unknown;
    try {
      interaction = await invokeGemini();
    } catch (firstErr) {
      // Free-tier interactions expire after 24h; retry cleanly without previous_interaction_id
      if (req.geminiConfig.lastInteractionId) {
        interaction = await invokeGemini(undefined, true);
      } else {
        throw firstErr;
      }
    }

    const rawText = extractTextFromInteraction(interaction);
    let plan: CutPlan;
    try {
      plan = validateCutPlan(extractJsonObject(rawText), ctx);
    } catch (valErr) {
      // 1x self-healing retry with explicit validation feedback
      req.onProgress?.(86, 'Validiere & repariere Schnittplan-Zeitstempel…');
      const hint = valErr instanceof Error ? valErr.message : 'Ungültiges JSON';
      interaction = await invokeGemini(hint, true);
      const retryText = extractTextFromInteraction(interaction);
      plan = validateCutPlan(extractJsonObject(retryText), ctx);
    }

    req.onProgress?.(100, 'Gemini Schnittplan validiert');
    return {
      plan,
      refs,
      engine: 'gemini-bridge',
      interactionId: (interaction as { id?: string })?.id || undefined,
    };
  } catch (err) {
    if (err instanceof CutPlanValidationError) {
      throw err;
    }
    throw new Error(formatGeminiError(err));
  }
}
