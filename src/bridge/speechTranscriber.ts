import { GoogleGenAI } from '@google/genai';
import { extractTextFromInteraction, prepareVideoInputBlock } from '../engine/geminiBridge.ts';
import type { MediaAsset } from '../types/editor.ts';
import type { CutPlanTranscriptLine } from './cutPlan.types.ts';
import { extractJsonObject, parseTimeValue } from './cutPlanSchema.ts';

const TRANSCRIPT_SCHEMA = {
  type: 'object',
  properties: {
    language: { type: 'string' },
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          start: { type: 'number' },
          end: { type: 'number' },
          text: { type: 'string' },
          words: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                w: { type: 'string' },
                start: { type: 'number' },
                end: { type: 'number' },
              },
              required: ['w', 'start', 'end'],
            },
          },
        },
        required: ['start', 'end', 'text'],
      },
    },
  },
  required: ['lines'],
} as const;

/**
 * Downsamples an in-memory WebAudio AudioBuffer into a compact 16 kHz mono WAV (~32 KB/s)
 * so speech transcription hears every word sharply in seconds without uploading multi-hundred-MB 4K video files.
 */
function encodeAudioBufferToWavBase64(buffer: AudioBuffer, maxSec = 180): string | null {
  try {
    const targetRate = 16000;
    const srcRate = buffer.sampleRate;
    const totalSamples = Math.min(Math.floor(maxSec * targetRate), Math.floor((buffer.length / srcRate) * targetRate));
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

    const bytes = new Uint8Array(wav);
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  } catch {
    return null;
  }
}

/**
 * Dedicated verbatim audio transcription pass using `gemini-3.5-transcribe`
 * (using compact 16 kHz WAV when audioBuffer exists, or full video input fallback)
 * so subtitles and sentence-synced image overlays match every spoken German/English word.
 */
export async function transcribeAudioWithGemini(
  ai: GoogleGenAI,
  mainAsset: MediaAsset,
  onProgress?: (pct: number, stage: string) => void
): Promise<CutPlanTranscriptLine[]> {
  try {
    onProgress?.(32, 'Höre Tonspur wortgenau ab…');

    const fastAudioB64 = mainAsset.audioBuffer
      ? encodeAudioBufferToWavBase64(mainAsset.audioBuffer)
      : null;

    const mediaBlock = fastAudioB64
      ? { type: 'audio', data: fastAudioB64, mime_type: 'audio/wav' }
      : await prepareVideoInputBlock(ai, mainAsset, onProgress);

    const requestPayload = {
      system_instruction:
        'Transkribiere ALLES Gesprochene wortwörtlich in der Originalsprache (Deutsch oder Englisch) mit exakten Sekunden-Zeitstempeln pro Satz und pro Wort. Keine Zusammenfassung, sondern exaktes Zitat.',
      input: [
        {
          type: 'text',
          text: `Transkribiere die Sprache aus "${mainAsset.name}" (${mainAsset.duration.toFixed(2)}s) wortwörtlich mit genauen Sekunden-Zeitstempeln für Untertitel und Bild-Timing.`,
        },
        mediaBlock as unknown as Record<string, unknown>,
      ] as never,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: TRANSCRIPT_SCHEMA,
      } as never,
    };

    let interaction: unknown;
    try {
      interaction = await ai.interactions.create({
        model: 'gemini-3.5-transcribe',
        ...requestPayload,
      });
    } catch {
      interaction = await ai.interactions.create({
        model: 'gemini-4-hydrogen',
        ...requestPayload,
      });
    }

    const raw = extractTextFromInteraction(interaction);
    const parsed = extractJsonObject(raw) as { lines?: Array<Record<string, unknown>> };
    const D = Math.max(0.5, mainAsset.duration);
    const lines: CutPlanTranscriptLine[] = (Array.isArray(parsed?.lines) ? parsed.lines : [])
      .map((l) => {
        const start = Math.max(0, Math.min(D, parseTimeValue(l.start)));
        const end = Math.max(start + 0.2, Math.min(D, parseTimeValue(l.end)));
        const words = (Array.isArray(l.words) ? (l.words as Array<Record<string, unknown>>) : [])
          .map((w) => ({
            w: String(w.w ?? '').trim(),
            start: Math.max(0, Math.min(D, parseTimeValue(w.start))),
            end: Math.max(0, Math.min(D, parseTimeValue(w.end))),
          }))
          .filter((w) => w.w && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start);

        return {
          start: Number(start.toFixed(2)),
          end: Number(end.toFixed(2)),
          text: String(l.text ?? '').trim(),
          words: words.length > 0 ? words : undefined,
        };
      })
      .filter((l) => l.text && Number.isFinite(l.start) && Number.isFinite(l.end) && l.end > l.start)
      .sort((a, b) => a.start - b.start);

    return lines;
  } catch {
    return [];
  }
}
