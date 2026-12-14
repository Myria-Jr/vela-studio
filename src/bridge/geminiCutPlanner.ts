import { GoogleGenAI } from '@google/genai';
import { analyzeAudioDsp, type DspAnalysisResult } from '../engine/dspAnalyzer.ts';
import { analyzeVideoVision, type VisionAnalysisResult } from '../engine/visionAnalyzer.ts';
import {
  extractTextFromInteraction,
  fileToBase64,
  prepareVideoInputBlock,
} from '../engine/geminiBridge.ts';
import type { MediaAsset } from '../types/editor.ts';
import type { GeminiConfig, GeminiModelId } from '../types/edl.ts';
import type {
  BridgeAssetRef,
  CutCaptionPreset,
  CutPlan,
  CutPlanOverlay,
  CutPlanSegment,
  CutPlanTranscriptLine,
  OverlayAnimIn,
  OverlayLayout,
} from './cutPlan.types.ts';
import {
  CUT_PLAN_JSON_SCHEMA,
  CutPlanValidationError,
  extractJsonObject,
  normalizeSegments,
  validateCutPlan,
} from './cutPlanSchema.ts';
import { applySegmentDirectives, parsePromptDirectives } from './promptDirectiveParser.ts';
import { transcribeAudioWithGemini } from './speechTranscriber.ts';

export interface PlanCutRequest {
  prompt: string;
  mainAsset: MediaAsset;
  overlayAssets: MediaAsset[];
  musicAsset?: MediaAsset;
  previousPlan?: CutPlan | null;
  geminiConfig: GeminiConfig;
  selectedModel?: 'vela-core' | GeminiModelId;
  allowHook?: boolean;
  onProgress?: (pct: number, stage: string) => void;
}

export interface PlanCutResult {
  plan: CutPlan;
  refs: BridgeAssetRef[];
  engine: 'gemini-bridge' | 'local-neural';
  interactionId?: string;
  dspSummary?: string;
  subjectFocus?: { x: number; y: number };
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

function snapTimeToBeat(t: number, beats: number[], maxDeltaSec = 0.22): number {
  if (!beats.length) return t;
  let best = t;
  let bestDist = maxDeltaSec;
  for (const b of beats) {
    const dist = Math.abs(b - t);
    if (dist <= bestDist) {
      bestDist = dist;
      best = b;
    }
  }
  return Number(best.toFixed(2));
}

function formatGeminiError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (/401|403|api[_\s-]?key|permission|unauthenticated/i.test(msg)) {
    return 'Ungültiger API-Schlüssel in den Engine-Einstellungen. Vela Core bleibt lokal nutzbar.';
  }
  if (/429|quota|rate[_\s-]?limit|resource_exhausted/i.test(msg)) {
    return 'Cloud-Kontingent kurzzeitig ausgelastet (429). Wechsle in der Console auf Vela Core v2 oder warte kurz.';
  }
  if (/413|too large|payload/i.test(msg)) {
    return 'Eine hochgeladene Datei überschreitet das Inline-Limit. Bitte kürze sehr große Anhänge.';
  }
  return `Vela Schnitt-Engine Fehler: ${msg}`;
}

/**
 * Vela Cut Engine v3 autonomous planner (client-side DSP + Vision + multi-directive NLP compiler).
 */
