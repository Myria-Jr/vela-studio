import crypto from 'node:crypto';

interface Req {
  method?: string;
  body?: unknown;
  headers?: Record<string, string | string[] | undefined>;
}

interface Res {
  status: (code: number) => Res;
  setHeader?: (k: string, v: string) => void;
  json: (payload: unknown) => void;
  end?: () => void;
}

interface TranscriptWord {
  w: string;
  start: number;
  end: number;
}

interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
  words?: TranscriptWord[];
}

function setCors(res: Res) {
  res.setHeader?.('Access-Control-Allow-Origin', '*');
  res.setHeader?.('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader?.('Access-Control-Allow-Headers', 'Content-Type, x-groq-api-key');
}

function readHeader(req: Req, name: string): string | undefined {
  const val = req.headers?.[name] ?? req.headers?.[name.toLowerCase()];
  if (Array.isArray(val)) return val[0]?.trim();
  return typeof val === 'string' ? val.trim() : undefined;
}

function resolveGroqKey(req: Req): string | null {
  const headerKey = readHeader(req, 'x-groq-api-key');
  if (headerKey && headerKey.startsWith('gsk_')) return headerKey;
  if (headerKey && headerKey.length > 12) return headerKey;
  const envKey = process.env.GROQ_API_KEY?.trim();
  return envKey || null;
}

const WHISPER_MODEL = 'whisper-large-v3-turbo';
const LLAMA_MODEL = 'llama-3.3-70b-versatile';

async function transcribeWithGroqWhisper(
  groqKey: string,
  audioBase64: string,
  mimeType = 'audio/wav',
  language?: string
): Promise<{ language: string; segments: TranscriptSegment[]; source: 'groq-whisper' }> {
  const cleanB64 = audioBase64.includes(',') ? audioBase64.split(',', 2)[1] : audioBase64;
  const rawBytes = Buffer.from(cleanB64, 'base64');
  if (rawBytes.length < 400) {
    throw new Error('Extrahierte Audiospur war leer oder zu kurz für eine Transkription.');
  }

  const ext =
    mimeType.includes('mp3') || mimeType.includes('mpeg')
      ? 'mp3'
      : mimeType.includes('webm')
      ? 'webm'
      : mimeType.includes('m4a') || mimeType.includes('mp4')
      ? 'm4a'
      : 'wav';

  const form = new FormData();
  form.append('file', new Blob([rawBytes], { type: mimeType }), `audio.${ext}`);
  form.append('model', WHISPER_MODEL);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'segment');
  form.append('timestamp_granularities[]', 'word');
  if (language && (language === 'de' || language === 'en')) {
    form.append('language', language);
  }

  const resp = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
    },
    body: form,
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    if (resp.status === 401 || resp.status === 403) {
      throw new Error('Groq API-Schlüssel ungültig oder abgelaufen.');
    }
    if (resp.status === 429) {
      throw new Error('Groq Whisper Rate-Limit kurzzeitig erreicht. Bitte in wenigen Sekunden erneut versuchen.');
    }
    throw new Error(`Groq Whisper Fehler (${resp.status}): ${errText.slice(0, 220)}`);
  }

  const data = (await resp.json()) as {
    language?: string;
    text?: string;
    segments?: Array<{ start?: number; end?: number; text?: string }>;
    words?: Array<{ word?: string; start?: number; end?: number }>;
  };

  const allWords: TranscriptWord[] = (Array.isArray(data.words) ? data.words : [])
    .map((w) => ({
      w: String(w.word ?? '').trim(),
      start: Number(w.start ?? 0),
      end: Number(w.end ?? 0),
    }))
    .filter((w) => w.w && Number.isFinite(w.start) && Number.isFinite(w.end) && w.end > w.start);

  let segments: TranscriptSegment[] = (Array.isArray(data.segments) ? data.segments : [])
    .map((seg) => {
      const start = Number(seg.start ?? 0);
      const end = Number(seg.end ?? 0);
      const text = String(seg.text ?? '').trim();
      const segWords = allWords.filter((w) => {
        const mid = (w.start + w.end) * 0.5;
        return mid >= start - 0.04 && mid <= end + 0.04;
      });
      return {
        start: Number(start.toFixed(2)),
        end: Number(Math.max(start + 0.2, end).toFixed(2)),
        text,
        words: segWords.length > 0 ? segWords : undefined,
      };
    })
    .filter((s) => s.text.length > 0 && s.end > s.start);

  if (segments.length === 0 && typeof data.text === 'string' && data.text.trim()) {
    segments = [
      {
        start: 0,
        end: Math.max(1, allWords[allWords.length - 1]?.end || 3),
        text: data.text.trim(),
        words: allWords.length > 0 ? allWords : undefined,
      },
    ];
  }

  return {
    language: data.language || language || 'de',
    segments,
    source: 'groq-whisper',
  };
}

