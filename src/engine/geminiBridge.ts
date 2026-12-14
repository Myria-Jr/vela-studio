import { GoogleGenAI } from '@google/genai';
import {
  CAPTION_STYLE_PRESETS,
  DEFAULT_COLOR_GRADE,
} from '../constants/presets.ts';
import type { AspectRatio, MediaAsset, TimelineTrack } from '../types/editor.ts';
import type {
  CompiledEDL,
  GeminiConfig,
  StyleDNABlueprint,
} from '../types/edl.ts';
import { encodeDemoAssetToFile } from './demoMedia.ts';

export function extractTextFromInteraction(interaction: unknown): string {
  const obj = interaction as {
    output_text?: string | null;
    steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  };
  if (typeof obj?.output_text === 'string' && obj.output_text.trim()) {
    return obj.output_text;
  }
  const steps = obj?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const s = steps[i];
    if (s.type === 'model_output' && Array.isArray(s.content)) {
      const txt = s.content
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join('\n');
      if (txt.trim()) return txt;
    }
  }
  return '';
}

export async function fileToBase64(file: File | Blob): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export async function prepareVideoInputBlock(
  ai: GoogleGenAI,
  asset: MediaAsset,
  onProgress?: (pct: number, stage: string) => void
): Promise<{ type: 'video'; data?: string; uri?: string; mime_type: string }> {
  onProgress?.(20, 'Preparing video payload for Gemini 4 multimodal analysis...');
  const file = await encodeDemoAssetToFile(asset);
  const mimeType = file.type || 'video/mp4';

  if (file.size < 14 * 1024 * 1024) {
    onProgress?.(45, 'Encoding inline video stream...');
    const b64 = await fileToBase64(file);
    return {
      type: 'video',
      data: b64,
      mime_type: mimeType,
    };
  }

  onProgress?.(35, 'Uploading video via Gemini Files API...');
  const uploaded = await ai.files.upload({
    file,
    config: { mimeType },
  });

  let state = uploaded.state;
  let fileInfo = uploaded;
  while (state === 'PROCESSING') {
    onProgress?.(55, 'Waiting for Gemini video indexing...');
    await new Promise((r) => setTimeout(r, 3000));
    fileInfo = await ai.files.get({ name: uploaded.name || '' });
    state = fileInfo.state;
  }
  if (state === 'FAILED') {
    throw new Error('Gemini file processing failed.');
  }

  return {
    type: 'video',
    uri: fileInfo.uri || '',
    mime_type: fileInfo.mimeType || mimeType,
  };
}

export async function testGeminiConnection(
  apiKey: string,
  model: GeminiConfig['model']
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  const t0 = performance.now();
  const ai = new GoogleGenAI({ apiKey });
  const interaction = await ai.interactions.create({
    model,
    input: 'Respond with exactly: VELA_READY',
  });
  const latencyMs = Math.round(performance.now() - t0);
  const txt = extractTextFromInteraction(interaction);
  return {
    ok: true,
    latencyMs,
    message: txt || 'Connected via Gemini Interactions API',
  };
}

const STYLE_DNA_SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    summary: { type: 'string' },
    avgClipDurationSec: { type: 'number' },
    jumpCutCadence: { type: 'string', enum: ['snappy', 'balanced', 'cinematic'] },
    beatSyncStrength: { type: 'number' },
    punchInScale: { type: 'number' },
    alternatingZoom: { type: 'boolean' },
    dominantTransition: {
      type: 'string',
      enum: ['none', 'cross-dissolve', 'whip-pan', 'flash', 'zoom-through', 'glitch'],
    },
    lutId: {
      type: 'string',
      enum: [
        'none',
        'apple-noir',
        'teal-orange',
        'kodak-2383',
        'cyberpunk-neon',
        'fuji-eterna',
        'silver-mono',
        'golden-hour',
      ],
    },
    contrast: { type: 'number' },
    temperature: { type: 'number' },
    saturation: { type: 'number' },
    vignette: { type: 'number' },
    captionPresetId: {
      type: 'string',
      enum: ['hormozi-pop', 'minimal-apple', 'neon-pill', 'editorial-clean'],
    },
    sfxDensity: { type: 'string', enum: ['none', 'subtle', 'high'] },
    preferredSfx: { type: 'string', enum: ['whoosh', 'riser', 'pop', 'shutter'] },
  },
  required: [
    'name',
    'summary',
    'avgClipDurationSec',
    'jumpCutCadence',
    'punchInScale',
    'dominantTransition',
    'lutId',
    'captionPresetId',
    'preferredSfx',
  ],
};

