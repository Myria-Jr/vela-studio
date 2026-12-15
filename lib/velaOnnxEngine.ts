import type { AudioAnalysisMeta, TranscriptSegmentInput, TranscriptWord } from './ai-engine.ts';
import type {
  CutPlan,
  CutPlanOverlay,
  CutPlanSegment,
  CutPlanZoom,
} from '../src/bridge/cutPlan.types.ts';

export type VelaCutLabel = 'CUT' | 'KEEP' | 'ZOOM' | 'OVERLAY' | 'SPEED_2X' | 'BROLL';

export const VELA_CUT_LABELS: VelaCutLabel[] = [
  'CUT',
  'KEEP',
  'ZOOM',
  'OVERLAY',
  'SPEED_2X',
  'BROLL',
];

export const VELA_HF_MODEL_ID = 'myriaaa/vela-ai-v5';

export interface FormattedVelaSegment {
  index: number;
  start: number;
  end: number;
  text: string;
  words?: TranscriptWord[];
  pauseSec: number;
  durationSec: number;
  wps: number;
  isRetake: boolean;
  /** Exact training format: `[PAUSE:X.Xs | DAUER:Y.Ys | WPS:Z.Z | RETAKE:ja/nein] <text>` */
  modelInput: string;
}

export interface VelaLabelScore {
  label: VelaCutLabel;
  score: number;
}

export interface VelaClassifiedSegment extends FormattedVelaSegment {
  label: VelaCutLabel;
  confidence: number;
  scores: VelaLabelScore[];
  userOverride?: boolean;
  overlayBannerText?: string;
  brollPrompt?: string;
  brollAssetId?: string;
  brollSource?: 'flux-schnell' | 'wikimedia-stock' | 'error';
  brollNotice?: string;
  brollError?: string;
}

export interface VelaModelLoadProgress {
  status: string;
  file?: string;
  progress: number;
  loaded?: number;
  total?: number;
}

export interface VelaClassificationSummary {
  modelId: string;
  dtype: 'q8' | 'fp32';
  counts: Record<VelaCutLabel, number>;
  segments: VelaClassifiedSegment[];
}

export function normalizeWordsForRetake(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
}

/**
 * Computes RETAKE=ja when >= 50% of the first 4 normalized words of the current
 * segment also appear in the first 4 normalized words of the next segment.
 */
export function isRetakeSegment(currentText: string, nextText?: string): boolean {
  if (!nextText) return false;
  const firstA = normalizeWordsForRetake(currentText);
  const firstB = normalizeWordsForRetake(nextText);
  if (firstA.length === 0 || firstB.length === 0) return false;

  const pool = [...firstB];
  let matches = 0;
  for (const w of firstA) {
    const idx = pool.indexOf(w);
    if (idx !== -1) {
      matches++;
      pool.splice(idx, 1);
    }
  }
  const denom = Math.min(4, firstA.length);
  return matches / denom >= 0.5;
}

/**
 * Formats Whisper segments strictly matching the training prompt schema:
 * `[PAUSE:X.Xs | DAUER:Y.Ys | WPS:Z.Z | RETAKE:ja/nein] <text>`
 */
export function formatSegmentsForVelaV5(
  segments: TranscriptSegmentInput[]
): FormattedVelaSegment[] {
  const sorted = (segments || [])
    .filter((s) => typeof s.text === 'string' && s.text.trim().length > 0 && s.end > s.start)
    .slice()
    .sort((a, b) => a.start - b.start);

  return sorted.map((seg, i) => {
    const prev = i > 0 ? sorted[i - 1] : null;
    const next = i < sorted.length - 1 ? sorted[i + 1] : undefined;
    const pauseSec = prev ? Math.max(0, seg.start - prev.end) : Math.max(0, seg.start);
    const durationSec = Math.max(0.1, seg.end - seg.start);
    const cleanText = seg.text.trim();
    const wordCount =
      seg.words && seg.words.length > 0
        ? seg.words.length
        : cleanText.split(/\s+/).filter(Boolean).length;
    const wps = wordCount / durationSec;
    const isRetake = isRetakeSegment(cleanText, next?.text);
    const modelInput = `[PAUSE:${pauseSec.toFixed(1)}s | DAUER:${durationSec.toFixed(1)}s | WPS:${wps.toFixed(1)} | RETAKE:${isRetake ? 'ja' : 'nein'}] ${cleanText}`;

    return {
      index: i,
      start: Number(seg.start.toFixed(2)),
      end: Number(seg.end.toFixed(2)),
      text: cleanText,
      words: seg.words,
      pauseSec: Number(pauseSec.toFixed(2)),
      durationSec: Number(durationSec.toFixed(2)),
      wps: Number(wps.toFixed(2)),
      isRetake,
      modelInput,
    };
  });
}

