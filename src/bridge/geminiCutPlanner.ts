import { GoogleGenAI } from '@google/genai';
import { analyzeAudioDsp, DspAnalysisResult } from '../engine/dspAnalyzer.ts';
import { analyzeVideoVision, VisionAnalysisResult } from '../engine/visionAnalyzer.ts';
import {
  extractTextFromInteraction,
  fileToBase64,
  prepareVideoInputBlock,
} from '../engine/geminiBridge.ts';
import type { MediaAsset } from '../types/editor.ts';
import type { GeminiConfig, GeminiModelId } from '../types/edl.ts';
import {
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
    return 'Ungültiger API-Schlüssel in den Engine-Einstellungen. Vela Core v2 bleibt lokal nutzbar.';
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
 * Vela Cut Engine v2 autonomous local planner (runs completely client-side without external keys):
 * Combines 10 ms voice-band DSP (adaptive noise floor, stutter removal, hook scoring, music beat tracking)
 * with Canvas Computer Vision (scene cuts, black edge trimming, subject centroid & exposure balance).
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

  // 1) Combine DSP speech segments with Vision usable bounds
  let keepSegments: CutPlanSegment[] = [];
  const wantsFreshCut =
    !previousPlan || p.includes('neu') || p.includes('reset') || p.includes('pausen') || p.includes('schneid');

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

    // Optional Cold-Open Hook at front if requested or viral pacing detected
    const wantsHook =
      req.allowHook !== false &&
      (p.includes('hook') || p.includes('viral') || p.includes('reel') || p.includes('shorts') || p.includes('tiktok'));
    if (wantsHook && computedDsp.bestHookWindow && keepSegments.length > 0) {
      const hook = computedDsp.bestHookWindow;
      // Avoid duplicating if hook is already inside first 3s
      if (hook.start > 3.2) {
        keepSegments.unshift({
          start: hook.start,
          end: hook.end,
          reason: `Cold-Open Hook (Score ${Math.round(hook.score * 100)} %)`,
        });
      }
    }
  }

  if (keepSegments.length === 0) {
    keepSegments = [{ start: usableStart, end: Math.max(usableStart + 0.5, usableEnd), reason: 'Durchgehender Take' }];
  }
  keepSegments = normalizeSegments(keepSegments, D);

  // 2) Transcript & Word-Synced Captions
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
      : keepSegments.slice(0, 12).map((seg, idx) => ({
          start: seg.start,
          end: Math.min(seg.end, seg.start + Math.min(3.0, seg.end - seg.start)),
          text: `Szene ${idx + 1} · ${mainAsset.name.replace(/\.[^.]+$/, '')}`,
        }));

  const wantsNoCaptions = p.includes('keine untertitel') || p.includes('ohne untertitel') || p.includes('no captions');
  const captionLines = wantsNoCaptions
    ? []
    : transcript.map((t) => ({
        start: t.start,
        end: t.end,
        text: t.text,
      }));

  // 3) Smart Image & B-Roll Overlays aligned to spoken segments + music beats
  const overlayRefs = refs.filter((r) => r.role === 'overlay');
  const wantsFullscreen = p.includes('vollbild') || p.includes('fullscreen');
  const layoutCycle: OverlayLayout[] = wantsFullscreen
    ? ['fullscreen']
    : ['pip-top-right', 'center-card', 'pip-top-left', 'pip-bottom'];
  const animCycle: OverlayAnimIn[] = ['pop', 'slide-up', 'zoom-in', 'slide-left', 'fade'];

  const overlays: CutPlanOverlay[] = overlayRefs.map((ref, idx) => {
    const slotRatio = (idx + 0.55) / (overlayRefs.length + 0.5);
    const targetTime = Math.min(D - 1.1, Math.max(0.35, slotRatio * D));
    const matchedLine =
      transcript.find((l) => targetTime >= l.start - 0.4 && targetTime <= l.end + 0.4) ||
      transcript[Math.min(transcript.length - 1, idx)];
    const rawStart = Math.max(0.25, matchedLine ? matchedLine.start + 0.12 : targetTime);
    const beatSnappedStart = snapTimeToBeat(rawStart, computedDsp.musicBeats, 0.24);
    const start = Number(Math.max(0.2, Math.min(D - 0.8, beatSnappedStart)).toFixed(2));
    const dur = Math.min(3.2, Math.max(1.8, D / Math.max(3, overlayRefs.length * 1.7)));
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
        ? `Synchronisiert mit Sprache${computedDsp.musicBeats.length ? ` & ${computedDsp.estimatedBpm}-BPM-Beat` : ''}: „${matchedLine.text.slice(0, 38)}${matchedLine.text.length > 38 ? '…' : ''}“`
        : `Visuelle Einblendung (${ref.name})`,
    };
  });

  // 4) Vocal peak + scene cut punch-in zooms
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

  const totalKept = keepSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
  const removedSec = Math.max(0, D - totalKept);

  const rawPlan: CutPlan = {
    title: overlayRefs.length > 0 ? 'Vela Engine v2 · Sequenz & Overlays' : 'Vela Engine v2 · Präzisions-Schnitt',
    summary: [
      removedSec > 0.25 ? `${removedSec.toFixed(1)}s Stille & ${computedDsp.removedFillersCount} Fehlstarts entfernt` : 'Saubere Sprachgrenzen gesetzt',
      overlayRefs.length > 0 ? `${overlayRefs.length} Einblendungen animiert platziert` : null,
      captionLines.length > 0 ? `${captionLines.length} Untertitel-Zeilen synchronisiert` : null,
      musicRef ? `Musik (${computedDsp.estimatedBpm} BPM) auf ${musicGainDb} dB mit Auto-Ducking` : 'Stimm-Clarity & −14 LUFS aktiviert',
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
    coldOpenHook: computedDsp.bestHookWindow
      ? { start: computedDsp.bestHookWindow.start, end: computedDsp.bestHookWindow.end }
      : undefined,
    autoColorGrade: vision?.suggestedGrade,
  };

  return validateCutPlan(rawPlan, { mainDuration: D, refs });
}

