import type { GeminiModelId } from '../types/edl.ts';

export type PlanTier = 'free' | 'pro' | 'studio';
export type BillingInterval = 'monthly' | 'yearly';
export type StudioEngineModelId = 'vela-core' | GeminiModelId;

export interface PlanDefinition {
  id: PlanTier;
  name: string;
  monthlyEur: number;
  yearlyPerMonthEur: number;
  dailyCutLimit: number; // Infinity for unlimited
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
        'Großzügiges Gratis-Kontingent (60 Schnitte / Tag)',
        'Vela Core v2 (Audio-DSP + Vision) & Vela Fast / Standard',
        'Upload von Videos, Bildern (PNG/JPG/WebP) & Musik',
        'Animierte Bildeinblendungen & wortgenaue Untertitel',
        'Sidechain Auto-Ducking (−14 LUFS) & FFmpeg 1080p 30fps ohne Wasserzeichen',
      ],
      en: [
        'Generous free allowance (60 cuts / day)',
        'Vela Core v2 (Audio DSP + Vision) & Vela Fast / Standard models',
        'Upload videos, images (PNG/JPG/WebP) & music in Studio Console',
        'Animated image overlays & word-synced subtitles',
        'Sidechain auto-ducking (−14 LUFS) & watermark-free FFmpeg 1080p 30fps',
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
        'Alles aus Free + +2 stärkere Modelle (Vela Pro & Vela Reasoning)',
        '5× höheres Tageslimit (300 Schnitte / Tag) & Videos bis 45 Min.',
        'Vollständige Match-My-Cut Stil-Klone unbegrenzt speichern',
        'Automatisches Cold-Open Hook-Scoring & Beat-Sync-Schnitt',
        '1080p 60fps & 4K 30fps FFmpeg-Master Export',
      ],
      en: [
        'Everything in Free + 2 stronger models (Vela Pro & Vela Reasoning)',
        '5× higher daily limits (300 cuts / day) & videos up to 45 min',
        'Unlimited saved Reference Style profiles (Match My Cut)',
        'Automated Cold-Open Hook extraction & musical beat-sync cuts',
        '1080p 60fps & 4K 30fps FFmpeg Master Export',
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
        'Schaltet das Flaggschiff-Modell frei: Vela Ultra (1M Kontexttiefe)',
        'High-Volume-Limits (unbegrenzter Alltagseinsatz, Clips bis 2 Std.)',
        'Multi-Clip-Assembly & Batch-Schnitt für lange Projekte',
        '4K 60fps Hardware-Master über FFmpeg & natives Windows-Desktop-Paket',
        'Kommerzielle Produktions-Lizenz & Prioritäts-Queue',
      ],
      en: [
        'Unlocks the flagship model: Vela Ultra (1M context depth)',
        'High-volume production limits (videos up to 2 hours)',
        'Multi-clip sequence assembly & batch cutting',
        '4K 60fps Master export via FFmpeg WebAssembly or native Windows app',
        'Full commercial production license & priority queue',
      ],
    },
  },
};

export const STUDIO_MODELS: StudioModelSpec[] = [
  {
    id: 'vela-core',
    label: 'Vela Core v2',
    tier: 'free',
    provider: 'local-dsp',
    badge: { de: 'Kostenlos · Lokal', en: 'Free · On-Device' },
    description: {
      de: 'Eigene Audio-DSP + Vision Engine ohne API-Limit',
      en: 'Built-in Audio DSP + Vision engine with zero rate limits',
    },
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Vela Fast',
    tier: 'free',
    provider: 'gemini',
    badge: { de: 'Free Tier · Ultra-Fast', en: 'Free Tier · Ultra-Fast' },
    description: {
      de: 'Blitzschneller Schnittplan auf Gemini-Basis',
      en: 'Sub-second cut planning for rapid short-form reels',
    },
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Vela Standard',
    tier: 'free',
    provider: 'gemini',
    badge: { de: 'Free Tier · Empfohlen', en: 'Free Tier · Recommended' },
    description: {
      de: 'Ausgewogene multimodale Video-, Bild- & Sprachanalyse',
      en: 'Balanced multimodal video, image & speech understanding',
    },
  },
  {
    id: 'gemini-4-neon',
    label: 'Vela Pro',
    tier: 'pro',
    provider: 'gemini',
    badge: { de: 'Pro · Schnelle Regie', en: 'Pro · High Speed' },
    description: {
      de: 'Präzisere Pausen-, Hook- und Overlay-Erkennung',
      en: 'Tighter pause trimming, hook pacing & overlay sync',
    },
  },
  {
    id: 'gemini-4-argon',
    label: 'Vela Reasoning',
    tier: 'pro',
    provider: 'gemini',
    badge: { de: 'Pro · Tiefe Struktur', en: 'Pro · Deep Structure' },
    description: {
      de: 'Komplexe Dramaturgie, B-Roll-Timing & Stil-Matching',
      en: 'Storyline structuring, B-roll timing & style matching',
    },
  },
  {
    id: 'gemini-4-carbon',
    label: 'Vela Ultra',
    tier: 'studio',
    provider: 'gemini',
    badge: { de: 'Studio · Flaggschiff', en: 'Studio · Flagship' },
    description: {
      de: 'Maximale Kontexttiefe (1M Tokens) für ganze Folgen & Master-Cuts',
      en: 'Maximum 1M-token reasoning for long-form episodes & multi-clip cuts',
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

/**
 * Initiates a real Stripe Checkout session via our Vercel serverless API
 * (`/api/stripe-checkout`), or falls back to configured Stripe Payment Links.
 */
export async function startStripeSubscriptionCheckout(
  tier: Exclude<PlanTier, 'free'>,
  interval: BillingInterval,
  customerEmail?: string
): Promise<StripeCheckoutResponse> {
  const directLink = getStripePaymentLink(tier, interval);
  if (directLink) {
    return { url: directLink, mode: 'payment-link' };
  }

  try {
    const res = await fetch('/api/stripe-checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        plan: tier,
        interval,
        email: customerEmail,
        origin: typeof window !== 'undefined' ? window.location.origin : '',
      }),
    });
    const data = (await res.json()) as StripeCheckoutResponse;
    if (res.ok && data.url) {
      return { url: data.url, mode: 'live-checkout' };
    }
    return {
      mode: 'unconfigured',
      message:
        data.message ||
        'Stripe-Checkout ist vorbereitet. Trage STRIPE_SECRET_KEY & Price-IDs in Vercel ein oder verbinde dein Stripe-Konto.',
    };
  } catch {
    return {
      mode: 'unconfigured',
      message:
        'Stripe-Checkout API wartet auf STRIPE_SECRET_KEY / Price-IDs in den Vercel-Umgebungsvariablen.',
    };
  }
}
