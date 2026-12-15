/// <reference lib="webworker" />

export type ChatDeviceMode = 'webgpu' | 'wasm';

export interface WorkerModelState {
  id: string;
  status: 'idle' | 'loading' | 'ready' | 'error';
  device?: ChatDeviceMode | 'wasm';
  dtype?: string;
  error?: string;
}

export interface WorkerEngineStatus {
  webgpuAvailable: boolean;
  chatModel: WorkerModelState;
  cutterModel: WorkerModelState;
  whisperModel: WorkerModelState;
}

type TransformersModule = {
  env?: {
    allowLocalModels?: boolean;
    useBrowserCache?: boolean;
    accessToken?: string;
    customCache?: unknown;
  };
  TextStreamer?: new (
    tokenizer: unknown,
    options: {
      skip_prompt?: boolean;
      skip_special_tokens?: boolean;
      callback_function?: (text: string) => void;
    }
  ) => unknown;
  pipeline: (
    task: string,
    model: string,
    options?: Record<string, unknown>
  ) => Promise<unknown>;
};

const CHAT_MODEL_ID = 'myriaaa/vela-ai-chat-v1';
const CUTTER_MODEL_ID = 'myriaaa/vela-ai-v5';
const WHISPER_MODEL_ID = 'onnx-community/whisper-tiny';
const WHISPER_FALLBACK_ID = 'Xenova/whisper-tiny';

const hasWebGpu =
  typeof navigator !== 'undefined' && Boolean((navigator as unknown as { gpu?: unknown }).gpu);

let transformersPromise: Promise<TransformersModule> | null = null;
let configuredHfToken = '';

type AnyPipeline = {
  (input: unknown, options?: Record<string, unknown>): Promise<unknown>;
  tokenizer?: unknown;
};

let chatPipe: AnyPipeline | null = null;
let cutterPipe: AnyPipeline | null = null;
let whisperPipe: AnyPipeline | null = null;

const abortedRequestIds = new Set<string>();

const statusState: WorkerEngineStatus = {
  webgpuAvailable: hasWebGpu,
  chatModel: { id: CHAT_MODEL_ID, status: 'idle' },
  cutterModel: { id: CUTTER_MODEL_ID, status: 'idle' },
  whisperModel: { id: WHISPER_MODEL_ID, status: 'idle' },
};

function emitStatus() {
  self.postMessage({ type: 'engine_status', status: statusState });
}

function makeProgressCallback(requestId: string, modelId: string) {
  return (raw: unknown) => {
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
        : 6;

    self.postMessage({
      type: 'model_progress',
      requestId,
      modelId,
      status: evt.status || 'downloading',
      file: evt.file || modelId,
      progress: pct,
      loaded: evt.loaded,
      total: evt.total,
    });
  };
}

async function getTransformers(hfToken?: string): Promise<TransformersModule> {
  if (typeof hfToken === 'string') {
    configuredHfToken = hfToken.trim();
  }

  if (!transformersPromise) {
    transformersPromise = (async () => {
      const origin = self.location?.origin || '';
      const localUrl = `${origin}/transformers/transformers.web.min.js`;
      const cdnUrl =
        'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.web.min.js';

      let mod: TransformersModule;
      try {
        mod = (await import(/* @vite-ignore */ localUrl)) as TransformersModule;
      } catch {
        mod = (await import(/* @vite-ignore */ cdnUrl)) as TransformersModule;
      }

      if (mod.env) {
        mod.env.allowLocalModels = false;
        mod.env.useBrowserCache = true;
      }
      return mod;
    })().catch((err) => {
      transformersPromise = null;
      throw err;
    });
  }

  const mod = await transformersPromise;
  if (mod.env) {
    mod.env.allowLocalModels = false;
    mod.env.useBrowserCache = true;
    if (configuredHfToken) {
      mod.env.accessToken = configuredHfToken;
    } else if ('accessToken' in mod.env) {
      delete mod.env.accessToken;
    }
  }
  return mod;
}