export async function extractStyleDnaWithGemini(
  referenceAsset: MediaAsset,
  config: GeminiConfig,
  onProgress?: (pct: number, stage: string) => void
): Promise<StyleDNABlueprint> {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });
  const videoBlock = await prepareVideoInputBlock(ai, referenceAsset, onProgress);

  onProgress?.(72, `Analyzing reference cut with ${config.model} (Interactions API)...`);
  const interaction = await ai.interactions.create({
    model: config.model,
    system_instruction:
      'You are an experienced creative film editor. Watch the reference video and extract its exact editorial style profile (cut rhythm, punch-in zoom cadence, transitions, color grading LUT, caption typography, and SFX density). Output strictly valid JSON matching the schema.',
    input: [
      videoBlock as never,
      {
        type: 'text',
        text: 'Analyze this reference edit and return its editorial style parameters as JSON.',
      },
    ],
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: STYLE_DNA_SCHEMA,
    } as never,
  });

  const raw = extractTextFromInteraction(interaction);
  const parsed = JSON.parse(raw);

  onProgress?.(100, 'Gemini 4 Reference Profile Ready');

  return {
    id: `dna-gemini-${Date.now()}`,
    name: parsed.name || `${referenceAsset.name} Reference Match`,
    sourceVideoName: referenceAsset.name,
    createdAt: new Date().toISOString(),
    summary: parsed.summary || 'Editorial reference profile analyzed by Gemini 4.',
    pacing: {
      enabled: true,
      avgClipDurationSec: Number(parsed.avgClipDurationSec) || 1.8,
      silenceThresholdDb: -36,
      minSilenceGapSec: 0.25,
      jumpCutCadence: parsed.jumpCutCadence || 'snappy',
      beatSyncStrength: Number(parsed.beatSyncStrength ?? 0.8),
    },
    motion: {
      enabled: true,
      punchInScale: Number(parsed.punchInScale) || 1.14,
      alternatingZoom: Boolean(parsed.alternatingZoom ?? true),
      cameraShakeIntensity: 0.1,
      dominantTransition: parsed.dominantTransition || 'whip-pan',
      transitionDurationSec: 0.32,
    },
    color: {
      enabled: true,
      lutId: parsed.lutId || 'apple-noir',
      grade: {
        ...DEFAULT_COLOR_GRADE,
        lutId: parsed.lutId || 'apple-noir',
        lutIntensity: 0.88,
        contrast: Number(parsed.contrast ?? 18),
        temperature: Number(parsed.temperature ?? 0),
        saturation: Number(parsed.saturation ?? 4),
        vignette: Number(parsed.vignette ?? 24),
      },
      paletteHex: referenceAsset.dominantColors || ['#161618', '#A8A5A0', '#D6D3CD'],
    },
    captions: {
      enabled: true,
      style:
        CAPTION_STYLE_PRESETS[parsed.captionPresetId] ||
        CAPTION_STYLE_PRESETS['hormozi-pop'],
    },
    audio: {
      enabled: true,
      musicDuckDb: -14,
      sfxDensity: parsed.sfxDensity || 'high',
      preferredSfx: parsed.preferredSfx || 'whoosh',
    },
  };
}

const EDL_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    reasoning: { type: 'string' },
    steps: {
      type: 'array',
      items: { type: 'string' },
    },
    operations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          op: {
            type: 'string',
            enum: [
              'subdivide_clips_by_rhythm',
              'tighten_cuts',
              'set_clip_keyframes',
              'set_color_grade',
              'set_transitions',
              'generate_captions',
              'update_caption_style',
              'inject_sfx_on_cuts',
              'configure_music_ducking',
              'add_fx_layer',
              'auto_reframe',
            ],
          },
          description: { type: 'string' },
          targetClipDurationSec: { type: 'number' },
          factor: { type: 'number' },
          targetClipIndex: { type: 'number' },
          alternatingOnly: { type: 'boolean' },
          clearKeyframes: { type: 'boolean' },
          punchScale: { type: 'number' },
          lutId: { type: 'string' },
          contrast: { type: 'number' },
          temperature: { type: 'number' },
          saturation: { type: 'number' },
          vignette: { type: 'number' },
          transition: { type: 'string' },
          duration: { type: 'number' },
          captionPresetId: { type: 'string' },
          sfxKind: { type: 'string' },
          volume: { type: 'number' },
          fxType: { type: 'string' },
          aspectRatio: { type: 'string' },
        },
        required: ['op', 'description'],
      },
    },
  },
  required: ['title', 'reasoning', 'steps', 'operations'],
};

