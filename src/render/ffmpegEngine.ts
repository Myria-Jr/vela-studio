import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import type { RenderEngine } from '../bridge/cutPlan.types';
import { encodeDemoAssetToFile } from '../engine/demoMedia';
import type { MediaAsset, TimelineTrack } from '../types/editor';
import {
  CompiledFfmpegJob,
  compileTimelineToFfmpeg,
  FfmpegCompileOptions,
} from './timelineToFfmpeg';

export interface FfmpegRenderCallbacks {
  onStatus?: (engine: RenderEngine, stage: string, progress: number) => void;
}

export interface FfmpegRenderResult {
  blob: Blob;
  bytes: Uint8Array;
  engine: RenderEngine;
  job: CompiledFfmpegJob;
}

/** Encode a Web Audio AudioBuffer into 16-bit PCM WAV bytes for FFmpeg input staging. */
export function audioBufferToWavBytes(buffer: AudioBuffer): Uint8Array {
  const numCh = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sr = buffer.sampleRate;
  const frames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numCh * bytesPerSample;
  const dataSize = frames * blockAlign;
  const out = new ArrayBuffer(44 + dataSize);
  const view = new DataView(out);

  const writeAscii = (off: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeAscii(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(8, 'WAVE');
  writeAscii(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numCh, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeAscii(36, 'data');
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c));

  let ptr = 44;
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(ptr, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      ptr += 2;
    }
  }
  return new Uint8Array(out);
}

async function resolveAssetBytes(asset: MediaAsset): Promise<Uint8Array> {
  if (asset.file) {
    return new Uint8Array(await asset.file.arrayBuffer());
  }
  if (asset.objectUrl) {
    const res = await fetch(asset.objectUrl);
    return new Uint8Array(await res.arrayBuffer());
  }
  if (asset.kind === 'audio' && asset.audioBuffer) {
    return audioBufferToWavBytes(asset.audioBuffer);
  }
  const encoded = await encodeDemoAssetToFile(asset);
  return new Uint8Array(await encoded.arrayBuffer());
}