async function ensureChatPipeline(requestId: string, hfToken?: string): Promise<AnyPipeline> {
  if (chatPipe) return chatPipe;

  statusState.chatModel = { id: CHAT_MODEL_ID, status: 'loading' };
  emitStatus();

  const transformers = await getTransformers(hfToken);
  const progress_callback = makeProgressCallback(requestId, CHAT_MODEL_ID);

  const attempts: Array<{ device: ChatDeviceMode; dtype: string }> = hasWebGpu
    ? [
        { device: 'webgpu', dtype: 'q4f16' },
        { device: 'webgpu', dtype: 'q4' },
        { device: 'wasm', dtype: 'q8' },
        { device: 'wasm', dtype: 'q4' },
        { device: 'wasm', dtype: 'fp32' },
      ]
    : [
        { device: 'wasm', dtype: 'q8' },
        { device: 'wasm', dtype: 'q4' },
        { device: 'wasm', dtype: 'fp32' },
      ];

  let lastError: unknown = null;
  for (const cfg of attempts) {
    try {
      const pipe = (await transformers.pipeline('text-generation', CHAT_MODEL_ID, {
        device: cfg.device,
        dtype: cfg.dtype,
        progress_callback,
      })) as AnyPipeline;

      chatPipe = pipe;
      statusState.chatModel = {
        id: CHAT_MODEL_ID,
        status: 'ready',
        device: cfg.device,
        dtype: cfg.dtype,
      };
      emitStatus();
      return pipe;
    } catch (err) {
      lastError = err;
    }
  }

  const rawMsg = lastError instanceof Error ? lastError.message : String(lastError);
  const hint = /401|403|unauthorized|invalid username/i.test(rawMsg)
    ? `Das Hugging-Face-Modell "${CHAT_MODEL_ID}" erfordert Zugriff (privat oder HF_TOKEN fehlt). Stelle das Repo auf "Public" oder hinterlege ein HF_TOKEN in Einstellungen → Eigene KI-Engine.`
    : /404|not found|onnx/i.test(rawMsg)
    ? `ONNX-Gewichte für "${CHAT_MODEL_ID}" wurden auf Hugging Face noch nicht gefunden (${rawMsg}). Exportiere sie in den Ordner onnx/ von ${CHAT_MODEL_ID}.`
    : `Fehler beim Laden von "${CHAT_MODEL_ID}": ${rawMsg}`;

  statusState.chatModel = { id: CHAT_MODEL_ID, status: 'error', error: hint };
  emitStatus();
  throw new Error(hint);
}

async function ensureCutterPipeline(requestId: string, hfToken?: string): Promise<AnyPipeline> {
  if (cutterPipe) return cutterPipe;

  statusState.cutterModel = { id: CUTTER_MODEL_ID, status: 'loading' };
  emitStatus();

  const transformers = await getTransformers(hfToken);
  const progress_callback = makeProgressCallback(requestId, CUTTER_MODEL_ID);

  try {
    const pipe = (await transformers.pipeline('text-classification', CUTTER_MODEL_ID, {
      dtype: 'q8',
      progress_callback,
    })) as AnyPipeline;
    cutterPipe = pipe;
    statusState.cutterModel = {
      id: CUTTER_MODEL_ID,
      status: 'ready',
      device: 'wasm',
      dtype: 'q8',
    };
    emitStatus();
    return pipe;
  } catch (q8Err) {
    try {
      const pipeFp = (await transformers.pipeline('text-classification', CUTTER_MODEL_ID, {
        dtype: 'fp32',
        progress_callback,
      })) as AnyPipeline;
      cutterPipe = pipeFp;
      statusState.cutterModel = {
        id: CUTTER_MODEL_ID,
        status: 'ready',
        device: 'wasm',
        dtype: 'fp32',
      };
      emitStatus();
      return pipeFp;
    } catch (fpErr) {
      const msg = fpErr instanceof Error ? fpErr.message : String(q8Err);
      const hint = `ONNX-Gewichte für "${CUTTER_MODEL_ID}" konnten nicht von Hugging Face geladen werden (${msg}). Stelle sicher, dass "onnx/model_quantized.onnx" im Repo existiert.`;
      statusState.cutterModel = { id: CUTTER_MODEL_ID, status: 'error', error: hint };
      emitStatus();
      throw new Error(hint);
    }
  }
}

async function ensureWhisperPipeline(requestId: string, hfToken?: string): Promise<AnyPipeline> {
  if (whisperPipe) return whisperPipe;

  statusState.whisperModel = { id: WHISPER_MODEL_ID, status: 'loading' };
  emitStatus();

  const transformers = await getTransformers(hfToken);
  const progress_callback = makeProgressCallback(requestId, WHISPER_MODEL_ID);
  const attempts: Array<{ model: string; device: ChatDeviceMode; dtype: string }> = hasWebGpu
    ? [
        { model: WHISPER_MODEL_ID, device: 'webgpu', dtype: 'q8' },
        { model: WHISPER_MODEL_ID, device: 'wasm', dtype: 'q8' },
        { model: WHISPER_FALLBACK_ID, device: 'wasm', dtype: 'q8' },
      ]
    : [
        { model: WHISPER_MODEL_ID, device: 'wasm', dtype: 'q8' },
        { model: WHISPER_FALLBACK_ID, device: 'wasm', dtype: 'q8' },
      ];

  let lastErr: unknown = null;
  for (const cfg of attempts) {
    try {
      const pipe = (await transformers.pipeline('automatic-speech-recognition', cfg.model, {
        device: cfg.device,
        dtype: cfg.dtype,
        progress_callback,
      })) as AnyPipeline;
      whisperPipe = pipe;
      statusState.whisperModel = {
        id: cfg.model,
        status: 'ready',
        device: cfg.device,
        dtype: cfg.dtype,
      };
      emitStatus();
      return pipe;
    } catch (err) {
      lastErr = err;
    }
  }

  const msg = `Whisper ONNX konnte nicht geladen werden (${lastErr instanceof Error ? lastErr.message : String(lastErr)}).`;
  statusState.whisperModel = { id: WHISPER_MODEL_ID, status: 'error', error: msg };
  emitStatus();
  throw new Error(msg);
}

