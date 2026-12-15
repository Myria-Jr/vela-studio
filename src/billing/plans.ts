export type PlanTier = 'free' | 'pro_waitlist';
export type StudioEngineModelId = 'vela-v5-onnx' | 'groq-cloud' | 'gemini-byok' | 'local-dsp';
export type StudioModelId = StudioEngineModelId;

export interface PlanDefinition {
  id: PlanTier;
  name: { de: string; en: string };
  status: 'active' | 'planned';
  priceLabel: { de: string; en: string };
  monthlyEur: number | null;
  maxRecommendedMinutes: number;
  maxExportResolution: '1080p' | '4k';
  maxExportFps: 30 | 60;
  allowColdOpenHook: boolean;
  features: {
    de: string[];
    en: string[];
  };
  realisticNote: {
    de: string;
    en: string;
  };
}

export interface StudioModelSpec {
  id: StudioEngineModelId;
  label: string;
  tier: PlanTier;
  provider: 'vela-v5-onnx' | 'groq' | 'gemini' | 'local-dsp';
  speedRating: 1 | 2 | 3 | 4 | 5;
  qualityRating: 1 | 2 | 3 | 4 | 5;
  speedClass: {
    de: string;
    en: string;
  };
  badge: {
    de: string;
    en: string;
  };
  description: {
    de: string;
    en: string;
  };
}

export const PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    id: 'free',
    name: { de: 'Free / Open Beta', en: 'Free / Open Beta' },
    status: 'active',
    priceLabel: { de: '0 € · Komplett kostenlos', en: '€0 · Completely free' },
    monthlyEur: 0,
    maxRecommendedMinutes: 5,
    maxExportResolution: '1080p',
    maxExportFps: 30,
    allowColdOpenHook: true,
    features: {
      de: [
        'Lokaler Browser-Videoschnitt via FFmpeg.wasm (Single-Threaded Core)',
        'MP4-Export bis 1080p ohne Wasserzeichen direkt auf deinem Gerät',
        'Echte KI-Schnittanalyse über /api/ai-edit (Groq Whisper + Llama) oder lokalen Audio-DSP',
        'Multi-Track-Timeline mit Schnitt, Tempo-Anpassung, Bild-Overlays & Untertiteln',
        'Modulare KI-Schnittstelle (lib/ai-engine.ts) für eigene Modelle',
      ],
      en: [
        'Local browser video editing via FFmpeg.wasm (single-threaded core)',
        'Watermark-free MP4 export up to 1080p directly on your device',
        'Real AI cut & transcript analysis via /api/ai-edit (Groq Whisper + Llama) or local DSP',
        'Multi-track timeline with trims, speed changes, image overlays & captions',
        'Modular AI provider interface (lib/ai-engine.ts) for custom models',
      ],
    },
    realisticNote: {
      de: 'Da FFmpeg.wasm im Browser-Arbeitsspeicher läuft, eignet sich die Open Beta am besten für Clips bis ca. 5 Min. (~150 MB) bei 720p/1080p.',
      en: 'Because FFmpeg.wasm runs inside browser tab memory, Open Beta works best for clips up to ~5 min (~150 MB) at 720p/1080p.',
    },
  },
  pro_waitlist: {
    id: 'pro_waitlist',
    name: { de: 'Pro (Geplant)', en: 'Pro (Planned)' },
    status: 'planned',
    priceLabel: {
      de: 'In Entwicklung – noch nicht buchbar',
      en: 'In development – not bookable yet',
    },
    monthlyEur: null,
    maxRecommendedMinutes: 60,
    maxExportResolution: '4k',
    maxExportFps: 60,
    allowColdOpenHook: true,
    features: {
      de: [
        'Geplant: Server-/Cloud-Rendering für lange Videos & 4K ohne Browser-RAM-Limit',
        'Geplant: Eigene gespeicherte Schnitt-Presets geräteübergreifend synchronisieren',
        'Geplant: Höhere API-Kontingente für lange Whisper-Transkriptionen (> 15 Min.)',
        'Geplant: Anbindung für eigene selbst trainierte Schnitt-Modelle',
      ],
      en: [
        'Planned: Server/cloud rendering for long videos & 4K without browser RAM limits',
        'Planned: Sync custom reusable editing presets across devices',
        'Planned: Higher API quotas for long-form Whisper transcriptions (> 15 min)',
        'Planned: Dedicated hosting hook for your own trained cut models',
      ],
    },
    realisticNote: {
      de: 'Aktuell finden keine Zahlungen oder Abos statt. Du kannst dich unverbindlich für den Start von Pro vormerken.',
      en: 'No billing or paid checkout is active during Open Beta. Join the waitlist to be notified when cloud rendering launches.',
    },
  },
};