async function fetchPublicFontBytes(fileName: string): Promise<Uint8Array | null> {
  try {
    const url = new URL(`./fonts/${fileName}`, window.location.href).href;
    const res = await fetch(url);
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

function parseLogTimeSeconds(message: string): number | null {
  const m = message.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!m) return null;
  return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}

let wasmInstance: FFmpeg | null = null;
let wasmLoadingPromise: Promise<FFmpeg> | null = null;
let activeCancelFn: (() => void) | null = null;

async function getLoadedWasmFfmpeg(
  onLoadProgress?: (msg: string) => void
): Promise<FFmpeg> {
  if (wasmInstance && wasmInstance.loaded) return wasmInstance;
  if (wasmLoadingPromise) return wasmLoadingPromise;

  wasmLoadingPromise = (async () => {
    onLoadProgress?.('Lade FFmpeg WebAssembly-Core…');
    const ff = new FFmpeg();
    const coreJsUrl = new URL('./ffmpeg/ffmpeg-core.js', window.location.href).href;
    const coreWasmUrl = new URL('./ffmpeg/ffmpeg-core.wasm', window.location.href).href;
    const coreURL = await toBlobURL(coreJsUrl, 'text/javascript');
    const wasmURL = await toBlobURL(coreWasmUrl, 'application/wasm');
    await ff.load({ coreURL, wasmURL });
    wasmInstance = ff;
    wasmLoadingPromise = null;
    return ff;
  })().catch((err) => {
    wasmLoadingPromise = null;
    wasmInstance = null;
    throw err;
  });

  return wasmLoadingPromise;
}

export function cancelActiveFfmpegRender(): void {
  if (activeCancelFn) {
    const fn = activeCancelFn;
    activeCancelFn = null;
    fn();
  }
}

/**
 * Compile and execute the active Vela Timeline with FFmpeg:
 * - Uses native `ffmpeg-static` via Electron IPC on Windows Desktop (.exe)
 * - Uses `ffmpeg.wasm` Web Worker in the browser
 */
export async function renderTimelineWithFfmpeg(
  tracks: TimelineTrack[],
  assets: MediaAsset[],
  options: FfmpegCompileOptions,
  callbacks?: FfmpegRenderCallbacks
): Promise<FfmpegRenderResult> {
  const job = compileTimelineToFfmpeg(tracks, assets, options);
  const assetMap = new Map(assets.map((a) => [a.id, a]));
  const useNative = Boolean(window.velaDesktop?.isDesktop && window.velaDesktop?.ffmpeg);
  const engine: RenderEngine = useNative ? 'ffmpeg-native' : 'ffmpeg-wasm';

  let cancelled = false;

  callbacks?.onStatus?.(engine, 'Bereite Mediendateien für FFmpeg vor…', 0.04);

  // Stage all virtual files into memory Map<path, Uint8Array>
  const stagedFiles: Array<{ path: string; bytes: Uint8Array }> = [];
  for (let i = 0; i < job.inputs.length; i++) {
    if (cancelled) throw new DOMException('Render abgebrochen', 'AbortError');
    const inp = job.inputs[i];
    const asset = assetMap.get(inp.assetId);
    if (!asset) throw new Error(`Fehlendes Medien-Asset (${inp.assetId}).`);

    if (inp.separateAudioVirtualName && inp.separateAudioVirtualName === inp.virtualName && asset.audioBuffer) {
      stagedFiles.push({
        path: inp.virtualName,
        bytes: audioBufferToWavBytes(asset.audioBuffer),
      });
      continue;
    }

    const bytes = await resolveAssetBytes(asset);
    stagedFiles.push({ path: inp.virtualName, bytes });

    if (inp.separateAudioVirtualName && asset.audioBuffer) {
      stagedFiles.push({
        path: inp.separateAudioVirtualName,
        bytes: audioBufferToWavBytes(asset.audioBuffer),
      });
    }
    callbacks?.onStatus?.(
      engine,
      `Stelle Spur ${i + 1}/${job.inputs.length} bereit (${asset.name})…`,
      0.05 + 0.1 * ((i + 1) / job.inputs.length)
    );
  }

  if (job.assContent) {
    stagedFiles.push({
      path: 'subs.ass',
      bytes: new TextEncoder().encode(job.assContent),
    });
    for (const fontName of ['Inter-Bold.ttf', 'Inter-ExtraBold.ttf', 'Inter-Black.ttf']) {
      const fBytes = await fetchPublicFontBytes(fontName);
      if (fBytes) {
        stagedFiles.push({ path: `fonts/${fontName}`, bytes: fBytes });
      }
    }
  }

  // Path A: Native Electron Desktop FFmpeg (high-speed multi-core)
  if (useNative && window.velaDesktop?.ffmpeg) {
    const jobId = `ffjob-${Date.now()}`;
    const unsub = window.velaDesktop.ffmpeg.onProgress((evt) => {
      if (evt.jobId !== jobId) return;
      const pct = Math.min(0.98, 0.16 + 0.82 * Math.max(0, Math.min(1, evt.progress)));
      callbacks?.onStatus?.(engine, 'Rendere Master-MP4 mit nativem FFmpeg…', pct);
    });

    activeCancelFn = () => {
      cancelled = true;
      window.velaDesktop?.ffmpeg?.cancel(jobId);
    };

    try {
      callbacks?.onStatus?.(engine, 'Starte nativen FFmpeg-Prozess…', 0.16);
      const mp4Bytes = await window.velaDesktop.ffmpeg.run({
        jobId,
        args: job.args,
        files: stagedFiles,
        outputName: job.outputName,
        totalDuration: job.totalDuration,
      });
      if (cancelled) throw new DOMException('Render abgebrochen', 'AbortError');
      callbacks?.onStatus?.(engine, 'FFmpeg-Render abgeschlossen', 1);
      const copy = new Uint8Array(mp4Bytes);
      return {
        blob: new Blob([copy.buffer], { type: 'video/mp4' }),
        bytes: copy,
        engine,
        job,
      };
    } finally {
      activeCancelFn = null;
      unsub();
    }
  }

  // Path B: Browser WebAssembly FFmpeg (Web Worker)
  const ff = await getLoadedWasmFfmpeg((msg) => callbacks?.onStatus?.(engine, msg, 0.12));

  activeCancelFn = () => {
    cancelled = true;
    try {
      ff.terminate();
    } catch {
      // Ignore worker termination error
    }
    wasmInstance = null;
  };

  let lastLogTail: string[] = [];
  const onProgress = ({ progress }: { progress: number }) => {
    if (cancelled) return;
    if (Number.isFinite(progress) && progress >= 0 && progress <= 1.2) {
      const clamped = Math.min(0.98, 0.18 + 0.8 * Math.min(1, progress));
      callbacks?.onStatus?.(engine, 'Rendere MP4 im Hintergrund (FFmpeg WASM)…', clamped);
    }
  };
  const onLog = ({ message }: { message: string }) => {
    if (!message) return;
    lastLogTail.push(message);
    if (lastLogTail.length > 18) lastLogTail = lastLogTail.slice(-18);
    const sec = parseLogTimeSeconds(message);
    if (sec !== null && job.totalDuration > 0 && !cancelled) {
      const ratio = Math.max(0, Math.min(1, sec / job.totalDuration));
      callbacks?.onStatus?.(
        engine,
        `Rendere MP4 mit FFmpeg (${sec.toFixed(1)}s / ${job.totalDuration.toFixed(1)}s)…`,
        Math.min(0.98, 0.18 + 0.8 * ratio)
      );
    }
  };

  ff.on('progress', onProgress);
  ff.on('log', onLog);

  const writtenPaths: string[] = [];
  try {
    if (job.assContent) {
      try {
        await ff.createDir('fonts');
      } catch {
        // Directory may already exist from a prior render
      }
    }

    for (const f of stagedFiles) {
      if (cancelled) throw new DOMException('Render abgebrochen', 'AbortError');
      await ff.writeFile(f.path, f.bytes);
      writtenPaths.push(f.path);
    }

    callbacks?.onStatus?.(engine, 'FFmpeg führt Schnittplan, Untertitel & Audio-Mix aus…', 0.18);
    const exitCode = await ff.exec(job.args);
    if (cancelled) throw new DOMException('Render abgebrochen', 'AbortError');
    if (exitCode !== 0) {
      throw new Error(
        `FFmpeg beendete den Vorgang mit Code ${exitCode}. Log: ${lastLogTail.slice(-4).join(' | ')}`
      );
    }

    const outData = await ff.readFile(job.outputName);
    writtenPaths.push(job.outputName);
    const rawBytes =
      outData instanceof Uint8Array
        ? outData
        : new TextEncoder().encode(String(outData));
    const safeCopy = new Uint8Array(rawBytes.byteLength);
    safeCopy.set(rawBytes);

    callbacks?.onStatus?.(engine, 'MP4 fertig gerendert', 1);
    return {
      blob: new Blob([safeCopy.buffer], { type: 'video/mp4' }),
      bytes: safeCopy,
      engine,
      job,
    };
  } catch (err) {
    if (cancelled || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new DOMException('Render abgebrochen', 'AbortError');
    }
    throw err;
  } finally {
    activeCancelFn = null;
    ff.off('progress', onProgress);
    ff.off('log', onLog);
    if (wasmInstance === ff && ff.loaded) {
      for (const p of writtenPaths) {
        try {
          await ff.deleteFile(p);
        } catch {
          // Ignore cleanup errors
        }
      }
    }
  }
}