function extractGeneratedText(rawOut: unknown): string {
  const arr = Array.isArray(rawOut) ? rawOut : [rawOut];
  const first = arr[0] as { generated_text?: unknown } | undefined;
  const gen = first?.generated_text;
  if (typeof gen === 'string') return gen.trim();
  if (Array.isArray(gen) && gen.length > 0) {
    const last = gen[gen.length - 1] as { content?: unknown } | string;
    if (typeof last === 'string') return last.trim();
    if (last && typeof last.content === 'string') return last.content.trim();
  }
  return '';
}

function groupWhisperChunksToSegments(chunks: Array<{ text?: string; timestamp?: [number, number | null] }>) {
  const words = chunks
    .map((c) => {
      const start = Number(c.timestamp?.[0] ?? 0);
      const end = Number(c.timestamp?.[1] ?? start + 0.25);
      return {
        w: String(c.text || '').trim(),
        start: Number(start.toFixed(2)),
        end: Number(Math.max(start + 0.08, end).toFixed(2)),
      };
    })
    .filter((w) => w.w.length > 0);

  if (words.length === 0) return [];

  const segments: Array<{
    start: number;
    end: number;
    text: string;
    words: Array<{ w: string; start: number; end: number }>;
  }> = [];

  let buf: typeof words = [];
  for (let i = 0; i < words.length; i++) {
    const cur = words[i];
    const next = words[i + 1];
    buf.push(cur);

    const segDur = cur.end - buf[0].start;
    const gapToNext = next ? next.start - cur.end : 999;
    const endsSentence = /[.!?]$/.test(cur.w);

    if (endsSentence || gapToNext >= 0.45 || segDur >= 4.2 || buf.length >= 10 || !next) {
      segments.push({
        start: buf[0].start,
        end: buf[buf.length - 1].end,
        text: buf.map((w) => w.w).join(' '),
        words: buf,
      });
      buf = [];
    }
  }
  return segments;
}