const INDEX_LABEL_FALLBACK: Record<string, VelaCutLabel> = {
  LABEL_0: 'CUT',
  LABEL_1: 'KEEP',
  LABEL_2: 'ZOOM',
  LABEL_3: 'OVERLAY',
  LABEL_4: 'SPEED_2X',
  LABEL_5: 'BROLL',
};

export function normalizeVelaLabel(rawLabel: string): VelaCutLabel {
  const upper = String(rawLabel || '').trim().toUpperCase();
  if ((VELA_CUT_LABELS as string[]).includes(upper)) {
    return upper as VelaCutLabel;
  }
  if (INDEX_LABEL_FALLBACK[upper]) {
    return INDEX_LABEL_FALLBACK[upper];
  }
  return 'KEEP';
}

export function summarizeCounts(
  segments: Array<{ label: VelaCutLabel }>
): Record<VelaCutLabel, number> {
  const counts: Record<VelaCutLabel, number> = {
    CUT: 0,
    KEEP: 0,
    ZOOM: 0,
    OVERLAY: 0,
    SPEED_2X: 0,
    BROLL: 0,
  };
  for (const s of segments) {
    counts[s.label] = (counts[s.label] || 0) + 1;
  }
  return counts;
}

export function buildOverlayBannerText(segmentText: string): string {
  const words = segmentText
    .replace(/[^\p{L}\p{N}\s?!.,:-]/gu, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length <= 6) return words.join(' ');
  return `${words.slice(0, 5).join(' ')}…`;
}

export function buildBrollPromptFromSegment(segmentText: string, userPrompt = ''): string {
  const cleanSeg = segmentText.trim().slice(0, 140);
  const cleanUser = userPrompt.trim().slice(0, 80);
  if (cleanUser) {
    return `Cinematic editorial photography representing "${cleanSeg}", high contrast studio lighting, ultra detailed, ${cleanUser}`;
  }
  return `Cinematic 16:9 editorial b-roll scene illustrating "${cleanSeg}", crisp lighting, natural photography, zero text`;
}

type TextClassifierFn = (
  input: string | string[],
  options?: { top_k?: number | null }
) => Promise<Array<{ label: string; score: number }> | Array<Array<{ label: string; score: number }>>>;

let cachedClassifier: TextClassifierFn | null = null;
let cachedDtype: 'q8' | 'fp32' = 'q8';
let loadingPromise: Promise<{ classifier: TextClassifierFn; dtype: 'q8' | 'fp32' }> | null = null;

function isMissingOnnxError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /404|not found|could not locate|onnx|model_quantized/i.test(msg);
}

/**
 * Dynamically loads `myriaaa/vela-ai-v5` in the browser from Hugging Face Hub using `@huggingface/transformers` (`dtype: "q8"`).
 * Falls back once to `fp32` if `onnx/model.onnx` exists instead of `onnx/model_quantized.onnx`; throws clearly if no ONNX weights exist yet.
 */
