import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import type { MediaAsset } from '../types/editor.ts';

export interface ExtractedAudioResult {
  wavBase64: string | null;
  mimeType: string;
  durationSec: number;
  byteLength: number;
  method: 'webaudio' | 'ffmpeg-wasm' | 'none';
  note?: string;
}

const MAX_WAV_BYTES = 2_900_000; // Fits safely under Vercel's 4.5 MB JSON body limit after base64 expansion

function extFromFileName(name?: string): string {
  const m = (name || '').match(/\.([a-z0-9]{2,5})$/i);
  return m ? m[1].toLowerCase() : 'mp4';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Encodes a WebAudio AudioBuffer into compact mono WAV, lowering sample rate (16kHz -> 8kHz) for longer videos so payloads stay compact. */
function encodeAudioBufferMonoWav(buffer: AudioBuffer): { wavBytes: Uint8Array; sampleRate: number } | null {
  try {
    const srcRate = buffer.sampleRate;
    const duration = buffer.length / srcRate;
    // Choose 16 kHz for clips up to ~85s, 8 kHz for up to ~175s, capped cleanly to MAX_WAV_BYTES
    const targetRate = duration > 85 ? 8000 : 16000;
    const maxSamples = Math.floor((MAX_WAV_BYTES - 44) / 2);
    const totalSamples = Math.min(maxSamples, Math.floor(duration * targetRate));
    if (totalSamples < 800) return null;

    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const dataBytes = totalSamples * 2;
    const wav = new ArrayBuffer(44 + dataBytes);
    const view = new DataView(wav);

    const writeStr = (off: number, s: string) => {
      for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataBytes, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, targetRate, true);
    view.setUint32(28, targetRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataBytes, true);

    const ratio = srcRate / targetRate;
    let offset = 44;
    for (let i = 0; i < totalSamples; i++) {
      const idx = Math.min(ch0.length - 1, Math.floor(i * ratio));
      const sample = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
      const clamped = Math.max(-1, Math.min(1, sample));
      view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
      offset += 2;
    }

    return { wavBytes: new Uint8Array(wav), sampleRate: targetRate };
  } catch {
    return null;
  }
}

/**
 * Extracts a compressed mono MP3 audio track (`-vn -ac 1 -ar 16000 -b:a 32k`) via Single-Threaded
 * FFmpeg.wasm for uploaded files, or falls back to mono PCM WAV when FFmpeg cannot encode MP3
 * (or when operating on a synthetic in-memory demo clip).
 */
export async function extractMonoMp3Base64(
  asset: MediaAsset,
  onStatus?: (msg: string) => void
): Promise<ExtractedAudioResult> {
  if (typeof window !== 'undefined' && asset.file && asset.file.size <= 200 * 1024 * 1024) {
    let ff: FFmpeg | null = null;
    try {
      onStatus?.('Lade Single-Threaded FFmpeg.wasm für MP3-Extraktion…');
      ff = new FFmpeg();
      const coreJsUrl = new URL('./ffmpeg/ffmpeg-core.js', window.location.href).href;
      const coreWasmUrl = new URL('./ffmpeg/ffmpeg-core.wasm', window.location.href).href;
      await ff.load({
        coreURL: await toBlobURL(coreJsUrl, 'text/javascript'),
        wasmURL: await toBlobURL(coreWasmUrl, 'application/wasm'),
      });

      const inName = `in_${Date.now()}.${extFromFileName(asset.file.name || asset.name)}`;
      const outName = 'extracted.mp3';
      await ff.writeFile(inName, new Uint8Array(await asset.file.arrayBuffer()));
      onStatus?.('Extrahiere Mono-MP3 Audiospur (16 kHz · 32 kbps)…');
      const code = await ff.exec([
        '-y',
        '-i',
        inName,
        '-vn',
        '-ac',
        '1',
        '-ar',
        '16000',
        '-b:a',
        '32k',
        outName,
      ]);

      if (code === 0) {
        const out = await ff.readFile(outName);
        const bytes = out instanceof Uint8Array ? out : new Uint8Array();
        if (bytes.byteLength >= 400 && bytes.byteLength <= 3_200_000) {
          return {
            wavBase64: bytesToBase64(bytes),
            mimeType: 'audio/mpeg',
            durationSec: asset.duration,
            byteLength: bytes.byteLength,
            method: 'ffmpeg-wasm',
            note: `FFmpeg.wasm Mono-MP3 16 kHz · 32 kbps (${(bytes.byteLength / 1024).toFixed(0)} KB)`,
          };
        }
      }
    } catch {
      // Fall through to WAV extraction if video has no audio track or encoder is unavailable
    } finally {
      try {
        ff?.terminate();
      } catch {
        // Ignore cleanup
      }
    }
  }

  return extractMono16kWavBase64(asset, onStatus);
}

/**
 * Extracts mono WAV audio from an uploaded or loaded MediaAsset.
 * 1) Uses decoded WebAudio AudioBuffer when present (instant in-memory resample).
 * 2) Falls back to Single-Threaded FFmpeg.wasm (`ffmpeg-core.wasm`) when the browser video container didn't expose raw PCM via WebAudio.
 */
export async function extractMono16kWavBase64(
  asset: MediaAsset,
  onStatus?: (msg: string) => void
): Promise<ExtractedAudioResult> {
  // Path 1: Fast in-memory WebAudio AudioBuffer resample
  if (asset.audioBuffer) {
    onStatus?.('Extrahiere Audiospur aus WebAudio-Puffer…');
    const encoded = encodeAudioBufferMonoWav(asset.audioBuffer);
    if (encoded) {
      return {
        wavBase64: bytesToBase64(encoded.wavBytes),
        mimeType: 'audio/wav',
        durationSec: asset.duration,
        byteLength: encoded.wavBytes.byteLength,
        method: 'webaudio',
        note: `PCM Mono ${encoded.sampleRate} Hz`,
      };
    }
  }

  // Path 2: Single-threaded FFmpeg.wasm extraction for raw uploaded files (when browser available)
  if (typeof window !== 'undefined' && asset.file && asset.file.size <= 160 * 1024 * 1024) {
    let ff: FFmpeg | null = null;
    try {
      onStatus?.('Extrahiere Audiospur lokal via FFmpeg.wasm…');
      ff = new FFmpeg();
      const coreJsUrl = new URL('./ffmpeg/ffmpeg-core.js', window.location.href).href;
      const coreWasmUrl = new URL('./ffmpeg/ffmpeg-core.wasm', window.location.href).href;
      await ff.load({
        coreURL: await toBlobURL(coreJsUrl, 'text/javascript'),
        wasmURL: await toBlobURL(coreWasmUrl, 'application/wasm'),
      });

      const inName = `input_${Date.now()}.mp4`;
      const outName = 'extracted.wav';
      await ff.writeFile(inName, new Uint8Array(await asset.file.arrayBuffer()));
      const rate = asset.duration > 85 ? '8000' : '16000';
      const code = await ff.exec([
        '-i',
        inName,
        '-vn',
        '-ac',
        '1',
        '-ar',
        rate,
        '-t',
        String(Math.min(170, Math.max(1, Math.ceil(asset.duration)))),
        '-acodec',
        'pcm_s16le',
        outName,
      ]);

      if (code === 0) {
        const out = await ff.readFile(outName);
        const bytes = out instanceof Uint8Array ? out : new Uint8Array();
        if (bytes.byteLength > 44 && bytes.byteLength <= MAX_WAV_BYTES) {
          return {
            wavBase64: bytesToBase64(bytes),
            mimeType: 'audio/wav',
            durationSec: asset.duration,
            byteLength: bytes.byteLength,
            method: 'ffmpeg-wasm',
            note: `FFmpeg.wasm Mono ${rate} Hz`,
          };
        }
      }
    } catch {
      // Video may contain no audio track
    } finally {
      try {
        ff?.terminate();
      } catch {
        // Ignore cleanup
      }
    }
  }

  return {
    wavBase64: null,
    mimeType: 'audio/wav',
    durationSec: asset.duration,
    byteLength: 0,
    method: 'none',
    note: 'Keine decodierbare Audiospur gefunden.',
  };
}

/** Resamples a decoded AudioBuffer cleanly to 16 kHz mono Float32Array PCM for browser Whisper ONNX. */
function resampleBufferTo16kMono(buffer: AudioBuffer): Float32Array | null {
  try {
    const srcRate = buffer.sampleRate;
    const targetRate = 16000;
    const totalSamples = Math.floor((buffer.length / srcRate) * targetRate);
    if (totalSamples < 800) return null;

    const ch0 = buffer.getChannelData(0);
    const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
    const out = new Float32Array(totalSamples);
    const ratio = srcRate / targetRate;
    for (let i = 0; i < totalSamples; i++) {
      const idx = Math.min(ch0.length - 1, Math.floor(i * ratio));
      out[i] = ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx];
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * Extracts 16 kHz mono Float32 PCM samples from a MediaAsset for local Whisper ONNX STT.
 * Uses `asset.audioBuffer` if available or decodes via Web Audio API.
 */
export async function extractMono16kFloat32(
  asset: MediaAsset,
  onStatus?: (msg: string) => void
): Promise<Float32Array | null> {
  if (asset.audioBuffer) {
    onStatus?.('Bereite 16 kHz Mono-Audio für lokales Whisper ONNX vor…');
    return resampleBufferTo16kMono(asset.audioBuffer);
  }

  if (typeof window !== 'undefined' && asset.file) {
    try {
      onStatus?.('Decodiere Audiospur lokal via Web Audio…');
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (Ctx) {
        const ctx = new Ctx();
        try {
          const arrBuf = await asset.file.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arrBuf);
          return resampleBufferTo16kMono(decoded);
        } finally {
          await ctx.close().catch(() => {});
        }
      }
    } catch {
      // Video container audio codec might not decode in AudioContext
    }
  }
  return null;
}
