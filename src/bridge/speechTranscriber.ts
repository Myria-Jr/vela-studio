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
 * Dedicated verbatim audio transcription pass using `gemini-3.5-transcribe`
 * (with graceful fallback to `gemini-4-hydrogen`) so subtitles and sentence-synced
 * image overlays match every exact spoken German/English word.
 */
export async function transcribeAudioWithGemini(
  ai: GoogleGenAI,
  mainAsset: MediaAsset,
  onProgress?: (pct: number, stage: string) => void
): Promise<CutPlanTranscriptLine[]> {
  try {
    onProgress?.(32, 'Transkribiere gesprochene Wörter auf Zeitcode…');
    const videoBlock = await prepareVideoInputBlock(ai, mainAsset, onProgress);

    const requestPayload = {
      system_instruction:
        'Transkribiere ALLES Gesprochene wortwörtlich in der Originalsprache (Deutsch oder Englisch) mit exakten Sekunden-Zeitstempeln pro Satz und pro Wort. Keine Zusammenfassung, sondern exaktes Zitat.',
      input: [
        {
          type: 'text',
          text: `Transkribiere Video "${mainAsset.name}" (${mainAsset.duration.toFixed(2)}s) wortgenau für Untertitel und Bild-Timing.`,
        },
        videoBlock as unknown as Record<string, unknown>,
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
