import type { GeminiModelId } from '../types/edl.ts';

export type PlanTier = 'free' | 'pro' | 'studio';
export type BillingInterval = 'monthly' | 'yearly';
export type StudioEngineModelId = 'vela-core' | GeminiModelId;

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  monthlyEur: number;
  yearlyPerMonthEur: number;
  dailyCutLimit: number;
  maxVideoMinutes: number;
  maxExportResolution: '720p' | '1080p' | '4k';
  maxExportFps: 30 | 60;
  allowColdOpenHook: boolean;
  allowBatchMultiClip: boolean;
  highlightColor: string;
  features: {
    de: string[];
    en: string[];
  };
}

export interface StudioModelSpec {
  id: StudioModelId;
  label: string;
  tier: PlanTier;
  provider: 'local-dsp' | 'gemini';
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

export type StudioModelId = StudioEngineModelId;

export const PLANS: Record<PlanTier, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    monthlyEur: 0,
    yearlyPerMonthEur: 0,
    dailyCutLimit: 60,
    maxVideoMinutes: 12,
    maxExportResolution: '1080p',
    maxExportFps: 30,
    allowColdOpenHook: true,
    allowBatchMultiClip: false,
    highlightColor: '#EDEDED',
    features: {
      de: [
        'Großzügiger Start: 60 komplette Schnitte pro Tag',
        '3 Modelle inklusive: Vela Drift 1.0, Pulse 1.1 & Sol 1.2',
        'Videos, mehrere Bilder (PNG/JPG/WebP) & Musik hochladen',
        'Cloud-Synchronisation deiner Projekte über alle Geräte',
        '1080p 30fps MP4-Export ohne Wasserzeichen',
      ],
      en: [
        'Generous start: 60 complete edits per day',
        '3 models included: Vela Drift 1.0, Pulse 1.1 & Sol 1.2',
        'Upload videos, multiple images & music directly in Studio',
        'Cross-device Cloud Sync for your project library',
        '1080p 30fps MP4 export with zero watermarks',
      ],
    },
  },
  pro: {
    id: 'pro',
    name: 'Pro',
    monthlyEur: 9,
    yearlyPerMonthEur: 7,
    dailyCutLimit: 300,
    maxVideoMinutes: 45,
    maxExportResolution: '4k',
    maxExportFps: 60,
    allowColdOpenHook: true,
    allowBatchMultiClip: false,
    highlightColor: '#0070F3',
    features: {
      de: [
        'Alles aus Free + Hoch-Klasse: Vela Astra 2.0 & Lyra 2.1',
        '5× höheres Limit (300 Schnitte / Tag) & Clips bis 45 Min.',
        'Präzisester Satz-Bild-Abgleich & erweiterte Bildgenerierung',
        'Vollständige Referenz-Cuts & eigene Stil-Profile speichern',
        '1080p 60fps & 4K 30fps Master-Export via FFmpeg',
      ],
      en: [
        'Everything in Free + High tier: Vela Astra 2.0 & Lyra 2.1',
        '5× higher daily allowance (300 edits/day) & videos up to 45 min',
        'Tighter sentence-to-image placement & image generation',
        'Save unlimited complete Reference Cuts & style presets',
        '1080p 60fps & 4K 30fps Master export via FFmpeg',
      ],
    },
  },
  studio: {
    id: 'studio',
    name: 'Studio',
    monthlyEur: 24,
    yearlyPerMonthEur: 19,
    dailyCutLimit: 10000,
    maxVideoMinutes: 120,
    maxExportResolution: '4k',
    maxExportFps: 60,
    allowColdOpenHook: true,
    allowBatchMultiClip: true,
    highlightColor: '#7928CA',
    features: {
      de: [
        'Schaltet das Flaggschiff frei: Vela Nova 2.5 (Sehr Hoch)',
        'Maximale Gründlichkeit & 1M-Kontext für lange Produktionen (bis 2 Std.)',
        'Cloud-Workspace ohne Limit + natives Windows-Programm (.exe)',
        '4K 60fps Studio-Master mit Sidechain-Audio & libass-Untertiteln',
        'Volle kommerzielle Produktionslizenz',
      ],
      en: [
        'Unlocks the flagship tier: Vela Nova 2.5 (Maximum)',
        'Maximum accuracy & 1M context depth for long-form edits (up to 2 hrs)',
        'Priority Cloud Sync + native Windows desktop app (.exe)',
        '4K 60fps Studio Master with sidechain audio & libass captions',
        'Full commercial production license',
      ],
    },
  },
};

