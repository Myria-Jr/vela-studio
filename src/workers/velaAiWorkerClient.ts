import type {
  VelaCutLabel,
  VelaModelLoadProgress,
} from '../../lib/velaOnnxEngine';
import type { WorkerEngineStatus } from './velaAiWorker';

type PendingCall = {
  resolve: (val: unknown) => void;
  reject: (err: Error) => void;
  onProgress?: (p: VelaModelLoadProgress & { modelId?: string }) => void;
  onToken?: (token: string, fullText: string) => void;
  onClassifyProgress?: (done: number, total: number) => void;
};

let workerInstance: Worker | null = null;
let callCounter = 0;
const pending = new Map<string, PendingCall>();
const statusListeners = new Set<(status: WorkerEngineStatus) => void>();

let latestStatus: WorkerEngineStatus = {
  webgpuAvailable:
    typeof navigator !== 'undefined' && Boolean((navigator as unknown as { gpu?: unknown }).gpu),
  chatModel: { id: 'myriaaa/vela-ai-chat-v1', status: 'idle' },
  cutterModel: { id: 'myriaaa/vela-ai-v5', status: 'idle' },
  whisperModel: { id: 'onnx-community/whisper-tiny', status: 'idle' },
};

function ensureWorker(): Worker {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    throw new Error('Web Worker wird nur im Browser unterstützt.');
  }
  if (workerInstance) return workerInstance;

  const w = new Worker(new URL('./velaAiWorker.ts', import.meta.url), { type: 'module' });
  w.onmessage = (event: MessageEvent) => {
    const msg = event.data as {
      type: string;
      requestId?: string;
      status?: WorkerEngineStatus | string;
      modelId?: string;
      file?: string;
      progress?: number;
      loaded?: number;
      total?: number;
      token?: string;
      text?: string;
      done?: number;
      ok?: boolean;
      payload?: unknown;
      error?: string;
    };

    if (msg.type === 'engine_status' && msg.status && typeof msg.status === 'object') {
      latestStatus = msg.status as WorkerEngineStatus;
      statusListeners.forEach((fn) => fn(latestStatus));
      return;
    }

    const req = msg.requestId ? pending.get(msg.requestId) : undefined;
    if (!req) return;

    if (msg.type === 'model_progress') {
      req.onProgress?.({
        modelId: msg.modelId,
        status: String(msg.status || 'downloading'),
        file: msg.file,
        progress: Number(msg.progress ?? 0),
        loaded: msg.loaded,
        total: msg.total,
      });
      return;
    }

    if (msg.type === 'chat_token') {
      req.onToken?.(msg.token || '', msg.text || '');
      return;
    }

    if (msg.type === 'classify_progress') {
      req.onClassifyProgress?.(msg.done || 0, msg.total || 0);
      return;
    }

    if (msg.type === 'result') {
      pending.delete(msg.requestId!);
      if (msg.ok) {
        req.resolve(msg.payload);
      } else {
        req.reject(new Error(msg.error || 'ONNX Web Worker Fehler'));
      }
    }
  };

  w.onerror = (evt) => {
    const err = new Error(evt.message || 'Vela AI Worker abgestürzt.');
    for (const [id, p] of pending.entries()) {
      p.reject(err);
      pending.delete(id);
    }
  };

  workerInstance = w;
  return w;
}

function callWorker<T>(
  payload: Record<string, unknown>,
  callbacks?: {
    onProgress?: PendingCall['onProgress'];
    onToken?: PendingCall['onToken'];
    onClassifyProgress?: PendingCall['onClassifyProgress'];
  },
  transfer?: Transferable[]
): { requestId: string; promise: Promise<T> } {
  const w = ensureWorker();
  const requestId = `wrk-${++callCounter}-${Date.now()}`;
  const promise = new Promise<T>((resolve, reject) => {
    pending.set(requestId, {
      resolve: resolve as (v: unknown) => void,
      reject,
      ...callbacks,
    });
    if (transfer && transfer.length > 0) {
      w.postMessage({ ...payload, requestId }, transfer);
    } else {
      w.postMessage({ ...payload, requestId });
    }
  });
  return { requestId, promise };
}

export function subscribeWorkerEngineStatus(
  cb: (status: WorkerEngineStatus) => void
): () => void {
  statusListeners.add(cb);
  cb(latestStatus);
  return () => statusListeners.delete(cb);
}

export function getLatestWorkerStatus(): WorkerEngineStatus {
  return latestStatus;
}

export async function fetchWorkerEngineStatus(): Promise<WorkerEngineStatus> {
  const { promise } = callWorker<WorkerEngineStatus>({ type: 'status' });
  latestStatus = await promise;
  return latestStatus;
}

export async function clearWorkerModelCache(): Promise<WorkerEngineStatus> {
  const { promise } = callWorker<WorkerEngineStatus>({ type: 'clear_cache' });
  latestStatus = await promise;
  return latestStatus;
}

export async function reloadWorkerModels(
  hfToken?: string,
  onProgress?: PendingCall['onProgress']
): Promise<WorkerEngineStatus> {
  const { promise } = callWorker<WorkerEngineStatus>(
    { type: 'reload_models', hfToken },
    { onProgress }
  );
  latestStatus = await promise;
  return latestStatus;
}

export function generateChatInWorker(args: {
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
  hfToken?: string;
  maxNewTokens?: number;
  temperature?: number;
  onProgress?: PendingCall['onProgress'];
  onToken?: PendingCall['onToken'];
}) {
  return callWorker<{ text: string; device: string; dtype: string }>(
    {
      type: 'generate_chat',
      messages: args.messages,
      hfToken: args.hfToken,
      maxNewTokens: args.maxNewTokens,
      temperature: args.temperature,
    },
    { onProgress: args.onProgress, onToken: args.onToken }
  );
}

export function abortChatInWorker(requestId: string): void {
  if (!workerInstance) return;
  workerInstance.postMessage({ type: 'abort_chat', requestId });
}

export async function classifySegmentsInWorker(args: {
  segments: Array<{ index: number; modelInput: string }>;
  hfToken?: string;
  onProgress?: PendingCall['onProgress'];
  onClassifyProgress?: (done: number, total: number) => void;
}): Promise<{
  dtype: 'q8' | 'fp32';
  results: Array<{ index: number; scores: Array<{ label: VelaCutLabel | string; score: number }> }>;
}> {
  const { promise } = callWorker<{
    dtype: 'q8' | 'fp32';
    results: Array<{ index: number; scores: Array<{ label: string; score: number }> }>;
  }>(
    {
      type: 'classify_segments',
      segments: args.segments,
      hfToken: args.hfToken,
    },
    {
      onProgress: args.onProgress,
      onClassifyProgress: args.onClassifyProgress,
    }
  );
  return promise;
}

export async function transcribeAudioInWorker(args: {
  audioFloat32: Float32Array;
  language: 'de' | 'en';
  hfToken?: string;
  onProgress?: PendingCall['onProgress'];
}): Promise<{
  language: string;
  segments: Array<{
    start: number;
    end: number;
    text: string;
    words: Array<{ w: string; start: number; end: number }>;
  }>;
}> {
  const copy = new Float32Array(args.audioFloat32);
  const { promise } = callWorker<{
    language: string;
    segments: Array<{
      start: number;
      end: number;
      text: string;
      words: Array<{ w: string; start: number; end: number }>;
    }>;
  }>(
    {
      type: 'transcribe_whisper',
      audio: copy,
      language: args.language,
      hfToken: args.hfToken,
    },
    { onProgress: args.onProgress },
    [copy.buffer]
  );
  return promise;
}
