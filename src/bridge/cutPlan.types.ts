/**
 * Vela Schnitt-Bridge — shared types.
 * Gemini produces a CutPlan (source-time based). The bridge validates it, maps it onto the
 * non-destructive timeline, and FFmpeg renders the timeline in the background.
 */

export type OverlayLayout =
  | 'fullscreen'
  | 'pip-top-right'
  | 'pip-top-left'
  | 'pip-bottom'
  | 'center-card';

export type OverlayAnimIn = 'fade' | 'slide-up' | 'slide-left' | 'zoom-in' | 'pop' | 'none';
export type OverlayAnimOut = 'fade' | 'slide-down' | 'zoom-out' | 'none';

export type CutCaptionPreset = 'tiktok-pop' | 'gaming-bold' | 'minimal-lower' | 'editorial-clean';

export type AttachmentRole = 'main' | 'overlay' | 'music';

export interface CutPlanWord {
  w: string;
  start: number;
  end: number;
}

export interface CutPlanTranscriptLine {
  start: number;
  end: number;
  text: string;
  words?: CutPlanWord[];
}

export interface CutPlanSegment {
  start: number;
  end: number;
  reason?: string;
}

export interface CutPlanOverlay {
  assetRef: string;
  start: number;
  end: number;
  layout: OverlayLayout;
  animationIn: OverlayAnimIn;
  animationOut: OverlayAnimOut;
  kenBurns: boolean;
  reason: string;
}

export interface CutPlanCaptionLine {
  start: number;
  end: number;
  text: string;
  emphasis?: string[];
}

export interface CutPlanAudio {
  voiceGainDb: number;
  voiceClarity: boolean;
  musicRef?: string;
  musicGainDb: number;
  duckUnderSpeech: boolean;
  duckDb: number;
  musicFadeIn: number;
  musicFadeOut: number;
  targetLufs: number;
}

export interface CutPlanZoom {
  start: number;
  end: number;
  scale: number;
}

export interface CutPlan {
  title: string;
  summary: string;
  transcript: CutPlanTranscriptLine[];
  keepSegments: CutPlanSegment[];
  overlays: CutPlanOverlay[];
  captions: {
    presetId: CutCaptionPreset;
    lines: CutPlanCaptionLine[];
  };
  audio: CutPlanAudio;
  zooms: CutPlanZoom[];
  coldOpenHook?: { start: number; end: number };
  autoColorGrade?: { exposure: number; contrast: number; shadows: number; saturation: number };
}

/** Asset reference handed to Gemini, e.g. { ref: 'image_1', assetId, role } */
export interface BridgeAssetRef {
  ref: string;
  assetId: string;
  role: AttachmentRole;
  kind: 'video' | 'image' | 'audio';
  name: string;
  duration: number;
}

export interface CutPlanContext {
  mainDuration: number;
  refs: BridgeAssetRef[];
}

export interface CutPlanStats {
  removedSeconds: number;
  cutCount: number;
  overlayCount: number;
  captionLines: number;
  finalDuration: number;
}

export type RenderEngine = 'ffmpeg-wasm' | 'ffmpeg-native';

export interface RenderJobState {
  status: 'idle' | 'loading' | 'rendering' | 'done' | 'error' | 'cancelled';
  progress: number; // 0..1
  engine: RenderEngine | null;
  message: string;
  error?: string;
  outputUrl?: string;
  outputName?: string;
  outputBytes?: number;
  startedAt?: number;
}
