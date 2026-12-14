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
                {isDe ? 'Impressum (§ 5 DDG / § 18 Abs. 2 MStV)' : 'Legal Notice / Imprint'}
              </h3>
              <p>
                {isDe
                  ? 'Verantwortlich für den Betrieb und die Inhalte dieser Web-Anwendung (Hinweis: Für die geschäftliche Live-Schaltung eigene Adresse & USt-ID in Vercel über VITE_LEGAL_NAME / VITE_LEGAL_ADDRESS hinterlegen):'
                  : 'Operator details for this web application (override via VITE_LEGAL_NAME / VITE_LEGAL_ADDRESS in Vercel):'}
              </p>
              <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3.5 font-mono text-[11.5px] text-[#EDEDED] space-y-1.5">
                <div>{LEGAL_OPERATOR.brandName} · {LEGAL_OPERATOR.legalName}</div>
                <div>{LEGAL_OPERATOR.address}</div>
                <div>E-Mail: {LEGAL_OPERATOR.email}</div>
                <div>Telefon: {LEGAL_OPERATOR.phone}</div>
                <div>Steuer/USt: {LEGAL_OPERATOR.vatId}</div>
              </div>
              <p className="text-[12px] text-[#888888]">
                {isDe
                  ? 'Plattform zur Online-Streitbeilegung (OS): Wir sind weder verpflichtet noch bereit, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.'
                  : 'Alternative dispute resolution: We do not participate in formal consumer arbitration boards unless required by applicable law.'}
              </p>
            </>
          )}

          {tab === 'privacy' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Datenschutzerklärung (DSGVO Art. 13)' : 'Privacy Policy (GDPR)'}
              </h3>
              <p>
                <strong className="text-white">
                  {isDe ? '1. Hosting & Zugriffsdaten:' : '1. Hosting & Infrastructure:'}
                </strong>{' '}
                {isDe
                  ? `Diese Website wird über ${LEGAL_OPERATOR.hosting} bereitgestellt. Beim Aufruf werden technisch notwendige Server-Logs (IP-Adresse, Zeitstempel, User-Agent) zur Auslieferung und Sicherheit gemäß Art. 6 Abs. 1 lit. f DSGVO verarbeitet.`
                  : `Hosted on ${LEGAL_OPERATOR.hosting}. Standard HTTP request metadata is processed for reliable delivery and security (Art. 6(1)(f) GDPR).`}
              </p>
              <p>
                <strong className="text-white">
                  {isDe ? '2. Lokale Medien & FFmpeg:' : '2. Local Media & FFmpeg:'}
                </strong>{' '}
                {isDe
                  ? 'Videos, Bilder, Audios und Schnitt-Projekte werden standardmäßig lokal in deinem Browser (IndexedDB) gespeichert und per WebAssembly-FFmpeg gerendert.'
                  : 'Uploaded videos, images, audio files, and timeline state remain in browser IndexedDB and render locally via WebAssembly FFmpeg.'}
              </p>
              <p>
                <strong className="text-white">
                  {isDe ? '3. Konto-Bestätigung & Google Gemini API:' : '3. Account Verification & Gemini API:'}
                </strong>{' '}
                {isDe
                  ? 'Zur E-Mail-Verifizierung versenden wir einen 6-stelligen Einmalcode (über Brevo bzw. Resend). Verbindest du freiwillig deinen Google AI Studio Schlüssel, werden Medien zur Analyse und Bildgenerierung verschlüsselt an Google übertragen.'
                  : 'Signup verification sends a one-time 6-digit code via Brevo or Resend. Connecting an optional Google AI Studio key sends prompts/media directly to Google Gemini.'}
              </p>
              <p>
                <strong className="text-white">
                  {isDe ? '4. Stripe Zahlungen & Cookies:' : '4. Stripe Payments & Storage:'}
                </strong>{' '}
                {isDe
                  ? `Kostenpflichtige Abos werden über ${LEGAL_OPERATOR.payments} abgewickelt. Wir verwenden keine Werbe- oder Tracking-Cookies, sondern ausschließlich technisch notwendigen lokalen Speicher (Sprache, Projekt-Status). Auskunft & Löschung jederzeit über ${LEGAL_OPERATOR.email}.`
                  : `Paid tiers are processed by ${LEGAL_OPERATOR.payments}. Zero advertising or tracking cookies are set; only essential local storage (language, session, projects) is used.`}
              </p>
            </>
          )}

          {tab === 'terms' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Nutzungsbedingungen (AGB)' : 'Terms of Service'}
              </h3>
              <p>
                <strong className="text-white">{isDe ? '1. Leistungsumfang:' : '1. Scope:'}</strong>{' '}
                {isDe
                  ? 'Vela Studio bietet Werkzeuge zum Schneiden, Transkribieren, Generieren von Bildeinblendungen und Exportieren von Videos im Free-Tarif sowie den Tarifen Pro und Studio.'
                  : 'Vela Studio provides browser-based video cutting, transcription, image overlay generation, and FFmpeg MP4 export across Free, Pro, and Studio tiers.'}
              </p>
              <p>
                <strong className="text-white">{isDe ? '2. Eigentumsrechte:' : '2. Ownership:'}</strong>{' '}
                {isDe
                  ? 'Alle Rechte an hochgeladenem Ausgangsmaterial sowie fertig gerenderten Videos, Audiospuren und generierten Einblendungen verbleiben zu 100 % bei dir. Du bist verantwortlich dafür, dass hochgeladene Medien keine Urheber- oder Persönlichkeitsrechte Dritter verletzen.'
                  : 'You retain 100% ownership of all uploaded source footage and exported renders. You warrant you have rights to all media processed in Vela Studio.'}
              </p>
              <p>
                <strong className="text-white">{isDe ? '3. Laufzeit & Kündigung:' : '3. Billing & Cancellation:'}</strong>{' '}
                {isDe
                  ? 'Kostenpflichtige Tarife (Pro / Studio) verlängern sich monatlich bzw. jährlich und sind jederzeit mit Wirkung zum Periodenende direkt über das Stripe Kundenportal kündbar.'
                  : 'Paid subscriptions renew monthly or annually and can be cancelled anytime via the Stripe Customer Portal with effect at the end of the billing period.'}
              </p>
            </>
          )}

          {tab === 'withdrawal' && (
            <>
              <h3 className="text-[15.5px] font-semibold text-white">
                {isDe ? 'Widerrufsbelehrung (Digitale Inhalte & Abos)' : 'Right of Withdrawal (EU Consumers)'}
              </h3>
              <p>
                {isDe
                  ? 'Verbraucher in der EU haben grundsätzlich ein gesetzliches 14-tägiges Widerrufsrecht bei Abschluss eines kostenpflichtigen Abonnements (Pro / Studio). Die Frist beträgt 14 Tage ab Vertragsschluss.'
                  : 'EU consumers have a statutory 14-day right to withdraw from a paid subscription contract starting on the day the contract is concluded.'}
              </p>
              <p>
                {isDe
                  ? `Zur Ausübung genügt eine formlose Mitteilung per E-Mail an ${LEGAL_OPERATOR.email} (mit Name und Konto-E-Mail). Im Fall eines wirksamen Widerrufs erstatten wir bereits geleistete Zahlungen über Stripe innerhalb von 14 Tagen zurück.`
                  : `To exercise this right, email ${LEGAL_OPERATOR.email} before the 14-day period expires. Refunds are issued via Stripe within 14 days.`}
              </p>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
