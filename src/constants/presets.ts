import type {
  AspectRatio,
  CaptionStyle,
  ColorGradeParams,
  FxType,
  SpeedCurve,
  TransitionType,
} from '../types/editor';
import type { StyleDNABlueprint } from '../types/edl';

export const DEFAULT_COLOR_GRADE: ColorGradeParams = {
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  temperature: 0,
  tint: 0,
  saturation: 0,
  vignette: 0,
  grain: 0,
  lutId: 'none',
  lutIntensity: 0.85,
};

export interface LutPreset {
  id: string;
  name: string;
  category: string;
  swatch: string;
  grade: Partial<ColorGradeParams>;
}

export const LUT_PRESETS: LutPreset[] = [
  {
    id: 'none',
    name: 'Neutral Rec.709',
    category: 'Natural',
    swatch: 'linear-gradient(135deg, #3f3f46, #a1a1aa)',
    grade: { ...DEFAULT_COLOR_GRADE, lutId: 'none', lutIntensity: 0 },
  },
  {
    id: 'gaming-clarity',
    name: 'Gaming Clarity Boost',
    category: 'Creator',
    swatch: 'linear-gradient(135deg, #09090b, #3f3f46, #f5f5f7)',
    grade: {
      exposure: 4,
      contrast: 24,
      highlights: 8,
      shadows: 10,
      temperature: -2,
      tint: 0,
      saturation: 12,
      vignette: 14,
      grain: 0,
      lutId: 'gaming-clarity',
      lutIntensity: 0.9,
    },
  },
  {
    id: 'creator-crisp',
    name: 'Creator Punch Crisp',
    category: 'Creator',
    swatch: 'linear-gradient(135deg, #18181b, #52525b, #e7d3a8)',
    grade: {
      exposure: 3,
      contrast: 16,
      highlights: -8,
      shadows: 8,
      temperature: 6,
      tint: 0,
      saturation: 8,
      vignette: 16,
      grain: 4,
      lutId: 'creator-crisp',
      lutIntensity: 0.85,
    },
  },
  {
    id: 'warm-stone',
    name: 'Clean Vlog Warm Stone',
    category: 'Creator',
    swatch: 'linear-gradient(135deg, #272420, #78716c, #d6d3cd)',
    grade: {
      exposure: 3,
      contrast: 8,
      highlights: -10,
      shadows: 10,
      temperature: 10,
      tint: 1,
      saturation: 2,
      vignette: 14,
      grain: 6,
      lutId: 'warm-stone',
      lutIntensity: 0.8,
    },
  },
  {
    id: 'apple-noir',
    name: 'Obsidian Studio Matte',
    category: 'Editorial',
    swatch: 'linear-gradient(135deg, #09090b, #27272a, #a1a1aa)',
    grade: {
      exposure: -3,
      contrast: 18,
      highlights: -14,
      shadows: -10,
      temperature: -6,
      tint: 0,
      saturation: -12,
      vignette: 26,
      grain: 6,
      lutId: 'apple-noir',
      lutIntensity: 0.84,
    },
  },
  {
    id: 'kodak-2383',
    name: 'Kodak 2383 Film',
    category: 'Film',
    swatch: 'linear-gradient(135deg, #29180d, #92400e, #e7c68e)',
    grade: {
      exposure: 2,
      contrast: 16,
      highlights: -14,
      shadows: 6,
      temperature: 12,
      tint: 2,
      saturation: 6,
      vignette: 22,
      grain: 14,
      lutId: 'kodak-2383',
      lutIntensity: 0.84,
    },
  },
  {
    id: 'fuji-eterna',
    name: 'Fuji Eterna Soft',
    category: 'Film',
    swatch: 'linear-gradient(135deg, #1c201e, #4b524d, #d4d4d8)',
    grade: {
      exposure: 4,
      contrast: -4,
      highlights: -16,
      shadows: 12,
      temperature: -2,
      tint: -2,
      saturation: -10,
      vignette: 14,
      grain: 12,
      lutId: 'fuji-eterna',
      lutIntensity: 0.8,
    },
  },
  {
    id: 'silver-mono',
    name: 'Leica Silver Mono',
    category: 'Monochrome',
    swatch: 'linear-gradient(135deg, #09090b, #52525b, #f4f4f5)',
    grade: {
      exposure: 0,
      contrast: 26,
      highlights: 8,
      shadows: -12,
      temperature: 0,
      tint: 0,
      saturation: -100,
      vignette: 32,
      grain: 18,
      lutId: 'silver-mono',
      lutIntensity: 1.0,
    },
  },
];

