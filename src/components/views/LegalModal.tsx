import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { LEGAL_OPERATOR } from '../../config/legalConfig';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';

export const LegalModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isLegalModalOpen);
  const setOpen = useEditorStore((s) => s.setLegalModalOpen);
  const { lang, t } = useI18n();
  const [tab, setTab] = useState<'imprint' | 'privacy' | 'terms' | 'withdrawal'>('imprint');

  if (!isOpen) return null;

  const isDe = lang === 'de';

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="liquid-glass-elevated rounded-[14px] w-full max-w-2xl max-h-[86dvh] flex flex-col overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(['imprint', 'privacy', 'terms', 'withdrawal'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`px-2.5 sm:px-3 h-8 rounded-[7px] text-[11.5px] sm:text-[12px] font-medium transition whitespace-nowrap ${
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

        <div className="flex-1 overflow-y-auto p-5 text-[13px] text-[#A1A1A1] leading-relaxed space-y-3.5">
          {tab === 'imprint' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Impressum (§ 5 DDG)' : 'Legal Notice / Imprint'}
              </h3>
              <p>
                {isDe
                  ? 'Dieses Projekt befindet sich in der kostenlosen Open Beta. Vor einem öffentlichen, kommerziellen Start werden vollständige Anbieterangaben über die Vercel-Umgebungsvariablen VITE_LEGAL_NAME, VITE_LEGAL_ADDRESS und VITE_LEGAL_EMAIL gepflegt:'
                  : 'This application is currently running in free Open Beta. Complete legal operator info is configured via VITE_LEGAL_NAME / VITE_LEGAL_ADDRESS before commercial launch:'}
              </p>
              <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3.5 font-mono text-[11.5px] text-[#EDEDED] space-y-1.5">
                <div>{LEGAL_OPERATOR.brandName} · {LEGAL_OPERATOR.legalName}</div>
                <div>{LEGAL_OPERATOR.address}</div>
                <div>E-Mail: {LEGAL_OPERATOR.email}</div>
                <div>Status: {LEGAL_OPERATOR.vatId}</div>
              </div>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Datenschutzerklärung' : 'Privacy Policy'}
              </h3>
              <p>
                <strong className="text-white">
                  {isDe ? '1. Lokale Videobearbeitung via FFmpeg.wasm:' : '1. Local Video Processing via FFmpeg.wasm:'}
                </strong>{' '}
                {isDe
                  ? 'Deine Videodateien, Bilder, Timeline-Schnitte und fertigen MP4-Exporte verbleiben lokal in deinem Browser (IndexedDB / Arbeitsspeicher). Es werden keine Videodateien zum Rendern auf unseren Server hochgeladen.'
                  : 'Your video files, images, timeline cuts, and final MP4 exports stay local inside your browser (IndexedDB and WebAssembly memory). No video files are uploaded for server rendering.'}
              </p>
              <p>
                <strong className="text-white">
                  {isDe ? '2. Optionale KI-Audio- & Transkript-Analyse:' : '2. Optional AI Audio & Transcript Analysis:'}
                </strong>{' '}
                {isDe
                  ? 'Nur wenn du aktiv die Cloud-Schnittanalyse (Groq Whisper + Llama über /api/ai-edit oder deinen eigenen Gemini API-Key) startest, werden die extrahierte Audio-Spur und dein Text-Prompt an den jeweiligen API-Anbieter übertragen. Im Modus „Lokale Audio-DSP“ findet keinerlei Server-Übertragung statt.'
                  : 'Only when you explicitly run cloud analysis (Groq Whisper + Llama via /api/ai-edit or your personal Gemini key) are extracted audio and prompts transmitted to the chosen API provider. Local Audio-DSP runs 100% offline.'}
              </p>
              <p>
                <strong className="text-white">
                  {isDe ? '3. Hosting & lokaler Speicher:' : '3. Hosting & Storage:'}
                </strong>{' '}
                {isDe
                  ? `Auslieferung über ${LEGAL_OPERATOR.hosting}. Wir setzen keine Werbe- oder Tracking-Cookies ein.`
                  : `Served via ${LEGAL_OPERATOR.hosting}. Zero advertising or tracking cookies are used.`}
              </p>
            </>
          )}

          {tab === 'terms' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Nutzungsbedingungen (Open Beta)' : 'Terms of Service (Open Beta)'}
              </h3>
              <p>
                <strong className="text-white">{isDe ? '1. Kostenlose Beta:' : '1. Free Beta:'}</strong>{' '}
                {isDe
                  ? 'Vela Studio steht in der Open Beta kostenlos (0 €) für lokalen Browser-Schnitt und KI-gestützte Schnittplanung zur Verfügung. Es bestehen derzeit keine kostenpflichtigen Abonnements.'
                  : 'Vela Studio is currently free (0 EUR) during Open Beta. No paid subscriptions or automated charges are active.'}
              </p>
              <p>
                <strong className="text-white">{isDe ? '2. Technische Grenzen:' : '2. Technical Limits:'}</strong>{' '}
                {isDe
                  ? 'Da der Videoschnitt über FFmpeg.wasm lokal im Browser-Tab ausgeführt wird, können sehr lange oder hochauflösende Dateien durch den verfügbaren Arbeitsspeicher deines Geräts begrenzt sein.'
                  : 'Because video rendering runs in-browser via FFmpeg.wasm, very long or high-resolution clips may be constrained by local device RAM.'}
              </p>
              <p>
                <strong className="text-white">{isDe ? '3. Rechte am Material:' : '3. Ownership:'}</strong>{' '}
                {isDe
                  ? 'Alle Rechte an hochgeladenen und exportierten Videos bleiben vollständig bei dir.'
                  : 'You retain 100% ownership of all uploaded and exported media.'}
              </p>
            </>
          )}

          {tab === 'withdrawal' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Hinweis zu Kosten & Abos' : 'Billing & Withdrawal Info'}
              </h3>
              <p>
                {isDe
                  ? 'Aktuell sind in Vela Studio Open Beta alle nutzbaren Funktionen kostenlos (0 €). Die Pro-Stufe befindet sich in Entwicklung und ist noch nicht buchbar — daher entstehen aktuell keine Zahlungen und keine kostenpflichtigen Verträge.'
                  : 'All available features in Vela Studio Open Beta are currently free (€0). The Pro tier is still in development and not bookable yet, so no charges take place.'}
              </p>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
