import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';

export const LegalModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isLegalModalOpen);
  const setOpen = useEditorStore((s) => s.setLegalModalOpen);
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'imprint' | 'privacy' | 'terms'>('imprint');

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="liquid-glass-elevated rounded-[14px] w-full max-w-xl max-h-[84dvh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(['imprint', 'privacy', 'terms'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-3 h-8 rounded-[7px] text-[12px] font-medium transition ${
                  tab === k
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#888888] hover:text-white'
                }`}
              >
                {t(k)}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label={t('close')}
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 text-[13px] text-[#A1A1A1] leading-relaxed space-y-3">
          {tab === 'imprint' && (
            <>
              <h3 className="text-[15px] font-semibold text-white">{t('imprint')}</h3>
              <p>
                {lang === 'de'
                  ? 'Vela Studio — Web- & Desktop-Plattform für automatisierte Videobearbeitung. Betreiberangaben gemäß § 5 DDG (für öffentliche Live-Schaltung mit deinen realen Kontaktdaten ausfüllen):'
                  : 'Vela Studio — Web & Desktop platform for automated video editing. Operator notice (replace placeholders with your legal business address before commercial launch):'}
              </p>
              <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 font-mono text-[11.5px] text-[#EDEDED] space-y-1">
                <div>Vela Studio</div>
                <div>kontakt@vela.studio</div>
                <div>Hosting: Vercel Inc. · Billing: Stripe Payments Europe</div>
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <h3 className="text-[15px] font-semibold text-white">{t('privacy')}</h3>
              <p>
                {lang === 'de'
                  ? '1. Lokale Medienverarbeitung: Hochgeladene Videos, Bilder, Audio-Dateien und Projekt-Timelines werden lokal in deinem Browser (IndexedDB) bzw. auf deinem Rechner verarbeitet und mit FFmpeg gerendert.'
                  : '1. Local Media Processing: Uploaded videos, images, audio tracks, and timelines are processed locally in your browser (IndexedDB) or desktop app and rendered via FFmpeg.'}
              </p>
              <p>
                {lang === 'de'
                  ? '2. Cloud-Modelle & API-Schlüssel: Wenn du einen Google AI Studio Schlüssel nutzt, werden Analyse-Anfragen direkt verschlüsselt an die Google Gemini API gesendet. Im kostenlosen Google Free Tier kann Google Eingaben gemäß eigenen Bedingungen verarbeiten.'
                  : '2. Cloud Models & API Keys: When connected with a Google AI Studio key, media payloads are sent directly over TLS to the Google Gemini API.'}
              </p>
              <p>
                {lang === 'de'
                  ? '3. Zahlungsabwicklung: Abonnements (Pro / Studio) werden ausschließlich über Stripe Checkout verarbeitet. Wir speichern keine vollständigen Kreditkartendaten.'
                  : '3. Billing: Paid subscriptions (Pro / Studio) are handled exclusively through Stripe Checkout; card details are never stored on our servers.'}
              </p>
            </>
          )}

          {tab === 'terms' && (
            <>
              <h3 className="text-[15px] font-semibold text-white">{t('terms')}</h3>
              <p>
                {lang === 'de'
                  ? 'Vela bietet einen kostenlosen Free-Tarif sowie monatlich/jährlich kündbare Pro- und Studio-Abonnements über Stripe. Alle Rechte an deinen exportierten Videos, Bildern und Audiospuren bleiben zu 100 % bei dir.'
                  : 'Vela provides a generous Free tier as well as monthly/annual Pro and Studio subscriptions via Stripe. You retain 100% ownership of all exported videos, images, and audio.'}
              </p>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