export function buildSmartLocalCutPlan(
  req: Omit<PlanCutRequest, 'geminiConfig' | 'onProgress'>,
  refs: BridgeAssetRef[],
  dsp?: DspAnalysisResult,
  vision?: VisionAnalysisResult
): CutPlan {
  const { prompt, mainAsset, musicAsset, previousPlan } = req;
  const p = prompt.toLowerCase();
  const D = Math.max(1, mainAsset.duration);
  const wantsTight =
    p.includes('schnell') ||
    p.includes('tight') ||
    p.includes('aggressiv') ||
    p.includes('tiktok') ||
    p.includes('pausen') ||
    p.includes('stutter') ||
    p.includes('versprecher');

  const computedDsp = dsp || analyzeAudioDsp(mainAsset, musicAsset, { tight: wantsTight });
  const usableStart = vision?.usableStart ?? 0;
  const usableEnd = vision?.usableEnd ?? D;

  // Resolve transcript baseline
  const presetId = detectPromptCaptionPreset(prompt, previousPlan?.captions.presetId ?? 'tiktok-pop');
  const segs = mainAsset.transcriptSegments || [];
  let baseTranscript: CutPlanTranscriptLine[] =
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
      : [];

  // Parse structured directives from natural-language prompt
  const directives = parsePromptDirectives(prompt, D, refs, baseTranscript);
  if (directives.explicitTranscript?.length) {
    baseTranscript = directives.explicitTranscript;
  }

  // 1) Combine DSP speech segments with Vision bounds + Speed/Trim directives
  let keepSegments: CutPlanSegment[] = [];
  const wantsFreshCut =
    !previousPlan ||
    p.includes('neu') ||
    p.includes('reset') ||
    p.includes('pausen') ||
    p.includes('schneid') ||
    directives.removeRanges.length > 0 ||
    directives.speedRanges.length > 0;

  if (!wantsFreshCut && previousPlan) {
    keepSegments = previousPlan.keepSegments.map((s) => ({ ...s }));
  } else {
    keepSegments = computedDsp.speechSegments
      .map((s) => ({
        start: Math.max(usableStart, s.start),
        end: Math.min(usableEnd, s.end),
        reason: s.reason,
      }))
      .filter((s) => s.end - s.start >= 0.25);

    if (keepSegments.length === 0) {
      keepSegments = [{ start: usableStart, end: Math.max(usableStart + 0.5, usableEnd), reason: 'Durchgehender Take' }];
    }

    // Apply explicit trims + 2x / slow-mo segment splits
    keepSegments = applySegmentDirectives(keepSegments, directives.speedRanges, directives.removeRanges);

    const wantsHook =
      req.allowHook !== false &&
      (p.includes('hook') || p.includes('viral') || p.includes('reel') || p.includes('shorts') || p.includes('tiktok'));
    if (wantsHook && computedDsp.bestHookWindow && keepSegments.length > 0) {
      const hook = computedDsp.bestHookWindow;
      if (hook.start > 3.2) {
        keepSegments.unshift({
          start: hook.start,
          end: hook.end,
          reason: `Cold-Open Hook (${Math.round(hook.score * 100)} %)`,
        });
      }
    }
  }

  if (keepSegments.length === 0) {
    keepSegments = [{ start: usableStart, end: Math.max(usableStart + 0.5, usableEnd), reason: 'Durchgehender Take' }];
  }
  keepSegments = normalizeSegments(keepSegments, D);

  // Build transcript cleanly across speech segments when no pre-existing words exist
  const transcript: CutPlanTranscriptLine[] =
    baseTranscript.length > 0
      ? baseTranscript
      : keepSegments.slice(0, 12).map((seg, idx) => ({
          start: seg.start,
          end: Math.min(seg.end, seg.start + Math.min(3.0, seg.end - seg.start)),
          text: `${seg.speed && Math.abs(seg.speed - 1) > 0.05 ? `${seg.speed}x · ` : ''}Take ${idx + 1} (${seg.start.toFixed(1)}s–${seg.end.toFixed(1)}s)`,
        }));

  const wantsNoCaptions = p.includes('keine untertitel') || p.includes('ohne untertitel') || p.includes('no captions');
  const captionLines = wantsNoCaptions
    ? []
    : transcript.map((line) => ({
        start: line.start,
        end: line.end,
        text: line.text,
      }));

  // 2) Multi-Image & Generated Visual Overlays aligned to directives, speech & beats
  const animCycle: OverlayAnimIn[] = ['pop', 'slide-up', 'zoom-in', 'slide-left', 'fade'];
  const overlays: CutPlanOverlay[] = directives.overlayPlacements.map((pl, idx) => {
    const snapped = snapTimeToBeat(pl.start, computedDsp.musicBeats, 0.22);
    const dur = Math.max(0.8, pl.end - pl.start);
    const start = Number(Math.max(0.15, Math.min(D - 0.7, snapped)).toFixed(2));
    return {
      assetRef: pl.assetRef,
      start,
      end: Number(Math.min(D, start + dur).toFixed(2)),
      layout: pl.layout,
      animationIn: pl.animationIn || animCycle[idx % animCycle.length],
      animationOut: 'fade',
      kenBurns: true,
      reason: pl.reason,
    };
  });

  // Also add CutPlanOverlay entries for any AI-generated visuals requested in prompt
  for (const gen of directives.generatedImages) {
    overlays.push({
      assetRef: gen.ref,
      start: gen.start,
      end: gen.end,
      layout: gen.layout,
      animationIn: gen.animationIn,
      animationOut: 'fade',
      kenBurns: true,
      reason: gen.reason,
    });
  }

  // 3) Zooms + Keyframed Animations
  const peaks = mainAsset.waveformPeaks;
  const zooms: Array<{ start: number; end: number; scale: number }> = [];
  if (!p.includes('kein zoom') && !p.includes('no zoom')) {
    const count = Math.min(6, Math.max(1, Math.floor(D / 3.8)));
    for (let i = 0; i < count; i++) {
      const winStart = Math.floor((i / count) * peaks.length);
      const winEnd = Math.max(winStart + 1, Math.floor(((i + 1) / count) * peaks.length));
      let bestIdx = winStart;
      for (let j = winStart; j < winEnd && j < peaks.length; j++) {
        if ((peaks[j] ?? 0) > (peaks[bestIdx] ?? 0)) bestIdx = j;
      }
      const center = (bestIdx / Math.max(1, peaks.length)) * D;
      const zStart = Number(Math.max(0.2, center - 0.6).toFixed(2));
      const zEnd = Number(Math.min(D - 0.1, zStart + 1.45).toFixed(2));
      if (zEnd - zStart >= 0.6) {
        zooms.push({ start: zStart, end: zEnd, scale: i % 2 === 0 ? 1.12 : 1.09 });
      }
    }
  }

  // 4) Audio & Music Ducking
  const musicRef = refs.find((r) => r.role === 'music')?.ref;
  const quieterMusic = p.includes('musik leiser') || p.includes('sehr leise') || p.includes('subtle music');
  const louderMusic = p.includes('musik lauter') || p.includes('louder music');
  const baseMusicDb = previousPlan?.audio.musicGainDb ?? -16;
  const musicGainDb = quieterMusic
    ? Math.max(-28, baseMusicDb - 4)
    : louderMusic
    ? Math.min(-6, baseMusicDb + 4)
    : -16;

  const totalKept = keepSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
  const removedSec = Math.max(0, D - totalKept);
  const speedTagCount = keepSegments.filter((s) => s.speed && Math.abs(s.speed - 1) > 0.05).length;

  const summaryParts = [
    removedSec > 0.25
      ? `${removedSec.toFixed(1)}s Pausen & ${computedDsp.removedFillersCount} Fehlstarts entfernt`
      : 'Präzise Schnittgrenzen gesetzt',
    speedTagCount > 0 ? `${speedTagCount} Tempo-Anpassung(en)` : null,
    directives.intro ? `Intro („${directives.intro.title}“) erstellt` : null,
    directives.generatedImages.length > 0 ? `${directives.generatedImages.length} Visual(s) generiert` : null,
    overlays.length > directives.generatedImages.length
      ? `${overlays.length - directives.generatedImages.length} Bildeinblendung(en) platziert`
      : null,
    captionLines.length > 0 ? `${captionLines.length} Untertitel synchronisiert` : null,
    musicRef ? `Musik (${computedDsp.estimatedBpm} BPM) auf ${musicGainDb} dB mit Auto-Ducking` : 'Stimm-Clarity & −14 LUFS',
  ]
    .filter(Boolean)
    .join(', ');

  const rawPlan: CutPlan = {
    title:
      directives.generatedImages.length > 0 || overlays.length > 0
        ? 'Vela Engine v3 · Präzisions-Regie & Visuals'
        : 'Vela Engine v3 · Präzisions-Schnitt',
    summary: `${summaryParts}.`,
    transcript,
    keepSegments,
    overlays,
    generatedImages: directives.generatedImages.length > 0 ? directives.generatedImages : undefined,
    intro: directives.intro,
    animations: directives.animations.length > 0 ? directives.animations : undefined,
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
    coldOpenHook: computedDsp.bestHookWindow
      ? { start: computedDsp.bestHookWindow.start, end: computedDsp.bestHookWindow.end }
      : undefined,
    autoColorGrade: vision?.suggestedGrade,
  };

  return validateCutPlan(rawPlan, { mainDuration: D, refs });
}

