import { GoogleGenAI } from '@google/genai';
import {
  analyzeAndPlanCutsDetailed,
  type AudioAnalysisMeta,
  type TranscriptData,
} from '../../lib/ai-engine.ts';
import {
  classifySegmentsWithVelaV5,
  classifiedSegmentsToCutPlan,
  type VelaClassificationSummary,
  type VelaModelLoadProgress,
} from '../../lib/velaOnnxEngine.ts';
import type { StudioEngineModelId } from '../billing/plans.ts';
import { analyzeAudioDsp, type DspAnalysisResult } from '../engine/dspAnalyzer.ts';
import { analyzeVideoVision, type VisionAnalysisResult } from '../engine/visionAnalyzer.ts';
import { resolveApiBase } from '../services/cloudSyncService.ts';
import type { MediaAsset } from '../types/editor.ts';
import type { GeminiConfig } from '../types/edl.ts';
import { extractMono16kFloat32, extractMonoMp3Base64 } from './audioExtractor.ts';
import type { BridgeAssetRef, CutPlan, CutPlanTranscriptLine } from './cutPlan.types.ts';
import { transcribeAudioWithGemini } from './speechTranscriber.ts';

export type PipelineStageKey = 'extract' | 'transcribe' | 'model' | 'plan' | 'render';
export type PipelineStageStatus = 'pending' | 'running' | 'done' | 'skipped' | 'error';

export interface PipelineStageState {
  key: PipelineStageKey;
  label: string;
  detail: string;
  status: PipelineStageStatus;
  progressPct: number;
}

export class MissingApiKeyError extends Error {
  provider: StudioEngineModelId;
  constructor(message: string, provider: StudioEngineModelId) {
    super(message);
    this.name = 'MissingApiKeyError';
    this.provider = provider;
  }
}

export interface PlanCutRequest {
  prompt: string;
  mainAsset: MediaAsset;
  overlayAssets: MediaAsset[];
  musicAsset?: MediaAsset;
  previousPlan?: CutPlan | null;
  geminiConfig: GeminiConfig;
  selectedModel?: StudioEngineModelId;
  sttMode?: 'whisper-onnx' | 'groq-whisper';
  hfToken?: string;
  language?: 'de' | 'en';
  captionHighlightColor?: string;
  allowHook?: boolean;
  onProgress?: (pct: number, stage: string) => void;
  onModelProgress?: (p: VelaModelLoadProgress) => void;
  onStageEvent?: (
    key: PipelineStageKey,
    status: PipelineStageStatus,
    detail: string,
    pct: number
  ) => void;
}

