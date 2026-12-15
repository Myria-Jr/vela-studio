import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Clock, Loader2, X } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { resolveApiBase } from '../../services/cloudSyncService';
import { useEditorStore } from '../../store/useEditorStore';

interface WaitlistModalProps {
  open: boolean;
  onClose: () => void;
}

export const WaitlistModal: React.FC<WaitlistModalProps> = ({ open, onClose }) => {
  const { lang } = useI18n();
  const isDe = lang === 'de';
  const currentUser = useEditorStore((s) => s.currentUser);

  const [email, setEmail] = useState(
    currentUser && !currentUser.isGuest ? currentUser.email : ''
  );
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${resolveApiBase()}/api/waitlist`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, note, lang }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string };
      if (!res.ok) {
        throw new Error(data.message || (isDe ? 'Eintragung fehlgeschlagen.' : 'Request failed.'));
      }
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unbekannter Fehler.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="liquid-glass-elevated rounded-[14px] w-full max-w-md p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-white/[0.06] border border-white/[0.14] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-white truncate">
                {isDe ? 'Vela Pro · In Entwicklung' : 'Vela Pro · In Development'}
              </h2>
              <p className="font-mono text-[10.5px] text-[#888888] truncate">
                {isDe ? 'Noch nicht buchbar · Unverbindliche Warteliste' : 'Not bookable yet · Optional waitlist'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isDe ? 'Schließen' : 'Close'}
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3.5 text-[12px] text-[#A1A1A1] leading-relaxed space-y-1.5">
          <p className="text-white font-medium">
            {isDe
              ? 'Alle aktuellen Funktionen von Vela Studio sind in der Open Beta kostenlos.'
              : 'Every current Vela Studio feature is 100% free during Open Beta.'}
          </p>
          <p>
            {isDe
              ? 'Pro befindet sich noch in Entwicklung und soll später Server-Rendering für lange 4K-Videos (ohne Browser-RAM-Grenzen), größere Whisper-Kontingente und Cloud-Speicher bereitstellen.'
              : 'Pro is currently under development to add server-side 4K rendering beyond browser memory limits, higher Whisper API quotas, and persistent cloud storage.'}
          </p>
        </div>

        {done ? (
          <div className="rounded-[10px] bg-white/[0.05] border border-white/20 p-4 space-y-2 text-[12.5px] text-[#EDEDED]">
            <div className="flex items-center gap-2 font-semibold text-white">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>{isDe ? 'Auf der Warteliste vorgemerkt' : 'Added to waitlist'}</span>
            </div>
            <p className="text-[12px] text-[#888888]">
              {isDe
                ? `Wir benachrichtigen ${email}, sobald Cloud-Rendering & Pro starten. Bis dahin kannst du alle lokalen Werkzeuge kostenlos nutzen.`
                : `We will notify ${email} once Pro cloud rendering launches.`}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="w-full h-9 rounded-[8px] studio-btn-primary text-[12px] font-semibold mt-1"
            >
              {isDe ? 'Zurück zu Vela Studio' : 'Back to Vela Studio'}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1">
              <label className="text-[12px] text-[#A1A1A1]">
                {isDe ? 'E-Mail-Adresse (nur Info bei Pro-Start)' : 'Email address (launch update only)'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@studio.de"
                className="w-full h-10 rounded-[8px] bg-black border border-white/[0.14] focus:border-white/50 px-3 text-[13px] text-white outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[12px] text-[#A1A1A1]">
                {isDe ? 'Welche Funktion brauchst du am meisten? (Optional)' : 'Most wanted feature? (Optional)'}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={isDe ? 'z.B. 30-Minuten-Videos in 4K exportieren' : 'e.g. Exporting 30-min videos in 4K'}
                className="w-full h-10 rounded-[8px] bg-black border border-white/[0.14] focus:border-white/50 px-3 text-[12.5px] text-white outline-none"
              />
            </div>

            {error && (
              <div className="rounded-[8px] bg-white/[0.06] border border-white/25 px-3 py-2 text-[12px] text-white">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full min-h-[42px] rounded-[9px] studio-btn-primary text-[12.5px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isDe ? 'Unverbindlich auf Warteliste setzen' : 'Join Waitlist (Free)'}</span>
            </button>
          </form>
        )}
      </motion.div>
    </div>
  );
};