export const CAPTION_STYLE_PRESETS: Record<string, CaptionStyle> = {
  'tiktok-storyteller': {
    presetId: 'tiktok-storyteller',
    fontFamily: 'Inter, -apple-system, sans-serif',
    fontSize: 44,
    fontWeight: 800,
    textTransform: 'none',
    yPositionPct: 77,
    textColor: '#F5F5F7',
    activeWordColor: '#FDE047',
    strokeColor: '#09090B',
    strokeWidth: 5.5,
    shadowBlur: 18,
    pillBackground: false,
    pillColor: 'rgba(9,9,11,0.75)',
    animation: 'spring-pop',
  },
  'gaming-news': {
    presetId: 'gaming-news',
    fontFamily: 'Inter, -apple-system, sans-serif',
    fontSize: 46,
    fontWeight: 900,
    textTransform: 'uppercase',
    yPositionPct: 75,
    textColor: '#FFFFFF',
    activeWordColor: '#FACC15',
    strokeColor: '#09090B',
    strokeWidth: 6.5,
    shadowBlur: 20,
    pillBackground: false,
    pillColor: 'rgba(9,9,11,0.82)',
    animation: 'spring-pop',
  },
  'viral-shorts': {
    presetId: 'viral-shorts',
    fontFamily: 'Inter, -apple-system, sans-serif',
    fontSize: 40,
    fontWeight: 700,
    textTransform: 'none',
    yPositionPct: 78,
    textColor: '#E4E4E7',
    activeWordColor: '#FFFFFF',
    strokeColor: '#09090B',
    strokeWidth: 3.5,
    shadowBlur: 16,
    pillBackground: true,
    pillColor: 'rgba(22, 22, 24, 0.84)',
    animation: 'slide-up',
  },
  'clean-vlog': {
    presetId: 'clean-vlog',
    fontFamily: '-apple-system, BlinkMacSystemFont, Inter, sans-serif',
    fontSize: 33,
    fontWeight: 500,
    textTransform: 'lowercase',
    yPositionPct: 82,
    textColor: '#D6D3CD',
    activeWordColor: '#FFFFFF',
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowBlur: 14,
    pillBackground: true,
    pillColor: 'rgba(18, 18, 20, 0.78)',
    animation: 'smooth-fade',
  },
  'hormozi-pop': {
    presetId: 'hormozi-pop',
    fontFamily: 'Inter, -apple-system, sans-serif',
    fontSize: 44,
    fontWeight: 800,
    textTransform: 'uppercase',
    yPositionPct: 76,
    textColor: '#F5F5F7',
    activeWordColor: '#FDE047',
    strokeColor: '#09090B',
    strokeWidth: 5.5,
    shadowBlur: 16,
    pillBackground: false,
    pillColor: 'rgba(9,9,11,0.72)',
    animation: 'spring-pop',
  },
  'minimal-apple': {
    presetId: 'minimal-apple',
    fontFamily: '-apple-system, BlinkMacSystemFont, Inter, sans-serif',
    fontSize: 33,
    fontWeight: 500,
    textTransform: 'lowercase',
    yPositionPct: 82,
    textColor: '#D6D3CD',
    activeWordColor: '#FFFFFF',
    strokeColor: '#000000',
    strokeWidth: 0,
    shadowBlur: 14,
    pillBackground: true,
    pillColor: 'rgba(18, 18, 20, 0.78)',
    animation: 'smooth-fade',
  },
};

export const SPEED_CURVE_PRESETS: Record<SpeedCurve['presetId'], SpeedCurve> = {
  normal: {
    presetId: 'normal',
    points: [
      { t: 0, v: 1 },
      { t: 0.5, v: 1 },
      { t: 1, v: 1 },
    ],
  },
  'montage-burst': {
    presetId: 'montage-burst',
    points: [
      { t: 0, v: 2.0 },
      { t: 0.3, v: 0.72 },
      { t: 0.7, v: 0.72 },
      { t: 1, v: 2.1 },
    ],
  },
  'bullet-time': {
    presetId: 'bullet-time',
    points: [
      { t: 0, v: 1.4 },
      { t: 0.25, v: 0.45 },
      { t: 0.75, v: 0.45 },
      { t: 1, v: 1.4 },
    ],
  },
  'jump-in': {
    presetId: 'jump-in',
    points: [
      { t: 0, v: 2.4 },
      { t: 0.25, v: 1.0 },
      { t: 1, v: 1.0 },
    ],
  },
  'flash-out': {
    presetId: 'flash-out',
    points: [
      { t: 0, v: 1.0 },
      { t: 0.72, v: 1.0 },
      { t: 1, v: 2.6 },
    ],
  },
  custom: {
    presetId: 'custom',
    points: [
      { t: 0, v: 1.0 },
      { t: 0.5, v: 1.25 },
      { t: 1, v: 1.0 },
    ],
  },
};

