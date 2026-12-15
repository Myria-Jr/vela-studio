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