export async function loadVelaV5Classifier(
  onProgress?: (p: VelaModelLoadProgress) => void
): Promise<{ classifier: TextClassifierFn; dtype: 'q8' | 'fp32' }> {
  if (cachedClassifier) {
    onProgress?.({ status: 'ready', file: VELA_HF_MODEL_ID, progress: 100 });
    return { classifier: cachedClassifier, dtype: cachedDtype };
  }
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    type TransformersBrowserModule = {
      env?: { allowLocalModels?: boolean; useBrowserCache?: boolean };
      pipeline: (
        task: string,
        model: string,
        options?: Record<string, unknown>
      ) => Promise<unknown>;
    };

    const localUrl =
      typeof window !== 'undefined'
        ? new URL('./transformers/transformers.web.min.js', window.location.href).href
        : '/transformers/transformers.web.min.js';
    const cdnUrl =
      'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.web.min.js';

    let transformers: TransformersBrowserModule;
    try {
      transformers = (await import(/* @vite-ignore */ localUrl)) as TransformersBrowserModule;
    } catch {
      transformers = (await import(/* @vite-ignore */ cdnUrl)) as TransformersBrowserModule;
    }
    if (transformers.env) {
      transformers.env.allowLocalModels = false;
      transformers.env.useBrowserCache = true;
    }

    const progressCallback = (raw: unknown) => {
      const evt = (raw || {}) as {
        status?: string;
        file?: string;
        progress?: number;
        loaded?: number;
        total?: number;
      };
      const pct =
        typeof evt.progress === 'number' && Number.isFinite(evt.progress)
          ? Math.max(0, Math.min(100, evt.progress))
          : evt.loaded && evt.total
          ? Math.max(0, Math.min(100, (evt.loaded / evt.total) * 100))
          : evt.status === 'ready'
          ? 100
          : 8;
      onProgress?.({
        status: evt.status || 'downloading',
        file: evt.file,
        progress: pct,
        loaded: evt.loaded,
        total: evt.total,
      });
    };

    try {
      const pipe = (await transformers.pipeline('text-classification', VELA_HF_MODEL_ID, {
        dtype: 'q8',
        progress_callback: progressCallback,
      })) as unknown as TextClassifierFn;
      cachedClassifier = pipe;
      cachedDtype = 'q8';
      onProgress?.({ status: 'ready', file: 'onnx/model_quantized.onnx', progress: 100 });
      return { classifier: pipe, dtype: 'q8' as const };
    } catch (q8Err) {
      if (isMissingOnnxError(q8Err)) {
        try {
          const pipeFp32 = (await transformers.pipeline('text-classification', VELA_HF_MODEL_ID, {
            dtype: 'fp32',
            progress_callback: progressCallback,
          })) as unknown as TextClassifierFn;
          cachedClassifier = pipeFp32;
          cachedDtype = 'fp32';
          onProgress?.({ status: 'ready', file: 'onnx/model.onnx', progress: 100 });
          return { classifier: pipeFp32, dtype: 'fp32' as const };
        } catch (fp32Err) {
          throw new Error(
            `ONNX-Gewichte für "${VELA_HF_MODEL_ID}" konnten nicht von Hugging Face geladen werden (${
              fp32Err instanceof Error ? fp32Err.message : String(fp32Err)
            }). Stelle sicher, dass "onnx/model_quantized.onnx" (optimum-cli export onnx + q8) im Hugging-Face-Repo hochgeladen ist.`
          );
        }
      }
      throw new Error(
        `Fehler beim Laden von "${VELA_HF_MODEL_ID}": ${
          q8Err instanceof Error ? q8Err.message : String(q8Err)
        }`
      );
    }
  })().finally(() => {
    loadingPromise = null;
  });

  return loadingPromise;
}

/**
 * Classifies real Whisper segments with `myriaaa/vela-ai-v5` directly in the browser.
 * Never returns mock predictions: throws if segments are empty or ONNX loading fails.
 */
