import type {
  AspectRatio,
  CaptionStyle,
  ColorGradeParams,
  FxType,
  HeadlineBadge,
  Keyframe,
  SpeedCurve,
  TimelineMarker,
  TransitionType,
} from './editor';

export interface StyleDNABlueprint {
  id: string;
  name: string;
  sourceVideoName: string;
  createdAt: string;
  summary: string;
  pacing: {
    enabled: boolean;
    avgClipDurationSec: number;
    silenceThresholdDb: number;
    minSilenceGapSec: number;
    jumpCutCadence: 'snappy' | 'balanced' | 'cinematic';
    beatSyncStrength: number; // 0..1
  };
  motion: {
    enabled: boolean;
    punchInScale: number; // e.g. 1.14
    alternatingZoom: boolean;
    cameraShakeIntensity: number; // 0..1
    dominantTransition: TransitionType;
    transitionDurationSec: number;
  };
  color: {
    enabled: boolean;
    lutId: string;
    grade: ColorGradeParams;
    paletteHex: [string, string, string];
  };
  captions: {
    enabled: boolean;
    style: CaptionStyle;
  };
  audio: {
    enabled: boolean;
    musicDuckDb: number;
    sfxDensity: 'none' | 'subtle' | 'high';
    preferredSfx: 'whoosh' | 'riser' | 'pop' | 'shutter';
  };
}

export type EDLOperation =
  | {
      op: 'slice_and_remove_ranges';
      description: string;
      removeRanges: Array<{ start: number; end: number }>;
    }
  | {
      op: 'subdivide_clips_by_rhythm';
      description: string;
      targetClipDurationSec: number;
      jitterSec?: number;
    }
  | {
      op: 'tighten_cuts';
      description: string;
      factor: number; // e.g. 0.8 = 20% tighter
    }
  | {
      op: 'set_clip_keyframes';
      description: string;
      targetClipIndex?: number; // undefined = all main clips
      alternatingOnly?: boolean;
      clearKeyframes?: boolean;
      keyframes?: Array<Omit<Keyframe, 'id'>>;
    }
  | {
      op: 'set_color_grade';
      description: string;
      grade: Partial<ColorGradeParams>;
    }
  | {
      op: 'set_transitions';
      description: string;
      transition: TransitionType;
      duration: number;
    }
  | {
      op: 'set_speed_curve';
      description: string;
      targetClipIndex?: number;
      speedCurve: SpeedCurve;
    }
  | {
      op: 'generate_captions';
      description: string;
      style: Partial<CaptionStyle>;
    }
  | {
      op: 'update_caption_style';
      description: string;
      style: Partial<CaptionStyle>;
    }
  | {
      op: 'inject_sfx_on_cuts';
      description: string;
      sfxKind: 'whoosh' | 'riser' | 'pop' | 'shutter';
      volume: number;
      everyNthCut?: number;
    }
  | {
      op: 'configure_music_ducking';
      description: string;
      duckUnderSpeech: boolean;
      musicVolume: number;
    }
  | {
      op: 'add_fx_layer';
      description: string;
      fxType: FxType;
      intensity: number;
    }
  | {
      op: 'auto_reframe';
      description: string;
      aspectRatio: AspectRatio;
      focusX?: number;
      focusY?: number;
      scaleBoost?: number;
    }
  | {
      op: 'set_headline_badge';
      description: string;
      badge: HeadlineBadge;
    }
  | {
      op: 'set_chapter_markers';
      description: string;
      markers: Array<{
        timeRatio?: number;
        timeSec?: number;
        label: string;
        kind: TimelineMarker['kind'];
      }>;
    };

export interface ExecutionChecklistStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done';
}

export interface CompiledEDL {
  id: string;
  title: string;
  reasoning: string;
  engine: 'local-neural' | 'gemini-4' | 'gemini-bridge';
  executionSteps: ExecutionChecklistStep[];
  operations: EDLOperation[];
}

export interface ChatAttachmentRef {
  assetId: string;
  name: string;
  kind: 'video' | 'image' | 'audio';
  role: 'main' | 'overlay' | 'music';
  thumbnail?: string;
  duration: number;
}

export interface AIChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  edl?: CompiledEDL;
  checklist?: ExecutionChecklistStep[];
  attachments?: ChatAttachmentRef[];
  /** Present when the message carries a Schnitt-Bridge cut plan */
  cutPlanId?: string;
  /** Present when the message carries a myriaaa/vela-ai-v5 interactive classification table */
  velaClassificationId?: string;
  isError?: boolean;
}

export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-argon'
  | 'gemini-4-carbon'
  | 'gemini-3.5-flash-lite';

export interface GeminiConfig {
  apiKey: string;
  groqApiKey?: string;
  hfToken?: string;
  model: GeminiModelId;
  connected: boolean;
  lastLatencyMs?: number;
  lastInteractionId?: string;
}