export interface PlanCutResult {
  plan: CutPlan;
  refs: BridgeAssetRef[];
  engine: 'gemini-bridge' | 'local-neural';
  providerId: string;
  providerLabel: string;
  dspSummary?: string;
  subjectFocus?: { x: number; y: number };
  velaClassification?: VelaClassificationSummary;
  audioMeta?: AudioAnalysisMeta;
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

function buildAudioMeta(
  mainAsset: MediaAsset,
  refs: BridgeAssetRef[],
  dsp: DspAnalysisResult,
  vision: VisionAnalysisResult,
  previousPlan?: CutPlan | null
): AudioAnalysisMeta {
  return {
    duration: Math.max(1, mainAsset.duration),
    speechSegments: dsp.speechSegments.map((s) => ({
      start: s.start,
      end: s.end,
      reason: s.reason,
    })),
    removedFillersCount: dsp.removedFillersCount,
    estimatedBpm: dsp.estimatedBpm,
    musicBeats: dsp.musicBeats,
    bestHookWindow: dsp.bestHookWindow
      ? {
          start: dsp.bestHookWindow.start,
          end: dsp.bestHookWindow.end,
          score: dsp.bestHookWindow.score,
        }
      : null,
    usableStart: vision.usableStart,
    usableEnd: vision.usableEnd,
    refs,
    previousPlan: previousPlan || null,
    suggestedGrade: vision.suggestedGrade,
  };
}

/** Convenience wrapper used in automated offline tests to run local DSP via `lib/ai-engine.ts`. */
export async function buildSmartLocalCutPlan(
  req: Omit<PlanCutRequest, 'geminiConfig' | 'onProgress' | 'onStageEvent'>,
  refs: BridgeAssetRef[],
  dsp?: DspAnalysisResult,
  vision?: VisionAnalysisResult
): Promise<CutPlan> {
  const pLower = req.prompt.toLowerCase();
  const computedDsp =
    dsp ||
    analyzeAudioDsp(req.mainAsset, req.musicAsset, {
      tight: pLower.includes('schnell') || pLower.includes('tight') || pLower.includes('tiktok'),
    });
  const computedVision: VisionAnalysisResult = vision || {
    usableStart: 0,
    usableEnd: req.mainAsset.duration,
    sceneCuts: [],
    subjectFocus: { x: 0, y: 0 },
    meanLuma: 120,
    suggestedGrade: { exposure: 0, contrast: 8, shadows: 4, saturation: 2 },
  };
  const segs = req.mainAsset.transcriptSegments || [];
  const transcript: TranscriptData = {
    language: 'de',
    source: segs.length > 0 ? 'embedded' : 'none',
    segments: segs.map((s) => ({
      start: s.start,
      end: s.end,
      text: s.text,
      words: s.words.map((w) => ({
        w: w.word,
        start: Number((s.start + w.startOffset).toFixed(2)),
        end: Number((s.start + w.endOffset).toFixed(2)),
      })),
    })),
  };
  const { plan } = await analyzeAndPlanCutsDetailed(
    transcript,
    buildAudioMeta(req.mainAsset, refs, computedDsp, computedVision, req.previousPlan),
    req.prompt,
    { provider: 'local-dsp', allowColdOpenHook: req.allowHook }
  );
  return plan;
}

async function transcribeWithGroqEndpoint(
  audioBase64: string,
  mimeType: string,
  groqApiKey?: string
): Promise<TranscriptData> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (groqApiKey?.trim()) {
    headers['x-groq-api-key'] = groqApiKey.trim();
  }

  const res = await fetch(`${resolveApiBase()}/api/ai-edit`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      mode: 'transcribe',
      audioBase64,
      mimeType,
    }),
  });

  const payload = (await res.json().catch(() => ({}))) as {
    code?: string;
    message?: string;
    transcript?: TranscriptData;
  };

  if (res.status === 503 && payload.code === 'MISSING_GROQ_KEY') {
    throw new MissingApiKeyError(
      payload.message ||
        'Kein GROQ_API_KEY auf dem Server hinterlegt. Trage deinen kostenlosen Groq-Key ein oder wechsle auf Lokale Audio-DSP.',
      'groq-cloud'
    );
  }
  if (!res.ok) {
    throw new Error(
      payload.message || `Whisper-Transkription fehlgeschlagen (HTTP ${res.status}).`
    );
  }

  const rawSegs = payload.transcript?.segments || [];
  return {
    language: payload.transcript?.language || 'de',
    source: 'groq-whisper',
    segments: rawSegs.map((s) => ({
      start: Number(s.start),
      end: Number(s.end),
      text: String(s.text || '').trim(),
      words: s.words,
    })),
  };
}

