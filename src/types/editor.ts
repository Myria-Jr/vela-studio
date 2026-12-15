export type AspectRatio = '9:16' | '16:9' | '1:1' | '4:5';

export type TrackType =
  | 'video-main'
  | 'video-overlay'
  | 'captions'
  | 'fx'
  | 'audio-sfx';

export type TransitionType =
  | 'none'
  | 'cross-dissolve'
  | 'whip-pan'
  | 'flash'
  | 'zoom-through'
  | 'glitch';

export type FxType =
  | 'camera-shake'
  | 'halation-glow'
  | 'film-grain'
  | 'anamorphic-flare'
  | 'chromatic-aberration'
  | 'crt-scanlines';

export type EasingType = 'apple-spring' | 'ease-out' | 'ease-in-out' | 'linear';

export interface Keyframe {
  id: string;
  /** Offset in seconds from the start of the clip */
  timeOffset: number;
  property: 'scale' | 'x' | 'y' | 'rotation' | 'opacity';
  value: number;
  easing: EasingType;
}

export interface SpeedPoint {
  /** Normalized position 0..1 across clip duration */
  t: number;
  /** Speed multiplier 0.25..4.0 */
  v: number;
}

export interface SpeedCurve {
  presetId: 'normal' | 'montage-burst' | 'bullet-time' | 'jump-in' | 'flash-out' | 'custom';
  points: SpeedPoint[];
}

export interface ColorGradeParams {
  /** -100 to 100 */
  exposure: number;
  /** -100 to 100 */
  contrast: number;
  /** -100 to 100 */
  highlights: number;
  /** -100 to 100 */
  shadows: number;
  /** -100 (cool) to 100 (warm) */
  temperature: number;
  /** -100 (green) to 100 (magenta) */
  tint: number;
  /** -100 to 100 */
  saturation: number;
  /** 0 to 100 */
  vignette: number;
  /** 0 to 100 */
  grain: number;
  lutId: string;
  /** 0 to 1 */
  lutIntensity: number;
}

export interface CaptionWord {
  word: string;
  /** Seconds relative to clip start */
  startOffset: number;
  /** Seconds relative to clip start */
  endOffset: number;
}

export interface CaptionStyle {
  presetId: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  textTransform: 'uppercase' | 'lowercase' | 'none';
  yPositionPct: number;
  textColor: string;
  activeWordColor: string;
  strokeColor: string;
  strokeWidth: number;
  shadowBlur: number;
  pillBackground: boolean;
  pillColor: string;
  animation: 'spring-pop' | 'slide-up' | 'smooth-fade' | 'typewriter';
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
  words: CaptionWord[];
}

export type DemoSceneId = 'keynote-raw' | 'viral-reference' | 'liquid-broll' | 'vertical-creator';

export interface MediaAsset {
  id: string;
  name: string;
  kind: 'video' | 'audio' | 'image';
  sourceType: 'uploaded' | 'procedural-demo';
  demoSceneId?: DemoSceneId;
  sfxKind?: 'whoosh' | 'riser' | 'pop' | 'shutter' | 'music-bed';
  file?: File;
  objectUrl?: string;
  duration: number;
  width: number;
  height: number;
  audioBuffer?: AudioBuffer;
  hasAudioTrack?: boolean;
  waveformPeaks: number[];
  thumbnails: string[];
  dominantColors: [string, string, string];
  transcriptSegments?: TranscriptSegment[];
}

export interface ClipTransform {
  scale: number;
  x: number;
  y: number;
  rotation: number;
  opacity: number;
  borderRadius: number;
}

export interface TimelineClip {
  id: string;
  trackId: string;
  type: TrackType;
  name: string;
  assetId?: string;
  /** Start time on the timeline in seconds */
  startTime: number;
  /** Duration on the timeline in seconds */
  duration: number;
  /** Start offset inside source media in seconds */
  sourceIn: number;
  /** End offset inside source media in seconds */
  sourceOut: number;
  transform: ClipTransform;
  keyframes: Keyframe[];
  speedCurve: SpeedCurve;
  freezeFrameAt?: number | null;
  colorGrade: ColorGradeParams;
  transitionIn: TransitionType;
  transitionDuration: number;
  volume: number;
  muted: boolean;
  fadeIn: number;
  fadeOut: number;
  duckUnderSpeech?: boolean;
  captionText?: string;
  captionWords?: CaptionWord[];
  captionStyle?: CaptionStyle;
  fxType?: FxType;
  fxIntensity?: number;
  aiOrigin?: 'manual' | 'style-dna' | 'ai-director' | 'smart-utility' | 'cut-bridge';
  /** Schnitt-Bridge overlay presentation (image / video overlays) */
  overlayLayout?:
    | 'fullscreen'
    | 'pip-top-right'
    | 'pip-top-left'
    | 'pip-bottom'
    | 'center-card'
    | 'banner-top'
    | 'badge-top-right';
  animationIn?: 'fade' | 'slide-up' | 'slide-left' | 'zoom-in' | 'pop' | 'none';
  animationOut?: 'fade' | 'slide-down' | 'zoom-out' | 'none';
  /** Seconds, default 0.35 */
  animationDuration?: number;
  kenBurns?: boolean;
  /** Mix gain in dB used by the FFmpeg renderer (0 = unity) */
  gainDb?: number;
  role?: 'voice' | 'music' | 'sfx';
  /** Human reason from the cut plan, shown in the inspector */
  planReason?: string;
}

export interface TimelineTrack {
  id: string;
  type: TrackType;
  label: string;
  color: string;
  muted: boolean;
  locked: boolean;
  hidden: boolean;
  clips: TimelineClip[];
}

export type DockTab =
  | 'media'
  | 'style-vault'
  | 'captions'
  | 'transitions'
  | 'luts'
  | 'effects'
  | 'audio';

export type RightTab = 'ai-director' | 'inspector';
export type AiSubMode = 'prompt' | 'style-dna';
export type TimelineTool = 'select' | 'razor';

export interface TimelineMarker {
  id: string;
  time: number;
  label: string;
  kind: 'hook' | 'topic' | 'highlight' | 'manual';
}

export interface HeadlineBadge {
  enabled: boolean;
  tag: string;
  text: string;
}

export interface ReframeSettings {
  fillMode: 'fit' | 'fill';
  focusX: number; // -1..1
  focusY: number; // -1..1
}