export const TRANSITION_OPTIONS: Array<{
  id: TransitionType;
  label: string;
  description: string;
  defaultDuration: number;
}> = [
  { id: 'none', label: 'Hard Cut', description: 'Zero-frame editorial cut', defaultDuration: 0 },
  { id: 'cross-dissolve', label: 'Optical Dissolve', description: 'Smooth exposure crossfade', defaultDuration: 0.45 },
  { id: 'whip-pan', label: 'Whip Pan', description: 'Directional camera sweep', defaultDuration: 0.32 },
  { id: 'flash', label: 'Exposure Flash', description: 'Subtle film flash bloom', defaultDuration: 0.28 },
  { id: 'zoom-through', label: 'Lens Push', description: 'Eased focal push', defaultDuration: 0.38 },
  { id: 'glitch', label: 'Shutter Shift', description: 'Chromatic gate weave', defaultDuration: 0.26 },
];

export const FX_OPTIONS: Array<{
  id: FxType;
  label: string;
  description: string;
  badge: string;
}> = [
  { id: 'halation-glow', label: 'Cinema Halation', description: 'Warm highlight roll-off bloom', badge: 'Optics' },
  { id: 'camera-shake', label: 'Handheld Drift', description: 'Subtle 24fps shoulder motion', badge: 'Motion' },
  { id: 'anamorphic-flare', label: 'Anamorphic Streak', description: 'Horizontal glass lens flare', badge: 'Lens' },
  { id: 'chromatic-aberration', label: 'Edge Dispersion', description: 'Subtle optical refraction', badge: 'Glass' },
  { id: 'film-grain', label: '35mm Silver Grain', description: 'Organic Kodak emulsion texture', badge: 'Texture' },
  { id: 'crt-scanlines', label: 'Monitor Raster', description: 'Subtle broadcast scanlines', badge: 'Broadcast' },
];

export const ASPECT_RATIO_DIMENSIONS: Record<AspectRatio, { width: number; height: number; label: string }> = {
  '9:16': { width: 1080, height: 1920, label: 'Vertical 9:16' },
  '16:9': { width: 1920, height: 1080, label: 'Widescreen 16:9' },
  '1:1': { width: 1080, height: 1080, label: 'Square 1:1' },
  '4:5': { width: 1080, height: 1350, label: 'Portrait 4:5' },
};