const CUT_PLANNER_SYSTEM_INSTRUCTION = `Du bist der leitende Schnitt-Compiler von Vela Studio.
Du erhältst neben dem Hauptvideo, optionalen Bildern (image_1, image_2 ...) und optionaler Musik (music_1) zusätzlich exakte Messdaten aus unserer Audio-DSP & Vision-Voranalyse (Sprach-Segmente auf 10 ms, Musik-Beats, Szenenwechsel, beste Hook-Stelle, Belichtung).

Deine Aufgaben:
1. TRANSKRIPTION: Höre jedes gesprochene Wort mit exakten Sekunden-Zeitstempeln (transcript[].words wenn Sprache hörbar ist). Sprache passend zum Video/Nutzer.
2. PRÄZISIONS-SCHNITT (keepSegments): Entferne alle Sprechpausen, Fehlstarts/Stotterer und tote Randsekunden unter Berücksichtigung der DSP-Sprachgrenzen (lasse ~100 ms Atem-Polster, damit nie ein Wort abgehackt wird). Bei Wunsch nach „Hook“/„Viral“ darfst du ein starkes Cold-Open-Segment an den Anfang setzen (coldOpenHook).
3. ANIMIERTE BILDEINBLENDUNGEN (overlays): Analysiere jedes Bild inhaltlich und blende es GENAU an den inhaltlich passenden Aussagen ein (idealerweise auf einen Musik-Beat aus der DSP-Liste). Wähle Layout (pip-top-right, pip-top-left, center-card, pip-bottom, fullscreen), Animation (pop, slide-up, slide-left, zoom-in, fade) und kenBurns: true für statische Fotos.
4. UNTERTITEL (captions): Kurze, kontrastreiche Zeilen (3–7 Wörter) exakt zum Gesagten.
5. AUDIO-MIX (audio): Stimme klar (voiceGainDb +2 bis +4 dB, voiceClarity: true), Musik auf ca. -18 bis -14 dB mit duckUnderSpeech: true und targetLufs: -14.
6. ZOOMS (zooms): Dezente Punch-In-Zooms (1.08–1.15) auf Betonungen und Szenenwechsel.

Gib AUSSCHLIESSLICH valides JSON gemäß Schema aus. Keine Emojis, keine Chatbot-Floskeln.`;

export async function planCutWithBridge(req: PlanCutRequest): Promise<PlanCutResult> {
  const refs = buildBridgeAssetRefs(req.mainAsset, req.overlayAssets, req.musicAsset);
  const ctx = { mainDuration: req.mainAsset.duration, refs };

  // Stage 1 + 2: Local DSP + Computer Vision Pre-Analysis (runs for BOTH local & cloud models!)
  req.onProgress?.(22, 'DSP analysiert Sprachband, Pausen, Stotterer & Musik-Beats…');
  const pLower = req.prompt.toLowerCase();
  const dsp = analyzeAudioDsp(req.mainAsset, req.musicAsset, {
    tight: pLower.includes('schnell') || pLower.includes('tight') || pLower.includes('tiktok'),
  });

  req.onProgress?.(40, 'Vision-Analyse prüft Szenenwechsel, Motiv-Fokus & Belichtung…');
  const vision = await analyzeVideoVision(req.mainAsset);

  const chosenModel = req.selectedModel && req.selectedModel !== 'vela-core'
    ? req.selectedModel
    : req.geminiConfig.model;

  const useLocalOnly =
    req.selectedModel === 'vela-core' ||
    !req.geminiConfig.connected ||
    !req.geminiConfig.apiKey.trim();

  if (useLocalOnly) {
    req.onProgress?.(78, 'Vela Core v2 kompiliert Schnittplan, Overlays & Audio-Mix…');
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

  // Stage 3: Cloud Model Planning grounded with exact DSP + Vision telemetry
  const ai = new GoogleGenAI({ apiKey: req.geminiConfig.apiKey.trim() });
  const inputBlocks: Array<Record<string, unknown>> = [];

  const reuseTurn = Boolean(req.geminiConfig.lastInteractionId && req.previousPlan);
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
        58 + Math.min(12, ovIndex * 3),
        `Übergebe Einblendung ${refEntry.ref} (${ov.name})…`
      );
      if (ov.kind === 'image') {
        const imgBlock = await prepareImageBlock(ov);
        inputBlocks.push({
          type: 'text',
          text: `Einblendungs-Bild [${refEntry.ref}]: "${ov.name}" (${ov.width}x${ov.height}).`,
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
    `DSP Sprach-Segmente (nutze diese genauen Grenzen als Anhaltspunkt): ${JSON.stringify(dsp.speechSegments)}`,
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
    text: `Assets (in overlays[].assetRef und audio.musicRef NUR diese IDs verwenden):\n${assetCatalog}\n\nVoranalysierte Signal- & Bild-Telemetrie:\n${dspTelemetry}${previousContext}\n\nAnweisung: "${req.prompt}"`,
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
    req.onProgress?.(74, `Modell (${chosenModel}) kompiliert den Schnittplan…`);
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