async function planCutsWithLlama(
  groqKey: string,
  args: {
    transcript: { language?: string; segments: TranscriptSegment[] };
    audioMeta: Record<string, unknown>;
    prompt: string;
  }
): Promise<Record<string, unknown>> {
  const duration = Math.max(0.5, Number(args.audioMeta?.duration) || 15);
  const refs = Array.isArray(args.audioMeta?.refs) ? args.audioMeta.refs : [];

  const systemPrompt = `Du bist der Schnitt-Planer von Vela Studio. Du arbeitest ehrlich und präzise ausschließlich auf Basis des echten Transkripts und der Audio-Pegel-Daten.
Antworte AUSSCHLIESSLICH mit validem JSON (kein Markdown, keine Erklärung davor oder danach) nach folgender Struktur:
{
  "title": string,
  "summary": string,
  "transcript": [{ "start": number, "end": number, "text": string, "words": [{ "w": string, "start": number, "end": number }] }],
  "keepSegments": [{ "start": number, "end": number, "speed": number, "reason": string }],
  "overlays": [{ "assetRef": string, "start": number, "end": number, "layout": "fullscreen"|"pip-top-right"|"pip-top-left"|"pip-bottom"|"center-card", "animationIn": "fade"|"slide-up"|"slide-left"|"zoom-in"|"pop"|"none", "animationOut": "fade"|"slide-down"|"zoom-out"|"none", "kenBurns": boolean, "reason": string }],
  "captions": { "presetId": "tiktok-pop"|"gaming-bold"|"minimal-lower"|"editorial-clean", "lines": [{ "start": number, "end": number, "text": string }] },
  "audio": { "voiceGainDb": number, "voiceClarity": boolean, "musicRef": string|null, "musicGainDb": number, "duckUnderSpeech": boolean, "duckDb": number, "musicFadeIn": number, "musicFadeOut": number, "targetLufs": number },
  "zooms": [{ "start": number, "end": number, "scale": number }]
}

Regeln:
- Erfinde KEINE gesprochenen Texte: Wenn transcript.segments leer ist, lasse transcript=[] und captions.lines=[].
- Alle Zeitwerte liegen streng zwischen 0 und ${duration.toFixed(2)} Sekunden.
- Entferne Pausen sauber anhand audioMeta.speechSegments und nutze 0.08s Atem-Polster.
- Verwende in overlays[].assetRef NUR hochgeladene IDs aus audioMeta.refs (z.B. image_1, broll_1).
- Wenn Geschwindigkeit gewünscht wird (z.B. 2x Speed), setze "speed": 2.0 am entsprechenden keepSegment.`;

  const userPayload = JSON.stringify({
    durationSec: duration,
    prompt: args.prompt,
    transcript: args.transcript,
    speechSegments: args.audioMeta?.speechSegments || [],
    musicBeats: args.audioMeta?.musicBeats || [],
    refs,
    previousPlan: args.audioMeta?.previousPlan || null,
  });

  const resp = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${groqKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: LLAMA_MODEL,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPayload },
      ],
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    if (resp.status === 401 || resp.status === 403) {
      throw new Error('Groq API-Schlüssel ungültig oder nicht autorisiert.');
    }
    if (resp.status === 429) {
      throw new Error('Groq Llama Rate-Limit erreicht. Bitte kurz warten.');
    }
    throw new Error(`Groq Llama Fehler (${resp.status}): ${errText.slice(0, 220)}`);
  }

  const completion = (await resp.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = completion.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('Groq Llama hat keinen Schnittplan zurückgegeben.');
  }
  return JSON.parse(content) as Record<string, unknown>;
}

export default async function handler(req: Req, res: Res) {
  setCors(res);
  if (req.method === 'OPTIONS') {
    res.status(204).end?.();
    return;
  }

  if (req.method === 'GET') {
    const configured = Boolean(process.env.GROQ_API_KEY?.trim());
    res.status(200).json({
      ok: true,
      configured,
      whisperModel: WHISPER_MODEL,
      llmModel: LLAMA_MODEL,
      requestId: crypto.randomUUID(),
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ message: 'Method not allowed' });
    return;
  }

  const groqKey = resolveGroqKey(req);
  if (!groqKey) {
    res.status(503).json({
      code: 'MISSING_GROQ_KEY',
      message:
        'Kein GROQ_API_KEY konfiguriert. Hinterlege GROQ_API_KEY in Vercel oder in den Engine-Einstellungen (alternativ kannst du die lokale Audio-DSP-Analyse ohne API-Key nutzen).',
    });
    return;
  }

  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}) as {
      mode?: 'transcribe' | 'plan' | 'full';
      audioBase64?: string;
      mimeType?: string;
      language?: string;
      transcript?: { language?: string; segments?: TranscriptSegment[] };
      audioMeta?: Record<string, unknown>;
      prompt?: string;
    };

    const mode = body.mode || 'full';

    let transcriptResult: { language?: string; segments: TranscriptSegment[]; source?: string } = {
      language: body.transcript?.language || body.language || 'de',
      segments: Array.isArray(body.transcript?.segments) ? body.transcript.segments : [],
      source: 'embedded',
    };

    if ((mode === 'transcribe' || mode === 'full') && body.audioBase64) {
      transcriptResult = await transcribeWithGroqWhisper(
        groqKey,
        body.audioBase64,
        body.mimeType || 'audio/wav',
        body.language
      );
      if (mode === 'transcribe') {
        res.status(200).json({
          ok: true,
          transcript: transcriptResult,
          whisperModel: WHISPER_MODEL,
        });
        return;
      }
    } else if (mode === 'transcribe' && !body.audioBase64) {
      res.status(400).json({
        message: 'Keine Audiodaten für die Transkription übergeben.',
      });
      return;
    }

    const plan = await planCutsWithLlama(groqKey, {
      transcript: transcriptResult,
      audioMeta: body.audioMeta || {},
      prompt: String(body.prompt || 'Schneide Sprechpausen sauber heraus.'),
    });

    res.status(200).json({
      ok: true,
      provider: 'groq',
      whisperModel: WHISPER_MODEL,
      llmModel: LLAMA_MODEL,
      transcript: transcriptResult,
      plan,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unbekannter Fehler in /api/ai-edit';
    res.status(500).json({ message: msg });
  }
}
