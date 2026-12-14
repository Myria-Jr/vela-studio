import React, { useState } from 'react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';

const CONSENT_KEY = 'vela_privacy_notice_ack_v1';

export const PrivacyNoticeBanner: React.FC = () => {
  const { lang, t } = useI18n();
  const setLegalModalOpen = useEditorStore((s) => s.setLegalModalOpen);
  const [dismissed, setDismissed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(CONSENT_KEY) === '1';
    } catch {
      return true;
    }
  });

  if (dismissed) return null;

  const accept = () => {
    try {
      localStorage.setItem(CONSENT_KEY, '1');
    } catch {
      // Ignore storage error
    }
    setDismissed(true);
  };

  return (
    <aside
      aria-label="Privacy Notice"
      className="fixed bottom-4 left-4 z-40 max-w-[336px] rounded-[12px] bg-[#0A0A0A]/95 backdrop-blur-md border border-white/[0.14] px-3.5 py-2.5 shadow-[0_18px_50px_-12px_rgba(0,0,0,0.9)] flex flex-col gap-2"
    >
      <p className="text-[11px] text-[#A1A1A1] leading-relaxed">
        {lang === 'de'
          ? 'Kein Tracking, keine Werbe-Cookies — Vela speichert Projekte & Sprache ausschließlich lokal im Browser.'
          : 'Zero ad or tracking cookies — Vela stores your projects and language strictly in local browser storage.'}
      </p>
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setLegalModalOpen(true)}
          className="text-[11px] font-mono text-[#888888] hover:text-white underline underline-offset-4 transition"
        >
          {t('imprint')} &amp; {t('privacy')}
        </button>
        <button
          type="button"
          onClick={accept}
          className="studio-btn-primary rounded-full px-3 h-7 text-[11px] font-semibold shrink-0"
        >
          OK
        </button>
      </div>
    </aside>
  );
};