export async function classifySegmentsWithVelaV5(
  segments: TranscriptSegmentInput[],
  options?: {
    userPrompt?: string;
    hfToken?: string;
    onModelProgress?: (p: VelaModelLoadProgress) => void;
    onClassifyProgress?: (done: number, total: number) => void;
  }
): Promise<VelaClassificationSummary> {
  const formatted = formatSegmentsForVelaV5(segments);
  if (formatted.length === 0) {
    throw new Error(
      'Keine transkribierten Sprachsegmente vorhanden. myriaaa/vela-ai-v5 benötigt echtes Whisper-Transkript — es werden keine Fake-Schnitte erzeugt.'
    );
  }

  // Prefer dedicated Web Worker in browser so ONNX downloads & inference never freeze the UI
  if (typeof window !== 'undefined' && typeof Worker !== 'undefined') {
    const { classifySegmentsInWorker } = await import(
      '../src/workers/velaAiWorkerClient.ts'
    );
    const workerRes = await classifySegmentsInWorker({
      segments: formatted.map((s) => ({ index: s.index, modelInput: s.modelInput })),
      hfToken: options?.hfToken,
      onProgress: options?.onModelProgress,
      onClassifyProgress: options?.onClassifyProgress,
    });

    const byIndex = new Map(workerRes.results.map((r) => [r.index, r.scores]));
    const classified: VelaClassifiedSegment[] = formatted.map((seg) => {
      const rawRows = byIndex.get(seg.index) || [];
      const scores: VelaLabelScore[] = rawRows
        .map((r) => ({
          label: normalizeVelaLabel(r.label),
          score: Number((r.score || 0).toFixed(4)),
        }))
        .sort((a, b) => b.score - a.score);
      const top = scores[0] || { label: 'KEEP' as VelaCutLabel, score: 0 };
      return {
        ...seg,
        label: top.label,
        confidence: top.score,
        scores,
        overlayBannerText: buildOverlayBannerText(seg.text),
        brollPrompt: buildBrollPromptFromSegment(seg.text, options?.userPrompt),
      };
    });

    return {
      modelId: VELA_HF_MODEL_ID,
      dtype: workerRes.dtype,
      counts: summarizeCounts(classified),
      segments: classified,
    };
  }

  const { classifier, dtype } = await loadVelaV5Classifier(options?.onModelProgress);
  const classified: VelaClassifiedSegment[] = [];

  for (let i = 0; i < formatted.length; i++) {
    const seg = formatted[i];
    const rawOut = await classifier(seg.modelInput, { top_k: 6 });
    const rows = Array.isArray(rawOut[0])
      ? (rawOut[0] as Array<{ label: string; score: number }>)
      : (rawOut as Array<{ label: string; score: number }>);

    const scores: VelaLabelScore[] = rows
      .map((r) => ({
        label: normalizeVelaLabel(r.label),
        score: Number((r.score || 0).toFixed(4)),
      }))
      .sort((a, b) => b.score - a.score);

    const top = scores[0] || { label: 'KEEP' as VelaCutLabel, score: 0 };

    classified.push({
      ...seg,
      label: top.label,
      confidence: top.score,
      scores,
      overlayBannerText: buildOverlayBannerText(seg.text),
      brollPrompt: buildBrollPromptFromSegment(seg.text, options?.userPrompt),
    });

    options?.onClassifyProgress?.(i + 1, formatted.length);
  }

  return {
    modelId: VELA_HF_MODEL_ID,
    dtype,
    counts: summarizeCounts(classified),
    segments: classified,
  };
}

/**
 * Compiles classified segments from `myriaaa/vela-ai-v5` into a validated non-destructive CutPlan
 * driving live preview AND real FFmpeg.wasm execution.
 */