export const STUDIO_MODELS: StudioModelSpec[] = [
  {
    id: 'vela-core',
    label: 'Vela Drift 1.0',
    tier: 'free',
    provider: 'local-dsp',
    speedRating: 5,
    qualityRating: 3,
    speedClass: { de: 'Sofort · Lokal', en: 'Instant · Local' },
    badge: { de: 'Free · Lokal', en: 'Free · On-Device' },
    description: {
      de: 'Rechnet direkt auf deinem Gerät: extrem schnell, ohne Wartezeit und ohne Limit.',
      en: 'Runs directly on your device: zero wait time and unlimited daily cuts.',
    },
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Vela Pulse 1.1',
    tier: 'free',
    provider: 'gemini',
    speedRating: 5,
    qualityRating: 2,
    speedClass: { de: 'Schnell', en: 'Fast' },
    badge: { de: 'Free · Schnell', en: 'Free · Fast' },
    description: {
      de: 'Höchste Geschwindigkeit für schnelle Rohschnitte, weniger Tiefenprüfung.',
      en: 'Top speed for instant rough cuts with lighter scene reasoning.',
    },
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Vela Sol 1.2',
    tier: 'free',
    provider: 'gemini',
    speedRating: 4,
    qualityRating: 3,
    speedClass: { de: 'Mittel · Standard', en: 'Balanced' },
    badge: { de: 'Free · Standard', en: 'Free · Standard' },
    description: {
      de: 'Ausgewogene Mitte aus Tempo, sicherem Sprach-Timing und soliden Bildeinblendungen.',
      en: 'Balanced mix of speed, speech timing, and reliable image overlays.',
    },
  },
  {
    id: 'gemini-4-neon',
    label: 'Vela Astra 2.0',
    tier: 'pro',
    provider: 'gemini',
    speedRating: 3,
    qualityRating: 4,
    speedClass: { de: 'Hoch', en: 'High' },
    badge: { de: 'Pro · Hoch', en: 'Pro · High' },
    description: {
      de: 'Deutlich präzisere Pausen-, Geschwindigkeits- & Satz-zu-Bild-Ausrichtung.',
      en: 'Significantly tighter pause removal, speed curves, and sentence-level overlays.',
    },
  },
  {
    id: 'gemini-4-argon',
    label: 'Vela Lyra 2.1',
    tier: 'pro',
    provider: 'gemini',
    speedRating: 2,
    qualityRating: 4,
    speedClass: { de: 'Hoch · Gründlich', en: 'High · Deep' },
    badge: { de: 'Pro · Gründlich', en: 'Pro · Deep' },
    description: {
      de: 'Nimmt sich mehr Prüfzeit für komplexe Regie-Anweisungen und mehrere Bilder.',
      en: 'Dedicated analytical pass for complex multi-directive prompts and storytelling.',
    },
  },
  {
    id: 'gemini-4-carbon',
    label: 'Vela Nova 2.5',
    tier: 'studio',
    provider: 'gemini',
    speedRating: 2,
    qualityRating: 5,
    speedClass: { de: 'Sehr Hoch · Maximum', en: 'Maximum' },
    badge: { de: 'Studio · Maximum', en: 'Studio · Max' },
    description: {
      de: 'Langsamer, aber kompromisslos exakt: tiefste Analyse von jedem Wort, Schnitt & Bild.',
      en: 'Slower but uncompromisingly accurate: deepest frame, speech & multi-image precision.',
    },
  },
];

const TIER_RANK: Record<PlanTier, number> = {
  free: 0,
  pro: 1,
  studio: 2,
};

export function tierSatisfies(userTier: PlanTier, requiredTier: PlanTier): boolean {
  return TIER_RANK[userTier] >= TIER_RANK[requiredTier];
}

export function canUseModel(userTier: PlanTier, modelId: StudioModelId): boolean {
  const spec = STUDIO_MODELS.find((m) => m.id === modelId);
  if (!spec) return true;
  return tierSatisfies(userTier, spec.tier);
}

export function canExportSpec(
  userTier: PlanTier,
  resolution: '720p' | '1080p' | '4k',
  fps: 24 | 30 | 60
): { allowed: boolean; requiredTier: PlanTier } {
  if (resolution === '4k' && fps === 60) {
    return { allowed: tierSatisfies(userTier, 'studio'), requiredTier: 'studio' };
  }
  if (resolution === '4k' || fps === 60) {
    return { allowed: tierSatisfies(userTier, 'pro'), requiredTier: 'pro' };
  }
  return { allowed: true, requiredTier: 'free' };
}

export function getStripePaymentLink(tier: PlanTier, interval: BillingInterval): string | null {
  const env = (typeof import.meta !== 'undefined' && (import.meta as unknown as { env?: Record<string, string> }).env) || {};
  if (tier === 'pro') {
    return (
      (interval === 'yearly' ? env.VITE_STRIPE_LINK_PRO_YEARLY : env.VITE_STRIPE_LINK_PRO_MONTHLY) ||
      null
    );
  }
  if (tier === 'studio') {
    return (
      (interval === 'yearly' ? env.VITE_STRIPE_LINK_STUDIO_YEARLY : env.VITE_STRIPE_LINK_STUDIO_MONTHLY) ||
      null
    );
  }
  return null;
}

export interface StripeCheckoutResponse {
  url?: string;
  mode?: 'live-checkout' | 'payment-link' | 'unconfigured';
  message?: string;
}

export async function startStripeSubscriptionCheckout(
  tier: Exclude<PlanTier, 'free'>,
  interval: BillingInterval,
  customerEmail?: string
): Promise<StripeCheckoutResponse> {
  const directLink = getStripePaymentLink(tier, interval);
  if (directLink) {
    return { url: directLink, mode: 'payment-link' };
  }

  const base =
    typeof window !== 'undefined' && (window.location.protocol === 'http:' || window.location.protocol === 'https:')
      ? ''
      : 'https://vela-studio-ten.vercel.app';

  try {
    const res = await fetch(`${base}/api/stripe-checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan: tier,
        interval,
        email: customerEmail,
        origin: typeof window !== 'undefined' ? window.location.origin : 'https://vela-studio-ten.vercel.app',
      }),
    });
    const data = (await res.json()) as StripeCheckoutResponse;
    if (res.ok && data.url) {
      return { url: data.url, mode: 'live-checkout' };
    }
    return {
      mode: 'unconfigured',
      message: data.message || 'Stripe Checkout ist noch nicht verbunden.',
    };
  } catch {
    return {
      mode: 'unconfigured',
      message: 'Checkout-Endpunkt auf Vercel konfigurieren (STRIPE_SECRET_KEY), um Live-Abos zu starten.',
    };
  }
}
