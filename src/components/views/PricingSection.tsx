import React, { useState } from 'react';
import { Check, ExternalLink, Loader2, ShieldCheck } from 'lucide-react';
import {
  BillingInterval,
  PLANS,
  PlanTier,
  STUDIO_MODELS,
  startStripeSubscriptionCheckout,
} from '../../billing/plans';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';

interface PricingSectionProps {
  onSelectFree?: () => void;
}

export const PricingSection: React.FC<PricingSectionProps> = ({ onSelectFree }) => {
  const { lang, t } = useI18n();
  const currentPlan = useEditorStore((s) => s.currentPlan);
  const billingInterval = useEditorStore((s) => s.billingInterval);
  const setBillingInterval = useEditorStore((s) => s.setBillingInterval);
  const setPlanTier = useEditorStore((s) => s.setPlanTier);
  const currentUser = useEditorStore((s) => s.currentUser);
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);

  const [loadingTier, setLoadingTier] = useState<PlanTier | null>(null);
  const [stripeNotice, setStripeNotice] = useState<string | null>(null);

  const handleChooseTier = async (tier: PlanTier) => {
    setStripeNotice(null);
    if (tier === 'free') {
      setPlanTier('free');
      if (onSelectFree) onSelectFree();
      else tryDemoInstantly();
      return;
    }

    setLoadingTier(tier);
    try {
      const checkout = await startStripeSubscriptionCheckout(
        tier,
        billingInterval,
        currentUser?.email
      );
      if (checkout.url) {
        window.location.href = checkout.url;
        return;
      }
      setStripeNotice(
        checkout.message ||
          (lang === 'de'
            ? 'Stripe Checkout ist vorbereitet. Verbinde deinen Stripe-Account in Vercel (STRIPE_SECRET_KEY), um Live-Zahlungen anzunehmen.'
            : 'Stripe Checkout endpoint is ready. Connect STRIPE_SECRET_KEY in Vercel to accept live payments.')
      );
    } finally {
      setLoadingTier(null);
    }
  };

  const tiers: PlanTier[] = ['free', 'pro', 'studio'];

  return (
    <section id="pricing" className="border-t border-white/[0.08] bg-black">
      {/* Header Row */}
      <div className="px-6 sm:px-10 pt-14 pb-10 flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/[0.08]">
        <div className="space-y-2.5 max-w-2xl">
          <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#888888]">
            {t('pricingTag')}
          </div>
          <h2 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] text-white">
            {t('pricingTitle')}
          </h2>
          <p className="text-[14px] sm:text-[15px] text-[#888888] leading-relaxed">
            {t('pricingSubtitle')}
          </p>
        </div>

        {/* Monthly / Yearly Segmented Control */}
        <div className="inline-flex items-center rounded-[10px] bg-[#0A0A0A] border border-white/[0.12] p-1 self-start md:self-auto shrink-0">
          {(['monthly', 'yearly'] as BillingInterval[]).map((interval) => {
            const active = billingInterval === interval;
            return (
              <button
                key={interval}
                type="button"
                onClick={() => setBillingInterval(interval)}
                className={`px-3.5 h-8 rounded-[7px] text-[12px] font-medium transition whitespace-nowrap ${
                  active ? 'bg-white text-black font-semibold' : 'text-[#888888] hover:text-white'
                }`}
              >
                {interval === 'monthly' ? t('billingMonthly') : t('billingYearly')}
              </button>
            );
          })}
        </div>
      </div>

      {/* 3-Column Architectural Pricing Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
        {tiers.map((tierId) => {
          const plan = PLANS[tierId];
          const isCurrent = currentPlan === tierId;
          const isRecommended = tierId === 'pro';
          const priceEur =
            billingInterval === 'yearly' ? plan.yearlyPerMonthEur : plan.monthlyEur;
          const unlockedModels = STUDIO_MODELS.filter((m) => m.tier === tierId);

          return (
            <div
              key={tierId}
              className={`p-6 sm:p-8 flex flex-col justify-between gap-6 relative ${
                isRecommended ? 'bg-[#050505]' : 'bg-black'
              }`}
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[18px] font-semibold tracking-[-0.02em] text-white">
                    Vela {plan.name}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {isRecommended && (
                      <span
                        className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border"
                        style={{
                          color: '#0070F3',
                          borderColor: 'rgba(0, 112, 243, 0.45)',
                          background: 'rgba(0, 112, 243, 0.10)',
                        }}
                      >
                        {t('popularBadge')}
                      </span>
                    )}
                    {isCurrent && (
                      <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-white text-black font-semibold">
                        {t('currentPlanBadge')}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-baseline gap-1.5">
                  <span className="text-4xl font-semibold tracking-[-0.04em] text-white tabular-timecode">
                    {priceEur} €
                  </span>
                  <span className="text-[13px] text-[#888888]">{t('perMonth')}</span>
                </div>
                {billingInterval === 'yearly' && priceEur > 0 && (
                  <div className="font-mono text-[11px] text-[#888888] -mt-3">
                    {priceEur * 12} € {t('billedYearly')}
                  </div>
                )}

                {/* Unlocked Models Strip */}
                <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 space-y-1.5">
                  <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
                    {lang === 'de' ? 'Enthaltene Modelle' : 'Included Models'}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {unlockedModels.map((m) => (
                      <span
                        key={m.id}
                        className="px-2 py-0.5 rounded-[6px] bg-white/[0.06] border border-white/[0.12] font-mono text-[10.5px] text-white"
                      >
                        {m.label}
                      </span>
                    ))}
                    {tierId !== 'free' && (
                      <span className="px-2 py-0.5 rounded-[6px] bg-black border border-white/[0.08] font-mono text-[10.5px] text-[#888888]">
                        {lang === 'de' ? '+ alle vorherigen' : '+ all lower tiers'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Feature List */}
                <ul className="space-y-2.5 text-[13px] text-[#A1A1A1]">
                  {plan.features[lang].map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5 leading-snug">
                      <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                disabled={loadingTier !== null}
                onClick={() => handleChooseTier(tierId)}
                className={`w-full min-h-[44px] rounded-[9px] text-[13px] font-semibold flex items-center justify-center gap-2 transition disabled:opacity-50 ${
                  tierId === 'pro' || tierId === 'studio'
                    ? 'studio-btn-primary'
                    : 'vercel-btn-secondary'
                }`}
              >
                {loadingTier === tierId ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <span>
                      {tierId === 'free'
                        ? t('chooseFree')
                        : tierId === 'pro'
                        ? t('choosePro')
                        : t('chooseStudio')}
                    </span>
                    {tierId !== 'free' && <ExternalLink className="w-3.5 h-3.5 shrink-0" />}
                  </>
                )}
              </button>
            </div>
          );
        })}
      </div>

      {/* Stripe Security & Readiness Notice */}
      <div className="px-6 sm:px-10 py-4 border-t border-white/[0.08] bg-[#040404] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[12px] text-[#888888]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#A1A1A1] shrink-0" />
          <span>
            {stripeNotice ||
              (lang === 'de'
                ? 'Sichere Abo-Abrechnung über Stripe Checkout · Jederzeit monatlich kündbar.'
                : 'Secure recurring billing powered by Stripe Checkout · Cancel anytime.')}
          </span>
        </div>
        <span className="font-mono text-[10.5px] text-[#666666]">STRIPE CHECKOUT · EUR</span>
      </div>
    </section>
  );
};