export const STUDIO_MODELS: StudioModelSpec[] = [
  {
    id: 'vela-v5-onnx',
    label: 'Vela AI v5 (myriaaa/vela-ai-v5 · ONNX)',
    tier: 'free',
    provider: 'vela-v5-onnx',
    speedRating: 5,
    qualityRating: 5,
    speedClass: { de: 'ONNX Browser + Whisper', en: 'ONNX Browser + Whisper' },
    badge: { de: 'Eigene KI · q8 ONNX', en: 'Custom AI · q8 ONNX' },
    description: {
      de: 'Extrahiert Mono-MP3 per FFmpeg.wasm, holt echte Wort-Timestamps via Groq Whisper und klassifiziert CUT/KEEP/ZOOM/OVERLAY/SPEED_2X/BROLL dynamisch mit myriaaa/vela-ai-v5 im Browser.',
      en: 'Extracts mono MP3 via FFmpeg.wasm, fetches real word timestamps via Groq Whisper, and classifies CUT/KEEP/ZOOM/OVERLAY/SPEED_2X/BROLL dynamically via myriaaa/vela-ai-v5.',
    },
  },
  {
    id: 'groq-cloud',
    label: 'Groq Whisper + Llama 3.3',
    tier: 'free',
    provider: 'groq',
    speedRating: 5,
    qualityRating: 4,
    speedClass: { de: 'Schnell · API', en: 'Fast · API' },
    badge: { de: '/api/ai-edit', en: '/api/ai-edit' },
    description: {
      de: 'Extrahiert echte Sprache via Groq Whisper Large v3 Turbo und plant Schnitte sowie Untertitel mit Llama 3.3 70B.',
      en: 'Transcribes real speech via Groq Whisper Large v3 Turbo and plans cuts & captions with Llama 3.3 70B.',
    },
  },
  {
    id: 'gemini-byok',
    label: 'Google Gemini API (Eigener Key)',
    tier: 'free',
    provider: 'gemini',
    speedRating: 4,
    qualityRating: 4,
    speedClass: { de: 'BYOK · API', en: 'BYOK · API' },
    badge: { de: 'Google AI Studio', en: 'Google AI Studio' },
    description: {
      de: 'Verwendet deinen eigenen Google AI Studio API-Schlüssel direkt im Browser für Transkript- & Schnittplanung.',
      en: 'Uses your own Google AI Studio API key directly in the browser for transcript and cut planning.',
    },
  },
  {
    id: 'local-dsp',
    label: 'Lokale Audio-DSP Analyse',
    tier: 'free',
    provider: 'local-dsp',
    speedRating: 5,
    qualityRating: 3,
    speedClass: { de: '100 % Lokal · Offline', en: '100% Local · Offline' },
    badge: { de: 'Kein API-Key nötig', en: 'No API key required' },
    description: {
      de: 'Analysiert Audio-Pegel (RMS) lokal im Browser, entfernt Sprechpausen und wendet Zeit-/Overlay-Befehle ohne Server an.',
      en: 'Analyzes audio RMS energy locally in-browser, removes silent pauses, and applies explicit directives offline.',
    },
  },
];

export function normalizePlanTier(raw: unknown): PlanTier {
  return raw === 'pro_waitlist' ? 'pro_waitlist' : 'free';
}

export function normalizeEngineModel(raw: unknown): StudioEngineModelId {
  if (
    raw === 'vela-v5-onnx' ||
    raw === 'groq-cloud' ||
    raw === 'gemini-byok' ||
    raw === 'local-dsp'
  ) {
    return raw;
  }
  if (typeof raw === 'string' && raw.startsWith('gemini-')) {
    return 'gemini-byok';
  }
  return 'vela-v5-onnx';
}

export function canUseModel(_userTier: PlanTier, _modelId: StudioEngineModelId): boolean {
  // All active Open Beta providers are unlocked for 0 €
  return true;
}

export function canExportSpec(
  _userTier: PlanTier,
  resolution: '720p' | '1080p' | '4k',
  _fps: 24 | 30 | 60
): { allowed: boolean; requiredTier: PlanTier; reason?: string } {
  if (resolution === '4k') {
    return {
      allowed: false,
      requiredTier: 'pro_waitlist',
      reason: 'planned-pro-cloud',
    };
  }
  return { allowed: true, requiredTier: 'free' };
}