export async function directPromptToEdlWithGemini(
  prompt: string,
  targetAsset: MediaAsset | undefined,
  currentTracks: TimelineTrack[],
  currentAspectRatio: AspectRatio,
  config: GeminiConfig
): Promise<{ edl: CompiledEDL; interactionId: string }> {
  const ai = new GoogleGenAI({ apiKey: config.apiKey });

  const mainClipsSummary =
    currentTracks
      .find((t) => t.type === 'video-main')
      ?.clips.map((c, i) => `#${i + 1}:${c.name}(${c.startTime.toFixed(1)}s-${(c.startTime + c.duration).toFixed(1)}s)`)
      .join(', ') || 'empty';

  const inputBlocks: Array<Record<string, unknown>> = [];
  if (targetAsset && !config.lastInteractionId) {
    try {
      const videoBlock = await prepareVideoInputBlock(ai, targetAsset);
      inputBlocks.push(videoBlock);
    } catch {
      // Proceed with timeline metadata if encoding skipped
    }
  }

  inputBlocks.push({
    type: 'text',
    text: `Current Aspect Ratio: ${currentAspectRatio}. Main Track Clips: [${mainClipsSummary}].\nUser Directing Instruction: "${prompt}"\nCompile this into non-destructive JSON EDL operations.`,
  });

  const interaction = await ai.interactions.create({
    model: config.model,
    previous_interaction_id: config.lastInteractionId,
    system_instruction:
      'You are Vela Studio Director. Translate natural-language video editing instructions into structured EDL operations matching the schema. Keep titles concise and reasoning transparent.',
    input: inputBlocks as never,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: EDL_RESPONSE_SCHEMA,
    } as never,
  });

  const raw = extractTextFromInteraction(interaction);
  const parsed = JSON.parse(raw);

  const normalizedOps = (parsed.operations || []).map((o: Record<string, unknown>) => {
    if (o.op === 'set_clip_keyframes') {
      return {
        op: 'set_clip_keyframes' as const,
        description: String(o.description || 'Update keyframes'),
        targetClipIndex: typeof o.targetClipIndex === 'number' ? o.targetClipIndex : undefined,
        alternatingOnly: Boolean(o.alternatingOnly ?? true),
        clearKeyframes: Boolean(o.clearKeyframes ?? false),
        keyframes: o.clearKeyframes
          ? undefined
          : [
              { timeOffset: 0, property: 'scale' as const, value: 1.0, easing: 'apple-spring' as const },
              {
                timeOffset: 0.42,
                property: 'scale' as const,
                value: Number(o.punchScale ?? 1.14),
                easing: 'apple-spring' as const,
              },
            ],
      };
    }
    if (o.op === 'set_color_grade') {
      return {
        op: 'set_color_grade' as const,
        description: String(o.description || 'Color grade'),
        grade: {
          lutId: String(o.lutId || 'apple-noir'),
          contrast: Number(o.contrast ?? 18),
          temperature: Number(o.temperature ?? -8),
          saturation: Number(o.saturation ?? -6),
          vignette: Number(o.vignette ?? 28),
          lutIntensity: 0.9,
        },
      };
    }
    if (o.op === 'generate_captions' || o.op === 'update_caption_style') {
      const preset =
        CAPTION_STYLE_PRESETS[String(o.captionPresetId || 'hormozi-pop')] ||
        CAPTION_STYLE_PRESETS['hormozi-pop'];
      return {
        op: o.op as 'generate_captions' | 'update_caption_style',
        description: String(o.description || 'Captions'),
        style: preset,
      };
    }
    if (o.op === 'inject_sfx_on_cuts') {
      return {
        op: 'inject_sfx_on_cuts' as const,
        description: String(o.description || 'SFX'),
        sfxKind: (o.sfxKind as 'whoosh' | 'riser' | 'pop' | 'shutter') || 'whoosh',
        volume: Number(o.volume ?? 0.55),
        everyNthCut: 1,
      };
    }
    return o;
  });

  const edl: CompiledEDL = {
    id: `edl-g4-${Date.now()}`,
    title: parsed.title || 'Gemini 4 Director Pass',
    reasoning: parsed.reasoning || 'Directed via Gemini 4 Interactions API.',
    engine: 'gemini-4',
    executionSteps: (parsed.steps || ['Applying Gemini 4 EDL']).map(
      (label: string, idx: number) => ({
        id: `g4-step-${idx}`,
        label,
        status: 'pending' as const,
      })
    ),
    operations: normalizedOps,
  };

  return { edl, interactionId: (interaction as { id?: string }).id || '' };
}