export const CURATED_STYLE_VAULT: StyleDNABlueprint[] = [
  {
    id: 'vault-tiktok-storyteller',
    name: 'TikTok Storyteller (EntenKönig)',
    sourceVideoName: 'Storyteller Commentary Edit.mp4',
    createdAt: '2026-12-01T10:00:00Z',
    summary:
      'Aggressive pause removal (0.08s breath padding), snappy 1.35s cuts, 112% alternating punch-in zooms, pop word-by-word captions, and crisp pop/whoosh SFX cues.',
    pacing: {
      enabled: true,
      avgClipDurationSec: 1.35,
      silenceThresholdDb: -34,
      minSilenceGapSec: 0.18,
      jumpCutCadence: 'snappy',
      beatSyncStrength: 0.92,
    },
    motion: {
      enabled: true,
      punchInScale: 1.12,
      alternatingZoom: true,
      cameraShakeIntensity: 0.04,
      dominantTransition: 'none',
      transitionDurationSec: 0,
    },
    color: {
      enabled: true,
      lutId: 'creator-crisp',
      grade: {
        ...DEFAULT_COLOR_GRADE,
        ...(LUT_PRESETS.find((l) => l.id === 'creator-crisp')?.grade || {}),
      },
      paletteHex: ['#F5F5F7', '#D6D3CD', '#161618'],
    },
    captions: {
      enabled: true,
      style: CAPTION_STYLE_PRESETS['tiktok-storyteller'],
    },
    audio: {
      enabled: true,
      musicDuckDb: -16,
      sfxDensity: 'high',
      preferredSfx: 'pop',
    },
  },
  {
    id: 'vault-gaming-leaker',
    name: 'Gaming & Fortnite Leaker News',
    sourceVideoName: 'Season Leak Breakdown.mp4',
    createdAt: '2026-12-03T14:20:00Z',
    summary:
      'Rapid-fire 1.4s news cuts, 114% punch micro-zooms, impact shake transitions, heavy uppercase outlined captions, and razor-sharp Gaming Clarity Boost.',
    pacing: {
      enabled: true,
      avgClipDurationSec: 1.4,
      silenceThresholdDb: -33,
      minSilenceGapSec: 0.16,
      jumpCutCadence: 'snappy',
      beatSyncStrength: 0.94,
    },
    motion: {
      enabled: true,
      punchInScale: 1.14,
      alternatingZoom: true,
      cameraShakeIntensity: 0.14,
      dominantTransition: 'zoom-through',
      transitionDurationSec: 0.22,
    },
    color: {
      enabled: true,
      lutId: 'gaming-clarity',
      grade: {
        ...DEFAULT_COLOR_GRADE,
        ...(LUT_PRESETS.find((l) => l.id === 'gaming-clarity')?.grade || {}),
      },
      paletteHex: ['#F5F5F7', '#A8A5A0', '#09090B'],
    },
    captions: {
      enabled: true,
      style: CAPTION_STYLE_PRESETS['gaming-news'],
    },
    audio: {
      enabled: true,
      musicDuckDb: -15,
      sfxDensity: 'high',
      preferredSfx: 'whoosh',
    },
  },
  {
    id: 'vault-viral-shorts',
    name: 'Fast-Cut Viral Reel / Shorts',
    sourceVideoName: 'Vertical Hook Reference.mp4',
    createdAt: '2026-12-04T11:30:00Z',
    summary:
      'Hook-heavy pacing at 1.55s avg cuts, dynamic speed-ramp bursts, subtle exposure flash transitions, and modern slide-up captions.',
    pacing: {
      enabled: true,
      avgClipDurationSec: 1.55,
      silenceThresholdDb: -35,
      minSilenceGapSec: 0.22,
      jumpCutCadence: 'snappy',
      beatSyncStrength: 0.86,
    },
    motion: {
      enabled: true,
      punchInScale: 1.10,
      alternatingZoom: true,
      cameraShakeIntensity: 0.05,
      dominantTransition: 'whip-pan',
      transitionDurationSec: 0.24,
    },
    color: {
      enabled: true,
      lutId: 'creator-crisp',
      grade: {
        ...DEFAULT_COLOR_GRADE,
        ...(LUT_PRESETS.find((l) => l.id === 'creator-crisp')?.grade || {}),
      },
      paletteHex: ['#D6D3CD', '#71717A', '#161618'],
    },
    captions: {
      enabled: true,
      style: CAPTION_STYLE_PRESETS['viral-shorts'],
    },
    audio: {
      enabled: true,
      musicDuckDb: -15,
      sfxDensity: 'subtle',
      preferredSfx: 'whoosh',
    },
  },
  {
    id: 'vault-clean-vlog',
    name: 'Clean Creator Vlog / Editorial',
    sourceVideoName: 'Daily Vlog Assembly.mov',
    createdAt: '2026-12-05T09:15:00Z',
    summary:
      'Natural 2.4s conversational rhythm, subtle 106% ease-in-out framing, Warm Stone film grade, minimal lowercase subtitles, and optical dissolves.',
    pacing: {
      enabled: true,
      avgClipDurationSec: 2.4,
      silenceThresholdDb: -38,
      minSilenceGapSec: 0.34,
      jumpCutCadence: 'balanced',
      beatSyncStrength: 0.52,
    },
    motion: {
      enabled: true,
      punchInScale: 1.06,
      alternatingZoom: false,
      cameraShakeIntensity: 0.0,
      dominantTransition: 'cross-dissolve',
      transitionDurationSec: 0.36,
    },
    color: {
      enabled: true,
      lutId: 'warm-stone',
      grade: {
        ...DEFAULT_COLOR_GRADE,
        ...(LUT_PRESETS.find((l) => l.id === 'warm-stone')?.grade || {}),
      },
      paletteHex: ['#D6D3CD', '#A8A5A0', '#1C1A17'],
    },
    captions: {
      enabled: true,
      style: CAPTION_STYLE_PRESETS['clean-vlog'],
    },
    audio: {
      enabled: true,
      musicDuckDb: -16,
      sfxDensity: 'subtle',
      preferredSfx: 'riser',
    },
  },
];