const CUT_PLANNER_SYSTEM_INSTRUCTION = `Du bist der leitende Chef-Cutter von Vela Studio (Vela Cut Engine v3).
Qualität und Genauigkeit stehen über allem: Setze JEDEN Wunsch aus der Nutzer-Anweisung exakt um — lieber gründlich prüfen und perfekt schneiden statt ungenau raten.

Dir stehen zur Verfügung:
- Hauptvideo [main_video], hochgeladene Bilder [image_1, image_2 ...], B-Roll [broll_1 ...] und Musik [music_1]
- Wörtliches Zeitcode-Transkript aus dem Speech-to-Text-Pass (sofern Sprache vorhanden ist)
- Audio-DSP & Computer-Vision Telemetrie (10-ms-Sprachgrenzen, Musik-Beats, Szenenwechsel, Best-Hook)
- Erkannte strukturierte Regie-Anweisungen (Tempo/Speed, Cuts, Intros, Animationen, neue Bilder generieren)

Regeln:
1. EXAKTES TRANSKRIPT & UNTERTITEL: Übernimm oder verfeinere das wortwörtliche Transkript (transcript[].words). Untertitel (captions.lines) müssen EXAKT dem Gesagten entsprechen (max. 3–6 Wörter pro Block, kontrastreich synchronisiert).
2. SPEED & PRÄZISIONS-SCHNITT (keepSegments): Entferne alle Stille, Pausen und Fehlstarts mit ~85 ms Atem-Polster. Wenn der Nutzer Geschwindigkeit wünscht (z.B. „2x Speed von 4s bis 8s“ oder „0.5x Zeitlupe“), teile keepSegments exakt an dieser Stelle und setze "speed": 2.0 bzw. 0.5!
3. MEHRERE BILDER PASSEND ZUM SATZ (overlays): Sieh dir jedes hochgeladene Bild genau an und blende es exakt dann ein, wenn thematisch darüber gesprochen wird (oder zu den genannten Sekunden / Beat-Punkten). Vermeide Überlappungen auf der Overlay-Spur.
4. BILDER NEU GENERIEREN (generatedImages): Wenn der Nutzer dich bittet, ein oder mehrere Bilder zu erstellen („erstelle ein Bild von…“), trage sie in generatedImages[] mit detailliertem englischem/deutschem Bild-Prompt, start/end und Layout ein UND referenziere gen_img_1 etc. zusätzlich in overlays[].
5. INTRO & ANIMATIONEN (intro, animations): Wenn ein Intro gewünscht ist, fülle intro { title, subtitle, duration, style }. Wenn Animationen (zoom-in, zoom-out, pan-left, pan-right, shake, pulse) gewünscht sind, setze animations[] mit exakten Sekunden.
6. AUDIO-MIX: voiceGainDb +2..+4 dB, voiceClarity: true, Musik auf ca. -18..-14 dB mit duckUnderSpeech: true und targetLufs: -14.

Gib AUSSCHLIESSLICH valides JSON gemäß Schema aus. Keine Erklärtexte.`;