export function classifiedSegmentsToCutPlan(
  classified: VelaClassifiedSegment[],
  audioMeta: AudioAnalysisMeta,
  prompt: string,
  refs?: {
    brollRefByIndex?: Map<number, string>;
    overlayBannerRefByIndex?: Map<number, string>;
    speedBadgeRef?: string;
    captionHighlightColor?: string;
    enableAnimatedCaptions?: boolean;
  }
): CutPlan {
  const duration = Math.max(0.5, audioMeta.duration);
  const counts = summarizeCounts(classified);
  const keepSegments: CutPlanSegment[] = [];
  const zooms: CutPlanZoom[] = [];
  const overlays: CutPlanOverlay[] = [];
  const transcriptLines: CutPlan['transcript'] = [];

  let fallbackKept = false;
  let working = classified;
  if (working.length > 0 && working.every((s) => s.label === 'CUT')) {
    // Prevent 0-frame empty timeline if every segment was predicted CUT: keep best candidate
    let bestIdx = 0;
    for (let i = 1; i < working.length; i++) {
      if (!working[i].isRetake && working[i].durationSec > working[bestIdx].durationSec) {
        bestIdx = i;
      }
    }
    working = working.map((s, i) =>
      i === bestIdx ? { ...s, label: 'KEEP' as VelaCutLabel, userOverride: true } : s
    );
    fallbackKept = true;
  }

  const normalizedCounts = summarizeCounts(working);

  for (const seg of working) {
    if (seg.label === 'CUT') {
      continue;
    }

    const s = Math.max(0, Math.min(duration - 0.1, seg.start));
    const e = Math.max(s + 0.15, Math.min(duration, seg.end));
    const isSpeed2x = seg.label === 'SPEED_2X';
    const isZoom = seg.label === 'ZOOM';

    keepSegments.push({
      start: Number(s.toFixed(2)),
      end: Number(e.toFixed(2)),
      speed: isSpeed2x ? 2.0 : 1.0,
      reason: `vela-v5: ${seg.label} (${Math.round(seg.confidence * 100)}%)`,
    });

    if (isZoom) {
      zooms.push({
        start: Number(s.toFixed(2)),
        end: Number(e.toFixed(2)),
        scale: 1.15,
      });
    }

    if (isSpeed2x && refs?.speedBadgeRef) {
      overlays.push({
        assetRef: refs.speedBadgeRef,
        start: Number(s.toFixed(2)),
        end: Number(e.toFixed(2)),
        layout: 'badge-top-right',
        animationIn: 'pop',
        animationOut: 'fade',
        kenBurns: false,
        reason: 'SPEED_2X Badge (2x >>)',
      });
    }

    if (seg.label === 'OVERLAY') {
      const bannerRef = refs?.overlayBannerRefByIndex?.get(seg.index);
      if (bannerRef) {
        overlays.push({
          assetRef: bannerRef,
          start: Number(s.toFixed(2)),
          end: Number(e.toFixed(2)),
          layout: 'banner-top',
          animationIn: 'slide-up',
          animationOut: 'fade',
          kenBurns: false,
          reason: `OVERLAY Banner: ${seg.overlayBannerText || seg.text.slice(0, 32)}`,
        });
      }
    }

    if (seg.label === 'BROLL') {
      const brollRef = refs?.brollRefByIndex?.get(seg.index);
      if (brollRef) {
        overlays.push({
          assetRef: brollRef,
          start: Number(s.toFixed(2)),
          end: Number(e.toFixed(2)),
          layout: 'fullscreen',
          animationIn: 'fade',
          animationOut: 'fade',
          kenBurns: true,
          reason: `BROLL: ${seg.brollPrompt || seg.text.slice(0, 32)}`,
        });
      }
    }

    transcriptLines.push({
      start: Number(s.toFixed(2)),
      end: Number(e.toFixed(2)),
      text: seg.text,
      words: seg.words,
    });
  }

  // Merge user-attached manual image/video overlays only if not already assigned
  const musicRef = (audioMeta.refs || []).find((r) => r.role === 'music')?.ref;

  const summaryParts = [
    `${normalizedCounts.KEEP}× KEEP`,
    `${normalizedCounts.CUT}× CUT`,
    `${normalizedCounts.ZOOM}× ZOOM`,
    `${normalizedCounts.OVERLAY}× OVERLAY`,
    `${normalizedCounts.SPEED_2X}× SPEED_2X`,
    `${normalizedCounts.BROLL}× BROLL`,
  ];

  const pLower = prompt.toLowerCase();
  const captionPreset = pLower.includes('gaming')
    ? 'gaming-bold'
    : pLower.includes('minimal')
    ? 'minimal-lower'
    : 'tiktok-pop';

  return {
    title: 'Vela AI v5 Schnittplan',
    summary:
      `myriaaa/vela-ai-v5: ${summaryParts.join(' · ')}.` +
      (fallbackKept
        ? ' Hinweis: Alle Segmente waren als CUT markiert; bestes Segment als KEEP erhalten.'
        : ''),
    transcript: transcriptLines,
    keepSegments,
    overlays,
    captions: {
      presetId: captionPreset,
      highlightColor: refs?.captionHighlightColor,
      lines:
        refs?.enableAnimatedCaptions === false
          ? []
          : transcriptLines.map((l) => ({
              start: l.start,
              end: l.end,
              text: l.text,
            })),
    },
    audio: {
      voiceGainDb: 1.5,
      voiceClarity: true,
      musicRef,
      musicGainDb: -16,
      duckUnderSpeech: true,
      duckDb: -11,
      musicFadeIn: 0.8,
      musicFadeOut: 1.2,
      targetLufs: -14,
    },
    zooms,
    autoColorGrade: { exposure: 2, contrast: 8, shadows: 4, saturation: 3 },
  };
}