self.onmessage = async (event: MessageEvent) => {
  const msg = event.data as {
    type: string;
    requestId: string;
    hfToken?: string;
    messages?: Array<{ role: string; content: string }>;
    maxNewTokens?: number;
    temperature?: number;
    segments?: Array<{ index: number; modelInput: string }>;
    audio?: Float32Array;
    language?: 'de' | 'en';
  };

  const { type, requestId } = msg;

  try {
    if (type === 'status') {
      emitStatus();
      self.postMessage({ type: 'result', requestId, ok: true, payload: statusState });
      return;
    }

    if (type === 'abort_chat') {
      abortedRequestIds.add(requestId);
      return;
    }

    if (type === 'clear_cache') {
      chatPipe = null;
      cutterPipe = null;
      whisperPipe = null;
      statusState.chatModel = { id: CHAT_MODEL_ID, status: 'idle' };
      statusState.cutterModel = { id: CUTTER_MODEL_ID, status: 'idle' };
      statusState.whisperModel = { id: WHISPER_MODEL_ID, status: 'idle' };
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => /transformers|huggingface|onnx/i.test(k))
            .map((k) => caches.delete(k))
        );
      }
      emitStatus();
      self.postMessage({ type: 'result', requestId, ok: true, payload: statusState });
      return;
    }

    if (type === 'reload_models') {
      chatPipe = null;
      cutterPipe = null;
      statusState.chatModel = { id: CHAT_MODEL_ID, status: 'idle' };
      statusState.cutterModel = { id: CUTTER_MODEL_ID, status: 'idle' };
      if (typeof caches !== 'undefined') {
        const keys = await caches.keys();
        await Promise.all(
          keys
            .filter((k) => /transformers|huggingface|onnx/i.test(k))
            .map((k) => caches.delete(k))
        );
      }
      emitStatus();

      // Preload myriaaa/vela-ai-chat-v1 & myriaaa/vela-ai-v5 freshly from Hugging Face
      const errors: string[] = [];
      try {
        await ensureChatPipeline(requestId, msg.hfToken);
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }
      try {
        await ensureCutterPipeline(requestId, msg.hfToken);
      } catch (e) {
        errors.push(e instanceof Error ? e.message : String(e));
      }

      self.postMessage({
        type: 'result',
        requestId,
        ok: errors.length === 0,
        error: errors.length ? errors.join('\n') : undefined,
        payload: statusState,
      });
      return;
    }

    if (type === 'generate_chat') {
      const transformers = await getTransformers(msg.hfToken);
      const pipe = await ensureChatPipeline(requestId, msg.hfToken);

      let accumulated = '';
      const streamer =
        transformers.TextStreamer && pipe.tokenizer
          ? new transformers.TextStreamer(pipe.tokenizer, {
              skip_prompt: true,
              skip_special_tokens: true,
              callback_function: (token: string) => {
                if (abortedRequestIds.has(requestId)) return;
                accumulated += token;
                self.postMessage({
                  type: 'chat_token',
                  requestId,
                  token,
                  text: accumulated,
                });
              },
            })
          : undefined;

      const out = await pipe(msg.messages || [], {
        max_new_tokens: msg.maxNewTokens ?? 512,
        temperature: msg.temperature ?? 0.45,
        do_sample: (msg.temperature ?? 0.45) > 0.05,
        repetition_penalty: 1.08,
        streamer,
      });

      abortedRequestIds.delete(requestId);
      const finalText = accumulated.trim() || extractGeneratedText(out);
      self.postMessage({
        type: 'result',
        requestId,
        ok: true,
        payload: {
          text: finalText,
          device: statusState.chatModel.device || 'wasm',
          dtype: statusState.chatModel.dtype || 'q8',
        },
      });
      return;
    }

    if (type === 'classify_segments') {
      const pipe = await ensureCutterPipeline(requestId, msg.hfToken);
      const items = msg.segments || [];
      const results: Array<{
        index: number;
        scores: Array<{ label: string; score: number }>;
      }> = [];

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        const rawOut = await pipe(it.modelInput, { top_k: 6 });
        const rows = Array.isArray(rawOut) && Array.isArray(rawOut[0])
          ? (rawOut[0] as Array<{ label: string; score: number }>)
          : (rawOut as Array<{ label: string; score: number }>);
        results.push({ index: it.index, scores: rows || [] });
        self.postMessage({
          type: 'classify_progress',
          requestId,
          done: i + 1,
          total: items.length,
        });
      }

      self.postMessage({
        type: 'result',
        requestId,
        ok: true,
        payload: {
          dtype: statusState.cutterModel.dtype === 'fp32' ? 'fp32' : 'q8',
          results,
        },
      });
      return;
    }

    if (type === 'transcribe_whisper') {
      const pipe = await ensureWhisperPipeline(requestId, msg.hfToken);
      const pcm = msg.audio;
      if (!pcm || pcm.length < 1600) {
        throw new Error('Audiospur ist leer oder zu kurz für Whisper ONNX.');
      }

      let raw: unknown;
      try {
        raw = await pipe(pcm, {
          chunk_length_s: 30,
          stride_length_s: 5,
          language: msg.language === 'en' ? 'english' : 'german',
          task: 'transcribe',
          return_timestamps: 'word',
        });
      } catch {
        raw = await pipe(pcm, {
          chunk_length_s: 30,
          stride_length_s: 5,
          language: msg.language === 'en' ? 'english' : 'german',
          task: 'transcribe',
          return_timestamps: true,
        });
      }

      const obj = raw as {
        text?: string;
        chunks?: Array<{ text?: string; timestamp?: [number, number | null] }>;
      };

      const segments = Array.isArray(obj.chunks) ? groupWhisperChunksToSegments(obj.chunks) : [];
      if (segments.length === 0 && typeof obj.text === 'string' && obj.text.trim()) {
        const dur = Number((pcm.length / 16000).toFixed(2));
        segments.push({
          start: 0,
          end: Math.max(1, dur),
          text: obj.text.trim(),
          words: [],
        });
      }

      self.postMessage({
        type: 'result',
        requestId,
        ok: true,
        payload: {
          language: msg.language || 'de',
          segments,
        },
      });
      return;
    }

    throw new Error(`Unbekannter Worker-Befehl: ${type}`);
  } catch (err) {
    self.postMessage({
      type: 'result',
      requestId,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
