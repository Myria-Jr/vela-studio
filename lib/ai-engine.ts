import { GoogleGenAI } from '@google/genai';
import {
  CUT_PLAN_JSON_SCHEMA,
  extractJsonObject,
  normalizeSegments,
  validateCutPlan,
} from '../src/bridge/cutPlanSchema.ts';
import type {
  BridgeAssetRef,
  CutCaptionPreset,
  CutPlan,
  CutPlanOverlay,
  CutPlanSegment,
  CutPlanTranscriptLine,
  OverlayAnimIn,
} from '../src/bridge/cutPlan.types.ts';
import {
  applySegmentDirectives,
  parsePromptDirectives,
} from '../src/bridge/promptDirectiveParser.ts';
import { resolveApiBase } from '../src/services/cloudSyncService.ts';
import type { GeminiModelId } from '../src/types/edl.ts';
import {
  classifySegmentsWithVelaV5,
  classifiedSegmentsToCutPlan,
  type VelaModelLoadProgress,
} from './velaOnnxEngine.ts';

// ---------------------------------------------------------------------------
// Public Modular AI Engine Contract (ready for custom ONNX / endpoint models)
// ---------------------------------------------------------------------------

export interface TranscriptWord {
  w: string;
  start: number;
  end: number;
}

export interface TranscriptSegmentInput {
  start: number;
  end: number;
  text: string;
  words?: TranscriptWord[];
}

export interface TranscriptData {
  language?: string;
  segments: TranscriptSegmentInput[];
  source: 'groq-whisper' | 'gemini-stt' | 'embedded' | 'none';
}

export interface AudioAnalysisMeta {
  duration: number;
  speechSegments: Array<{ start: number; end: number; reason?: string }>;
  removedFillersCount?: number;
  estimatedBpm?: number;
  musicBeats?: number[];
  bestHookWindow?: { start: number; end: number; score: number } | null;
  usableStart?: number;
  usableEnd?: number;
  refs?: BridgeAssetRef[];
  previousPlan?: CutPlan | null;
  suggestedGrade?: CutPlan['autoColorGrade'];
}

export type AiProviderId = 'vela-v5-onnx' | 'groq' | 'gemini' | 'local-dsp' | (string & {});

export interface AiPlanOptions {
  /** Preferred engine provider ('vela-v5-onnx' | 'groq' | 'gemini' | 'local-dsp' or custom registered id). */
  provider?: AiProviderId;
  /** Optional browser-supplied Groq API key (when not configured as server env var). */
  groqApiKey?: string;
  /** Optional browser-supplied Google Gemini API key. */
  geminiApiKey?: string;
  geminiModel?: GeminiModelId;
  allowColdOpenHook?: boolean;
  onProgress?: (pct: number, stage: string) => void;
  onModelProgress?: (p: VelaModelLoadProgress) => void;
}

export interface AiPlanCallInput {
  transcript: TranscriptData;
  audioMeta: AudioAnalysisMeta;
  prompt: string;
  options: AiPlanOptions;
}

export interface AiCutPlannerProvider {
  id: AiProviderId;
  label: string;
  requiresApiKey: boolean;
  description: {
    de: string;
    en: string;
  };
  planCuts: (input: AiPlanCallInput) => Promise<CutPlan>;
}

const REGISTRY = new Map<string, AiCutPlannerProvider>();

