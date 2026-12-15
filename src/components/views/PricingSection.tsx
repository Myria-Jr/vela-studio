import React, { useState } from 'react';
import { Check, Clock, ShieldCheck } from 'lucide-react';
import { PLANS } from '../../billing/plans';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { WaitlistModal } from './WaitlistModal';

interface PricingSectionProps {
  onSelectFree?: () => void;
}

export const PricingSection: React.FC<PricingSectionProps> = ({ onSelectFree }) => {
  const { lang, t } = useI18n();
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);
  const [waitlistOpen, setWaitlistOpen] = useState(false);

  const freePlan = PLANS.free;
  const proPlan = PLANS.pro_waitlist;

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

        <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] px-3 py-1.5 rounded-full border border-white/[0.14] bg-[#0A0A0A] text-[#EDEDED] self-start md:self-auto shrink-0">
          {lang === 'de' ? 'OPEN BETA · KEIN ABO NÖTIG' : 'OPEN BETA · NO CARD NEEDED'}
        </span>
      </div>

      {/* Honest 2-Column Comparison: Free / Open Beta vs Pro (In Development / Waitlist) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.08]">
        {/* Plan 1: Free / Open Beta (0 €) */}
        <div className="p-6 sm:p-9 flex flex-col justify-between gap-6 bg-black">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[19px] font-semibold tracking-[-0.02em] text-white">
                {freePlan.name[lang]}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded bg-white text-black font-semibold">
                {lang === 'de' ? 'JETZT VERFÜGBAR' : 'AVAILABLE NOW'}
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-4xl font-semibold tracking-[-0.04em] text-white tabular-timecode">
                0 €
              </span>
              <span className="text-[13px] text-[#888888]">
                {lang === 'de' ? '· kostenlos & lokal im Browser' : '· free & runs in browser'}
              </span>
            </div>

            <ul className="space-y-2.5 text-[13px] text-[#D4D4D8]">
              {freePlan.features[lang].map((feat) => (
                <li key={feat} className="flex items-start gap-2.5 leading-snug">
                  <Check className="w-4 h-4 text-white shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-[10px] bg-[#09090B] border border-white/[0.10] px-3.5 py-2.5 text-[11.5px] text-[#888888] leading-relaxed">
              {freePlan.realisticNote[lang]}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              if (onSelectFree) onSelectFree();
              else tryDemoInstantly();
            }}
            className="w-full min-h-[44px] rounded-[9px] studio-btn-primary text-[13px] font-semibold flex items-center justify-center gap-2 transition"
          >
            <span>{t('chooseFree')}</span>
          </button>
        </div>

        {/* Plan 2: Pro (Planned / Not Bookable) */}
        <div className="p-6 sm:p-9 flex flex-col justify-between gap-6 bg-[#050506]">
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[19px] font-semibold tracking-[-0.02em] text-white">
                {proPlan.name[lang]}
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2.5 py-0.5 rounded border border-white/20 bg-white/[0.06] text-[#A1A1A1] inline-flex items-center gap-1.5">
                <Clock className="w-3 h-3" />
                <span>{lang === 'de' ? 'IN ENTWICKLUNG' : 'IN DEVELOPMENT'}</span>
              </span>
            </div>

            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-semibold tracking-[-0.03em] text-[#A1A1A1]">
                {lang === 'de' ? 'Noch nicht buchbar' : 'Not bookable yet'}
              </span>
            </div>

            <ul className="space-y-2.5 text-[13px] text-[#A1A1A1]">
              {proPlan.features[lang].map((feat) => (
                <li key={feat} className="flex items-start gap-2.5 leading-snug">
                  <Clock className="w-4 h-4 text-[#71717A] shrink-0 mt-0.5" />
                  <span>{feat}</span>
                </li>
              ))}
            </ul>

            <div className="rounded-[10px] bg-[#0A0A0C] border border-white/[0.08] px-3.5 py-2.5 text-[11.5px] text-[#888888] leading-relaxed">
              {proPlan.realisticNote[lang]}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setWaitlistOpen(true)}
            className="w-full min-h-[44px] rounded-[9px] vercel-btn-secondary text-[13px] font-medium flex items-center justify-center gap-2 transition"
          >
            <Clock className="w-4 h-4 text-[#A1A1A1]" />
            <span>
              {lang === 'de'
                ? 'Bald verfügbar · Infos & Warteliste'
                : 'Coming soon · Join waitlist'}
            </span>
          </button>
        </div>
      </div>

      {/* Honest Transparency Footer */}
      <div className="px-6 sm:px-10 py-4 border-t border-white/[0.08] bg-[#040404] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[12px] text-[#888888]">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#A1A1A1] shrink-0" />
          <span>
            {lang === 'de'
              ? 'Keine Bezahlschranke in der Open Beta · Videos werden lokal per FFmpeg.wasm auf deinem Gerät geschnitten.'
              : 'Zero paywalls in Open Beta · Videos render locally on your machine via FFmpeg.wasm.'}
          </span>
        </div>
        <span className="font-mono text-[10.5px] text-[#666666]">OPEN BETA · 0 €</span>
      </div>

      <WaitlistModal open={waitlistOpen} onClose={() => setWaitlistOpen(false)} />
    </section>
  );
};