export async function planCutWithBridge(req: PlanCutRequest): Promise<PlanCutResult> {
  const refs = buildBridgeAssetRefs(req.mainAsset, req.overlayAssets, req.musicAsset);
  const chosenEngine: StudioEngineModelId = req.selectedModel || 'vela-v5-onnx';

  // -------------------------------------------------------------------------
  // STAGE 1: Audio extrahieren (FFmpeg.wasm Single-Threaded Core -> Mono-MP3 32k)
  // -------------------------------------------------------------------------
  req.onStageEvent?.('extract', 'running', 'Extrahiere Mono-MP3 Audiospur via FFmpeg.wasm…', 10);
  req.onProgress?.(14, 'Audio extrahieren: Mono-MP3 (-vn -ac 1 -ar 16000 -b:a 32k)…');

  const pLower = req.prompt.toLowerCase();
  const dsp = analyzeAudioDsp(req.mainAsset, req.musicAsset, {
    tight: pLower.includes('schnell') || pLower.includes('tight') || pLower.includes('tiktok'),
  });
  const vision = await analyzeVideoVision(req.mainAsset);

  const sttMode = req.sttMode || 'whisper-onnx';
  const useLocalWhisperOnnx =
    chosenEngine === 'vela-v5-onnx' &&
    sttMode === 'whisper-onnx' &&
    !(req.mainAsset.transcriptSegments?.length) &&
    typeof window !== 'undefined' &&
    typeof Worker !== 'undefined';

  const needsCloudAudio =
    (chosenEngine === 'groq-cloud' || (chosenEngine === 'vela-v5-onnx' && !useLocalWhisperOnnx)) &&
    !(req.mainAsset.transcriptSegments?.length);

  let localPcm16k: Float32Array | null = null;
  if (useLocalWhisperOnnx) {
    localPcm16k = await extractMono16kFloat32(req.mainAsset, (msg) => {
      req.onStageEvent?.('extract', 'running', msg, 18);
    });
  }

  const extracted = needsCloudAudio
    ? await extractMonoMp3Base64(req.mainAsset, (msg) => {
        req.onStageEvent?.('extract', 'running', msg, 20);
      })
    : {
        wavBase64: null,
        mimeType: 'audio/mpeg',
        durationSec: req.mainAsset.duration,
        byteLength: localPcm16k ? localPcm16k.byteLength : 0,
        method: 'webaudio' as const,
        note: localPcm16k
          ? `Mono 16 kHz PCM extrahiert (${(localPcm16k.length / 16000).toFixed(1)}s)`
          : `${dsp.speechSegments.length} Sprachblöcke lokal gemessen`,
      };

  req.onStageEvent?.(
    'extract',
    'done',
    extracted.note || `${dsp.speechSegments.length} Sprachblöcke erkannt`,
    25
  );

  // -------------------------------------------------------------------------
  // STAGE 2: Transkribieren (Lokal Whisper ONNX im Worker ODER optional Groq Whisper STT)
  // -------------------------------------------------------------------------
  let transcript: TranscriptData = {
    language: req.language || 'de',
    source: 'none',
    segments: [],
  };

  const embeddedSegs = req.mainAsset.transcriptSegments || [];
  if (embeddedSegs.length > 0) {
    transcript = {
      language: req.language || 'de',
      source: 'embedded',
      segments: embeddedSegs.map((s) => ({
        start: s.start,
        end: s.end,
        text: s.text,
        words: s.words.map((w) => ({
          w: w.word,
          start: Number((s.start + w.startOffset).toFixed(2)),
          end: Number((s.start + w.endOffset).toFixed(2)),
        })),
      })),
    };
    req.onStageEvent?.(
      'transcribe',
      'done',
      `${transcript.segments.length} bestehende Transkriptzeilen geladen`,
      48
    );
  } else if (useLocalWhisperOnnx) {
    if (!localPcm16k) {
      throw new Error(
        'Dieses Video enthält keine decodierbare Audiospur für die lokale Whisper-ONNX-Transkription.'
      );
    }
    req.onStageEvent?.(
      'transcribe',
      'running',
      'Lokal: Whisper ONNX (Web Worker) erstellt Wort-Timestamps…',
      34
    );
    const { transcribeAudioInWorker } = await import('../workers/velaAiWorkerClient.ts');
    const sttRes = await transcribeAudioInWorker({
      audioFloat32: localPcm16k,
      language: req.language || 'de',
      hfToken: req.hfToken || req.geminiConfig.hfToken,
      onProgress: (p) => {
        req.onModelProgress?.(p);
        const pct = Math.round(28 + (p.progress / 100) * 18);
        req.onStageEvent?.(
          'transcribe',
          'running',
          `Whisper ONNX (${Math.round(p.progress)}%)…`,
          pct
        );
      },
    });
    transcript = {
      language: sttRes.language,
      source: 'embedded',
      segments: sttRes.segments,
    };
    req.onStageEvent?.(
      'transcribe',
      'done',
      `${transcript.segments.length} Sätze & Wort-Timestamps via Whisper ONNX erkannt`,
      48
    );
  } else if (chosenEngine === 'groq-cloud' || chosenEngine === 'vela-v5-onnx') {
    req.onStageEvent?.('transcribe', 'running', 'Groq Whisper (whisper-large-v3-turbo) transkribiert…', 34);
    req.onProgress?.(36, 'Transkribieren: Groq Whisper Large v3 Turbo…');

    if (extracted.wavBase64) {
      transcript = await transcribeWithGroqEndpoint(
        extracted.wavBase64,
        extracted.mimeType,
        req.geminiConfig.groqApiKey
      );
      req.onStageEvent?.(
        'transcribe',
        'done',
        transcript.segments.length > 0
          ? `${transcript.segments.length} Sätze & Wort-Timestamps via Groq Whisper erkannt (${transcript.language})`
          : 'Keine Sprache in der Audiospur erkannt',
        48
      );
    } else {
      // No audio track in file -> check whether GROQ_API_KEY exists before planning
      const probe = await fetch(`${resolveApiBase()}/api/ai-edit`).catch(() => null);
      const probeJson = probe
        ? ((await probe.json().catch(() => ({}))) as { configured?: boolean })
        : {};
      if (!probeJson.configured && !req.geminiConfig.groqApiKey?.trim()) {
        throw new MissingApiKeyError(
          'Kein GROQ_API_KEY auf Vercel oder im Browser hinterlegt. Trage einen Key ein oder nutze die lokale Audio-DSP-Analyse.',
          chosenEngine
        );
      }
      if (chosenEngine === 'vela-v5-onnx') {
        throw new Error(
          'Dieses Video enthält keine decodierbare Audiospur. myriaaa/vela-ai-v5 benötigt echte Whisper-Sprachsegmente.'
        );
      }
      req.onStageEvent?.(
        'transcribe',
        'skipped',
        'Video enthält keine decodierbare Audiospur — plane ohne Transkript.',
        48
      );
    }
  } else if (chosenEngine === 'gemini-byok') {
    if (!req.geminiConfig.apiKey.trim()) {
      throw new MissingApiKeyError(
        'Kein Google Gemini API-Schlüssel hinterlegt. Bitte in den Einstellungen eintragen oder auf Lokale Audio-DSP wechseln.',
        'gemini-byok'
      );
    }
    req.onStageEvent?.('transcribe', 'running', 'Google Gemini transkribiert Audiospur…', 38);
    const ai = new GoogleGenAI({ apiKey: req.geminiConfig.apiKey.trim() });
    const lines: CutPlanTranscriptLine[] = await transcribeAudioWithGemini(
      ai,
      req.mainAsset,
      req.onProgress
    );
    transcript = {
      language: 'de',
      source: lines.length > 0 ? 'gemini-stt' : 'none',
      segments: lines.map((l) => ({ start: l.start, end: l.end, text: l.text, words: l.words })),
    };
    req.onStageEvent?.(
      'transcribe',
      'done',
      `${lines.length} Transkriptzeilen über Gemini erfasst`,
      55
    );
  } else {
    req.onStageEvent?.(
      'transcribe',
      'skipped',
      'Übersprungen (Lokale Audio-DSP ohne Sprach-API)',
      55
    );
  }

  // -------------------------------------------------------------------------
  // STAGE 3: myriaaa/vela-ai-v5 ONNX Klassifizierung & Schnittplanung
  // -------------------------------------------------------------------------
  const audioMeta = buildAudioMeta(req.mainAsset, refs, dsp, vision, req.previousPlan);

  if (chosenEngine === 'vela-v5-onnx') {
    req.onStageEvent?.(
      'model',
      'running',
      'Lade myriaaa/vela-ai-v5 (ONNX q8) von Hugging Face…',
      55
    );
    req.onProgress?.(55, 'Lade myriaaa/vela-ai-v5 (ONNX)…');

    const summary = await classifySegmentsWithVelaV5(transcript.segments, {
      userPrompt: req.prompt,
      hfToken: req.hfToken || req.geminiConfig.hfToken,
      onModelProgress: (p) => {
        req.onModelProgress?.(p);
        const pct = Math.round(52 + (p.progress / 100) * 24);
        const fileLabel = p.file ? p.file.split('/').pop() : 'ONNX';
        req.onStageEvent?.(
          'model',
          'running',
          `Lade ${fileLabel} (${Math.round(p.progress)}%)…`,
          pct
        );
      },
      onClassifyProgress: (done, total) => {
        const pct = Math.round(76 + (done / Math.max(1, total)) * 12);
        req.onStageEvent?.(
          'model',
          'running',
          `Klassifiziere Segmente (${done}/${total})…`,
          pct
        );
      },
    });

    req.onStageEvent?.(
      'model',
      'done',
      `myriaaa/vela-ai-v5 (${summary.dtype}) · ${summary.segments.length} Segmente ausgewertet`,
      88
    );

    const plan = classifiedSegmentsToCutPlan(summary.segments, audioMeta, req.prompt, {
      captionHighlightColor: req.captionHighlightColor,
    });

    req.onStageEvent?.(
      'plan',
      'done',
      `${plan.keepSegments.length} aktive Segmente für FFmpeg vorbereitet`,
      95
    );

    return {
      plan,
      refs,
      engine: 'local-neural',
      providerId: 'vela-v5-onnx',
      providerLabel: `myriaaa/vela-ai-v5 (${summary.dtype})`,
      dspSummary: dsp.summaryNote,
      subjectFocus: vision.subjectFocus,
      velaClassification: summary,
      audioMeta,
    };
  }

  req.onStageEvent?.(
    'model',
    'skipped',
    'Übersprungen (anderer Provider gewählt)',
    62
  );

  const providerId =
    chosenEngine === 'groq-cloud'
      ? 'groq'
      : chosenEngine === 'gemini-byok'
      ? 'gemini'
      : 'local-dsp';

  req.onStageEvent?.(
    'plan',
    'running',
    `lib/ai-engine.ts (${providerId}) plant Schnitte…`,
    72
  );
  req.onProgress?.(72, 'Schnitte planen…');

  try {
    const detailed = await analyzeAndPlanCutsDetailed(transcript, audioMeta, req.prompt, {
      provider: providerId,
      groqApiKey: req.geminiConfig.groqApiKey,
      geminiApiKey: req.geminiConfig.apiKey,
      geminiModel: req.geminiConfig.model,
      allowColdOpenHook: req.allowHook,
      onProgress: req.onProgress,
    });

    req.onStageEvent?.(
      'plan',
      'done',
      `${detailed.plan.keepSegments.length} Segmente · ${detailed.providerLabel}`,
      100
    );
    req.onProgress?.(100, 'Schnittplan bereit');

    return {
      plan: detailed.plan,
      refs,
      engine: providerId === 'local-dsp' ? 'local-neural' : 'gemini-bridge',
      providerId: detailed.providerId,
      providerLabel: detailed.providerLabel,
      dspSummary: dsp.summaryNote,
      subjectFocus: vision.subjectFocus,
      audioMeta,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/GROQ_API_KEY|Gemini API-Schlüssel|ungültig/i.test(msg)) {
      throw new MissingApiKeyError(msg, chosenEngine);
    }
    throw err;
  }
}