function detectCaptionPreset(
  prompt: string,
  fallback: CutCaptionPreset = 'tiktok-pop'
): CutCaptionPreset {
  const p = prompt.toLowerCase();
  if (p.includes('gaming') || p.includes('leak') || p.includes('bold') || p.includes('uppercase')) {
    return 'gaming-bold';
  }
  if (p.includes('minimal') || p.includes('klein') || p.includes('vlog') || p.includes('lower')) {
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

function snapToBeat(t: number, beats: number[], maxDeltaSec = 0.22): number {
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

function toCutPlanTranscript(transcript: TranscriptData): CutPlanTranscriptLine[] {
  return (transcript.segments || [])
    .map((s) => ({
      start: s.start,
      end: s.end,
      text: s.text.trim(),
      words: s.words?.length ? s.words : undefined,
    }))
    .filter((s) => s.text.length > 0 && s.end > s.start);
}

// ---------------------------------------------------------------------------
// Built-in Provider 1: Local Deterministic Audio-DSP (Honest Offline Engine)
// ---------------------------------------------------------------------------

export const localDspProvider: AiCutPlannerProvider = {
  id: 'local-dsp',
  label: 'Lokale Audio-DSP Analyse',
  requiresApiKey: false,
  description: {
    de: '100 % lokal im Browser: schneidet Sprechpausen per Audio-Pegel (RMS) und wendet Regie-Befehle an — ohne Transkript-Erfindung.',
    en: '100% local in-browser engine: trims pauses via audio RMS analysis and applies explicit prompt directives without fabricating transcripts.',
  },
  async planCuts({ transcript, audioMeta, prompt, options }) {
    const D = Math.max(0.5, audioMeta.duration);
    const refs = audioMeta.refs || [];
    const previousPlan = audioMeta.previousPlan || null;
    const pLower = prompt.toLowerCase();
    const usableStart = audioMeta.usableStart ?? 0;
    const usableEnd = audioMeta.usableEnd ?? D;

    options.onProgress?.(68, 'Lokale Audio-DSP plant Schnitte & Übergänge…');

    let baseTranscript: CutPlanTranscriptLine[] = toCutPlanTranscript(transcript);
    if (baseTranscript.length === 0 && previousPlan?.transcript?.length) {
      baseTranscript = previousPlan.transcript;
    }

    const directives = parsePromptDirectives(prompt, D, refs, baseTranscript);
    if (directives.explicitTranscript?.length) {
      baseTranscript = directives.explicitTranscript;
    }

    let keepSegments: CutPlanSegment[] = [];
    const wantsFreshCut =
      !previousPlan ||
      pLower.includes('neu') ||
      pLower.includes('reset') ||
      pLower.includes('pausen') ||
      pLower.includes('schneid') ||
      directives.removeRanges.length > 0 ||
      directives.speedRanges.length > 0;

    if (!wantsFreshCut && previousPlan) {
      keepSegments = previousPlan.keepSegments.map((s) => ({ ...s }));
    } else {
      keepSegments = (audioMeta.speechSegments || [])
        .map((s) => ({
          start: Math.max(usableStart, s.start),
          end: Math.min(usableEnd, s.end),
          reason: s.reason || 'Aktive Sprachpassage (Audio-RMS)',
        }))
        .filter((s) => s.end - s.start >= 0.25);

      if (keepSegments.length === 0) {
        keepSegments = [
          {
            start: usableStart,
            end: Math.max(usableStart + 0.5, usableEnd),
            reason: 'Durchgehender Take',
          },
        ];
      }

      keepSegments = applySegmentDirectives(
        keepSegments,
        directives.speedRanges,
        directives.removeRanges
      );

      const wantsHook =
        options.allowColdOpenHook !== false &&
        (pLower.includes('hook') ||
          pLower.includes('viral') ||
          pLower.includes('reel') ||
          pLower.includes('shorts') ||
          pLower.includes('tiktok'));

      if (wantsHook && audioMeta.bestHookWindow && audioMeta.bestHookWindow.start > 3.2) {
        keepSegments.unshift({
          start: audioMeta.bestHookWindow.start,
          end: audioMeta.bestHookWindow.end,
          reason: `Stärkste Audio-Passage vorangestellt`,
        });
      }
    }

    if (keepSegments.length === 0) {
      keepSegments = [
        { start: usableStart, end: Math.max(usableStart + 0.5, usableEnd), reason: 'Durchgehender Take' },
      ];
    }
    keepSegments = normalizeSegments(keepSegments, D);

    // Honest subtitle policy: NEVER invent placeholder "Take 1" strings when no real transcript exists!
    const wantsNoCaptions =
      pLower.includes('keine untertitel') ||
      pLower.includes('ohne untertitel') ||
      pLower.includes('no captions');
    const captionLines =
      wantsNoCaptions || baseTranscript.length === 0
        ? []
        : baseTranscript.map((l) => ({ start: l.start, end: l.end, text: l.text }));

    const animCycle: OverlayAnimIn[] = ['pop', 'slide-up', 'zoom-in', 'slide-left', 'fade'];
    const beats = audioMeta.musicBeats || [];
    const overlays: CutPlanOverlay[] = directives.overlayPlacements.map((pl, idx) => {
      const snapped = snapToBeat(pl.start, beats, 0.22);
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

    const zooms: Array<{ start: number; end: number; scale: number }> = [];
    if (!pLower.includes('kein zoom') && !pLower.includes('no zoom')) {
      for (let i = 0; i < Math.min(5, keepSegments.length); i += 2) {
        const seg = keepSegments[i];
        const dur = seg.end - seg.start;
        if (dur >= 1.2) {
          const zStart = Number((seg.start + 0.15).toFixed(2));
          const zEnd = Number(Math.min(seg.end - 0.1, zStart + 1.4).toFixed(2));
          if (zEnd - zStart >= 0.6) {
            zooms.push({ start: zStart, end: zEnd, scale: i % 4 === 0 ? 1.11 : 1.08 });
          }
        }
      }
    }

    const musicRef = refs.find((r) => r.role === 'music')?.ref;
    const quieterMusic = pLower.includes('musik leiser') || pLower.includes('subtle music');
    const louderMusic = pLower.includes('musik lauter') || pLower.includes('louder music');
    const baseMusicDb = previousPlan?.audio.musicGainDb ?? -16;
    const musicGainDb = quieterMusic
      ? Math.max(-28, baseMusicDb - 4)
      : louderMusic
      ? Math.min(-6, baseMusicDb + 4)
      : -16;

    const totalKept = keepSegments.reduce((acc, s) => acc + (s.end - s.start), 0);
    const removedSec = Math.max(0, D - totalKept);
    const presetId = detectCaptionPreset(prompt, previousPlan?.captions.presetId ?? 'tiktok-pop');

    const summaryNotes = [
      removedSec > 0.25
        ? `${removedSec.toFixed(1)}s leise Passagen per Audio-DSP entfernt`
        : 'Schnittgrenzen gesetzt',
      captionLines.length > 0
        ? `${captionLines.length} Untertitelzeilen synchronisiert`
        : 'ohne erfundene Untertitel (kein KI-Transkript aktiv)',
      overlays.length > 0 ? `${overlays.length} Einblendung(en) platziert` : null,
      musicRef ? `Musik auf ${musicGainDb} dB mit Auto-Ducking` : 'Stimm-Clarity & −14 LUFS',
    ]
      .filter(Boolean)
      .join(', ');

    const rawPlan: CutPlan = {
      title: 'Lokaler Audio-DSP Schnittplan',
      summary: `${summaryNotes}.`,
      transcript: baseTranscript,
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
        voiceGainDb: 2.0,
        voiceClarity: true,
        musicRef,
        musicGainDb,
        duckUnderSpeech: true,
        duckDb: -11,
        musicFadeIn: 1.0,
        musicFadeOut: 1.8,
        targetLufs: -14,
      },
      zooms,
      coldOpenHook: audioMeta.bestHookWindow
        ? { start: audioMeta.bestHookWindow.start, end: audioMeta.bestHookWindow.end }
        : undefined,
      autoColorGrade: audioMeta.suggestedGrade,
    };

    return validateCutPlan(rawPlan, { mainDuration: D, refs });
  },
};

// ---------------------------------------------------------------------------
// Built-in Provider 2: Groq Whisper + Llama 3.3 (/api/ai-edit)
// ---------------------------------------------------------------------------

export const groqProvider: AiCutPlannerProvider = {
  id: 'groq',
  label: 'Groq Whisper + Llama 3.3',
  requiresApiKey: true,
  description: {
    de: 'Nutzt `/api/ai-edit` mit Groq Whisper (`whisper-large-v3-turbo`) & Llama 3.3 (`70B`) für echte Transkription und präzise Schnittplanung.',
    en: 'Uses `/api/ai-edit` with Groq Whisper (`whisper-large-v3-turbo`) & Llama 3.3 (`70B`) for real transcription and cut planning.',
  },
  async planCuts({ transcript, audioMeta, prompt, options }) {
    options.onProgress?.(65, 'Groq Llama 3.3 plant Schnitte & Untertitel…');

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options.groqApiKey?.trim()) {
      headers['x-groq-api-key'] = options.groqApiKey.trim();
    }

    const res = await fetch(`${resolveApiBase()}/api/ai-edit`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        mode: 'plan',
        transcript: {
          language: transcript.language || 'de',
          segments: toCutPlanTranscript(transcript),
        },
        audioMeta: {
          duration: audioMeta.duration,
          speechSegments: audioMeta.speechSegments,
          musicBeats: audioMeta.musicBeats || [],
          bestHookWindow: audioMeta.bestHookWindow || null,
          refs: audioMeta.refs || [],
          previousPlan: audioMeta.previousPlan || null,
        },
        prompt,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      code?: string;
      message?: string;
      plan?: unknown;
    };

    if (!res.ok) {
      throw new Error(
        payload.message || `Groq Schnittplanung fehlgeschlagen (HTTP ${res.status}).`
      );
    }

    const validated = validateCutPlan(payload.plan, {
      mainDuration: audioMeta.duration,
      refs: audioMeta.refs || [],
    });
    if (!validated.autoColorGrade && audioMeta.suggestedGrade) {
      validated.autoColorGrade = audioMeta.suggestedGrade;
    }
    return validated;
  },
};

// ---------------------------------------------------------------------------
// Built-in Provider 3: Google Gemini BYOK (@google/genai)
// ---------------------------------------------------------------------------

export const geminiProvider: AiCutPlannerProvider = {
  id: 'gemini',
  label: 'Google Gemini API (Eigener Key)',
  requiresApiKey: true,
  description: {
    de: 'Verwendet deinen eigenen kostenlosen Google AI Studio API-Schlüssel direkt aus dem Browser für Transkript- & Schnittplanung.',
    en: 'Uses your personal Google AI Studio API key directly from the browser for multimodal cut planning.',
  },
  async planCuts({ transcript, audioMeta, prompt, options }) {
    const key = options.geminiApiKey?.trim();
    if (!key) {
      throw new Error(
        'Kein Gemini API-Schlüssel hinterlegt. Bitte unter „Engine-Einstellungen“ eintragen oder auf Groq / Lokale DSP wechseln.'
      );
    }

    options.onProgress?.(68, 'Google Gemini plant Schnittplan & Timing…');
    const ai = new GoogleGenAI({ apiKey: key });
    const model = options.geminiModel || 'gemini-4-hydrogen';
    const refs = audioMeta.refs || [];
    const lines = toCutPlanTranscript(transcript);

    const sysInstruction = `Du bist der Schnitt-Planer von Vela Studio. Erstelle ausschließlich valides JSON nach Schema.
Erfinde KEINE Untertitel, wenn transcript leer ist. Alle Zeiten strikt zwischen 0 und ${audioMeta.duration.toFixed(2)}s.`;

    const inputText = JSON.stringify({
      duration: audioMeta.duration,
      prompt,
      transcript: lines,
      speechSegments: audioMeta.speechSegments,
      musicBeats: audioMeta.musicBeats || [],
      refs,
      previousPlan: audioMeta.previousPlan || null,
    });

    const interaction = await ai.interactions.create({
      model,
      system_instruction: sysInstruction,
      input: inputText,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: CUT_PLAN_JSON_SCHEMA,
      } as never,
    });

    const obj = interaction as {
      output_text?: string | null;
      steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
    };
    let rawText = obj?.output_text || '';
    if (!rawText && obj?.steps) {
      for (let i = obj.steps.length - 1; i >= 0; i--) {
        const c = obj.steps[i]?.content?.find((b) => b.type === 'text' && b.text);
        if (c?.text) {
          rawText = c.text;
          break;
        }
      }
    }

    const validated = validateCutPlan(extractJsonObject(rawText), {
      mainDuration: audioMeta.duration,
      refs,
    });
    if (!validated.autoColorGrade && audioMeta.suggestedGrade) {
      validated.autoColorGrade = audioMeta.suggestedGrade;
    }
    return validated;
  },
};

export const velaV5OnnxProvider: AiCutPlannerProvider = {
  id: 'vela-v5-onnx',
  label: 'Vela AI v5 (myriaaa/vela-ai-v5 · ONNX)',
  requiresApiKey: false,
  description: {
    de: 'Lädt dein selbst trainiertes Modell myriaaa/vela-ai-v5 (q8 ONNX) dynamisch im Browser und klassifiziert CUT, KEEP, ZOOM, OVERLAY, SPEED_2X & BROLL.',
    en: 'Dynamically loads your self-trained myriaaa/vela-ai-v5 (q8 ONNX) model in-browser to classify CUT, KEEP, ZOOM, OVERLAY, SPEED_2X & BROLL.',
  },
  async planCuts({ transcript, audioMeta, prompt, options }) {
    const summary = await classifySegmentsWithVelaV5(transcript.segments, {
      userPrompt: prompt,
      onModelProgress: options.onModelProgress,
    });
    return classifiedSegmentsToCutPlan(summary.segments, audioMeta, prompt);
  },
};

// Register default built-in providers
REGISTRY.set(velaV5OnnxProvider.id, velaV5OnnxProvider);
REGISTRY.set(groqProvider.id, groqProvider);
REGISTRY.set(geminiProvider.id, geminiProvider);
REGISTRY.set(localDspProvider.id, localDspProvider);

// ---------------------------------------------------------------------------
// Public Registry & Pluggable Interface for Custom / Self-Trained Models
// ---------------------------------------------------------------------------

/**
 * Registers a custom AI cut-planning provider (e.g. self-trained ONNX model via
 * `@huggingface/transformers`, local WebGPU model, or a self-hosted inference endpoint).
 *
 * Example:
 * ```ts
 * import { registerAiProvider, analyzeAndPlanCuts } from './lib/ai-engine';
 *
 * registerAiProvider({
 *   id: 'my-onnx-cutter',
 *   label: 'Eigenes ONNX-Modell',
 *   requiresApiKey: false,
 *   description: { de: 'Lokal trainiertes Schnittmodell', en: 'Custom local model' },
 *   async planCuts({ transcript, audioMeta, prompt }) {
 *     // Run inference & return a valid CutPlan object
 *     ...
 *   },
 * });
 * ```
 */
export function registerAiProvider(provider: AiCutPlannerProvider): void {
  REGISTRY.set(provider.id, provider);
}

export function unregisterAiProvider(id: string): void {
  REGISTRY.delete(id);
}

export function getRegisteredAiProviders(): AiCutPlannerProvider[] {
  return Array.from(REGISTRY.values());
}

/** Convenience factory to connect any external/self-hosted model HTTP endpoint in a few lines. */
export function createCustomHttpAiProvider(cfg: {
  id: string;
  label: string;
  endpointUrl: string;
  headers?: Record<string, string>;
  description?: { de: string; en: string };
}): AiCutPlannerProvider {
  return {
    id: cfg.id,
    label: cfg.label,
    requiresApiKey: false,
    description: cfg.description || {
      de: 'Eigener Endpunkt / selbst trainiertes Modell',
      en: 'Custom HTTP inference endpoint',
    },
    async planCuts({ transcript, audioMeta, prompt }) {
      const resp = await fetch(cfg.endpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(cfg.headers || {}) },
        body: JSON.stringify({ transcript, audioMeta, prompt }),
      });
      if (!resp.ok) {
        throw new Error(`Custom AI Provider Fehler (${resp.status})`);
      }
      const json = await resp.json();
      return validateCutPlan(json.plan ?? json, {
        mainDuration: audioMeta.duration,
        refs: audioMeta.refs || [],
      });
    },
  };
}