export async function planCutWithBridge(req: PlanCutRequest): Promise<PlanCutResult> {
  const refs = buildBridgeAssetRefs(req.mainAsset, req.overlayAssets, req.musicAsset);
  const ctx = { mainDuration: req.mainAsset.duration, refs };

  // Stage 1 + 2: DSP + Vision Telemetry (runs identically for Local & Cloud)
  req.onProgress?.(18, 'DSP analysiert Sprachband, Pausen, Stotterer & Musik-Beats…');
  const pLower = req.prompt.toLowerCase();
  const dsp = analyzeAudioDsp(req.mainAsset, req.musicAsset, {
    tight: pLower.includes('schnell') || pLower.includes('tight') || pLower.includes('tiktok'),
  });

  req.onProgress?.(34, 'Vision-Analyse prüft Szenenwechsel, Motiv-Fokus & Belichtung…');
  const vision = await analyzeVideoVision(req.mainAsset);

  const chosenModel =
    req.selectedModel && req.selectedModel !== 'vela-core'
      ? req.selectedModel
      : req.geminiConfig.model;

  const useLocalOnly =
    req.selectedModel === 'vela-core' ||
    !req.geminiConfig.connected ||
    !req.geminiConfig.apiKey.trim();

  if (useLocalOnly) {
    req.onProgress?.(78, 'Vela Core v3 kompiliert Schnittplan, Speeds, Overlays & Audio…');
    const plan = buildSmartLocalCutPlan(req, refs, dsp, vision);
    req.onProgress?.(100, 'Schnittplan bereit');
    return {
      plan,
      refs,
      engine: 'local-neural',
      dspSummary: dsp.summaryNote,
      subjectFocus: vision.subjectFocus,
    };
  }

  // Stage 3: Gemini Multimodal Transcription + High-Precision Planning
  const ai = new GoogleGenAI({ apiKey: req.geminiConfig.apiKey.trim() });
  const reuseTurn = Boolean(req.geminiConfig.lastInteractionId && req.previousPlan);

  let verifiedTranscript: CutPlanTranscriptLine[] =
    (req.mainAsset.transcriptSegments || []).map((s) => ({
      start: s.start,
      end: s.end,
      text: s.text,
      words: s.words.map((w) => ({
        w: w.word,
        start: Number((s.start + w.startOffset).toFixed(2)),
        end: Number((s.start + w.endOffset).toFixed(2)),
      })),
    })) || [];

  if (verifiedTranscript.length === 0 && req.mainAsset.sourceType === 'uploaded') {
    const transcribed = await transcribeAudioWithGemini(ai, req.mainAsset, req.onProgress);
    if (transcribed.length > 0) {
      verifiedTranscript = transcribed;
    }
  }

  const directives = parsePromptDirectives(
    req.prompt,
    req.mainAsset.duration,
    refs,
    verifiedTranscript
  );

  const inputBlocks: Array<Record<string, unknown>> = [];
  if (!reuseTurn) {
    const videoBlock = await prepareVideoInputBlock(ai, req.mainAsset, req.onProgress);
    inputBlocks.push({
      type: 'text',
      text: `Hauptvideo [main_video]: "${req.mainAsset.name}" (Dauer: ${req.mainAsset.duration.toFixed(2)}s, ${req.mainAsset.width}x${req.mainAsset.height}).`,
    });
    inputBlocks.push(videoBlock as unknown as Record<string, unknown>);

    let ovIndex = 0;
    for (const ov of req.overlayAssets) {
      const refEntry = refs.find((r) => r.assetId === ov.id && r.role === 'overlay');
      if (!refEntry) continue;
      ovIndex++;
      req.onProgress?.(
        60 + Math.min(10, ovIndex * 3),
        `Übergebe Medium ${refEntry.ref} (${ov.name})…`
      );
      if (ov.kind === 'image') {
        const imgBlock = await prepareImageBlock(ov);
        inputBlocks.push({
          type: 'text',
          text: `Hochgeladenes Bild [${refEntry.ref}]: "${ov.name}" (${ov.width}x${ov.height}). Analysiere den Bildinhalt genau und platziere es passend zum gesprochenen Satz oder den gewünschten Sekunden.`,
        });
        if (imgBlock) inputBlocks.push(imgBlock);
      } else {
        inputBlocks.push({
          type: 'text',
          text: `B-Roll Video [${refEntry.ref}]: "${ov.name}" (${ov.duration.toFixed(2)}s).`,
        });
      }
    }

    if (req.musicAsset) {
      inputBlocks.push({
        type: 'text',
        text: `Hintergrundmusik [music_1]: "${req.musicAsset.name}" (${req.musicAsset.duration.toFixed(2)}s, ~${dsp.estimatedBpm} BPM).`,
      });
      const musicBlock = await prepareMusicBlock(req.musicAsset);
      if (musicBlock) inputBlocks.push(musicBlock);
    }
  }

  const assetCatalog = refs
    .map((r) => `- ${r.ref}: ${r.kind} "${r.name}" (role=${r.role}, duration=${r.duration.toFixed(2)}s)`)
    .join('\n');

  const dspTelemetry = [
    `DSP Sprach-Segmente: ${JSON.stringify(dsp.speechSegments)}`,
    verifiedTranscript.length > 0
      ? `Wörtliches Transkript (nutze diese exakten Sätze & Zeitstempel für captions + Bild-Timing!): ${JSON.stringify(verifiedTranscript)}`
      : null,
    directives.speedRanges.length > 0
      ? `Vorgemerkte Speed-Regeln aus Nutzer-Prompt: ${JSON.stringify(directives.speedRanges)}`
      : null,
    directives.generatedImages.length > 0
      ? `Vorgemerkte KI-Bild-Wünsche: ${JSON.stringify(directives.generatedImages)}`
      : null,
    directives.intro ? `Gewünschtes Intro: ${JSON.stringify(directives.intro)}` : null,
    directives.animations.length > 0
      ? `Gewünschte Animationen: ${JSON.stringify(directives.animations)}`
      : null,
    dsp.bestHookWindow
      ? `Stärkstes Hook-Fenster: ${dsp.bestHookWindow.start}s–${dsp.bestHookWindow.end}s`
      : null,
    dsp.musicBeats.length
      ? `Musik-Beats (${dsp.estimatedBpm} BPM): [${dsp.musicBeats.slice(0, 24).join(', ')}]`
      : null,
    vision.sceneCuts.length ? `Visuelle Szenenwechsel: [${vision.sceneCuts.join(', ')}]` : null,
    `Nutzbarer Frame-Bereich: ${vision.usableStart}s bis ${vision.usableEnd}s`,
  ]
    .filter(Boolean)
    .join('\n');

  const previousContext = req.previousPlan
    ? `\nAktueller Schnittplan (gezielt verfeinern):\n${JSON.stringify(req.previousPlan)}`
    : '';

  inputBlocks.push({
    type: 'text',
    text: `Assets (in overlays[].assetRef NUR hochgeladene IDs oder gen_img_* aus generatedImages[] nutzen):\n${assetCatalog}\n\nSignal- & Transkript-Telemetrie:\n${dspTelemetry}${previousContext}\n\nNutzer-Anweisung: "${req.prompt}"`,
  });

  const invokeModel = async (extraErrorHint?: string, dropPreviousId?: boolean) => {
    const blocks = extraErrorHint
      ? [
          ...inputBlocks,
          {
            type: 'text',
            text: `Korrigiere diesen Validierungsfehler und liefere vollständiges JSON: ${extraErrorHint}`,
          },
        ]
      : inputBlocks;

    return ai.interactions.create({
      model: chosenModel,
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
    req.onProgress?.(76, `Modell (${chosenModel}) plant Schnitte, Speeds & Overlays…`);
    let interaction: unknown;
    try {
      interaction = await invokeModel();
    } catch (firstErr) {
      if (req.geminiConfig.lastInteractionId) {
        interaction = await invokeModel(undefined, true);
      } else {
        throw firstErr;
      }
    }

    const rawText = extractTextFromInteraction(interaction);
    let plan: CutPlan;
    try {
      plan = validateCutPlan(extractJsonObject(rawText), ctx);
    } catch (valErr) {
      req.onProgress?.(88, 'Validiere Schnittplan-Zeitstempel…');
      const hint = valErr instanceof Error ? valErr.message : 'Ungültiges JSON';
      interaction = await invokeModel(hint, true);
      const retryText = extractTextFromInteraction(interaction);
      plan = validateCutPlan(extractJsonObject(retryText), ctx);
    }

    if (!plan.autoColorGrade) {
      plan.autoColorGrade = vision.suggestedGrade;
    }

    req.onProgress?.(100, 'Schnittplan validiert');
    return {
      plan,
      refs,
      engine: 'gemini-bridge',
      interactionId: (interaction as { id?: string })?.id || undefined,
      dspSummary: dsp.summaryNote,
      subjectFocus: vision.subjectFocus,
    };
  } catch (err) {
    if (err instanceof CutPlanValidationError) {
      throw err;
    }
    throw new Error(formatGeminiError(err));
  }
}