/**
 * Main entry point used by Vela Studio's editor pipeline.
 * Separates speech/audio analysis cleanly from the cut decision engine so any AI provider
 * (`groq`, `gemini`, `local-dsp`, or a self-trained ONNX/Transformers.js model) can be swapped freely.
 */
export async function analyzeAndPlanCuts(
  transcript: TranscriptData,
  audioMeta: AudioAnalysisMeta,
  prompt: string,
  options: AiPlanOptions = {}
): Promise<CutPlan> {
  const { plan } = await analyzeAndPlanCutsDetailed(transcript, audioMeta, prompt, options);
  return plan;
}

export async function analyzeAndPlanCutsDetailed(
  transcript: TranscriptData,
  audioMeta: AudioAnalysisMeta,
  prompt: string,
  options: AiPlanOptions = {}
): Promise<{ plan: CutPlan; providerId: string; providerLabel: string }> {
  const chosenId = options.provider || 'local-dsp';
  const provider = REGISTRY.get(chosenId);
  if (!provider) {
    throw new Error(`Unbekannter KI-Provider "${chosenId}". Verfügbar: ${Array.from(REGISTRY.keys()).join(', ')}`);
  }

  const plan = await provider.planCuts({
    transcript,
    audioMeta,
    prompt,
    options,
  });

  return {
    plan,
    providerId: provider.id,
    providerLabel: provider.label,
  };
}
