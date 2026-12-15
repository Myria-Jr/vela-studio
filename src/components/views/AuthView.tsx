import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { VelaBrandLogo } from '../ui/BrandMark';
import { LanguageToggle } from '../ui/LanguageToggle';
import { GoogleMarkIcon } from '../ui/StudioIcons';

export const AuthView: React.FC = () => {
  const { lang } = useI18n();
  const isDe = lang === 'de';

  const authMode = useEditorStore((s) => s.authMode);
  const setAuthMode = useEditorStore((s) => s.setAuthMode);
  const setRoute = useEditorStore((s) => s.setRoute);
  const pendingVerification = useEditorStore((s) => s.pendingVerification);
  const signUpWithEmail = useEditorStore((s) => s.signUpWithEmail);
  const verifyEmailWithCode = useEditorStore((s) => s.verifyEmailWithCode);
  const resendVerificationEmail = useEditorStore((s) => s.resendVerificationEmail);
  const signInWithEmail = useEditorStore((s) => s.signInWithEmail);
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      if (authMode === 'signup') {
        await signUpWithEmail(name, email, password);
        setOtpDigits(['', '', '', '', '', '']);
      } else {
        await signInWithEmail(email, password);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isDe
          ? 'Anmeldung fehlgeschlagen.'
          : 'Authentication failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const submitOtpCode = async (code: string) => {
    if (code.length < 6) {
      setError(
        isDe
          ? 'Bitte alle 6 Ziffern des Bestätigungscodes eingeben.'
          : 'Please enter all 6 verification digits.'
      );
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await verifyEmailWithCode(code);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isDe
          ? 'Ungültiger Code.'
          : 'Invalid verification code.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await submitOtpCode(otpDigits.join(''));
  };

  const handleOtpChange = (idx: number, val: string) => {
    const clean = val.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[idx] = clean;
    setOtpDigits(next);
    if (clean && idx < 5) {
      otpRefs.current[idx + 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted.length === 6) {
      e.preventDefault();
      setOtpDigits(pasted.split(''));
      otpRefs.current[5]?.focus();
    }
  };

  const handleResend = async () => {
    setError(null);
    setLoading(true);
    try {
      await resendVerificationEmail();
      setInfoMsg(
        isDe
          ? 'Ein neuer 6-stelliger Bestätigungscode wurde erzeugt.'
          : 'Generated a fresh 6-digit verification code.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-black w-full h-full min-h-0 overflow-y-auto flex flex-col justify-between p-4 sm:p-8 vercel-grid-bg">
      <div className="max-w-md w-full mx-auto flex items-center justify-between gap-2">
        <button
          onClick={() => setRoute('landing')}
          className="vercel-btn-secondary rounded-full px-3.5 min-h-[40px] text-[12.5px] text-[#EDEDED] hover:text-white flex items-center gap-1.5 whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
          <span>{isDe ? 'Zurück' : 'Back'}</span>
        </button>

        <div className="flex items-center gap-2">
          <LanguageToggle />
          <button
            onClick={tryDemoInstantly}
            className="text-[12.5px] font-medium text-[#A1A1A1] hover:text-white min-h-[40px] px-2.5 whitespace-nowrap"
          >
            {isDe ? 'Direkt in den Editor →' : 'Open Editor →'}
          </button>
        </div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="max-w-md w-full mx-auto my-8 bg-[#0A0A0A] border border-white/[0.12] rounded-[14px] p-6 sm:p-8 space-y-5 shadow-[0_24px_80px_-20px_rgba(0,0,0,0.9)]"
      >
        {pendingVerification ? (
          <form onSubmit={handleVerifySubmit} className="space-y-5">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-[10px] bg-white/[0.06] border border-white/[0.14] text-white flex items-center justify-center mx-auto">
                <Mail className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-semibold text-white tracking-[-0.02em]">
                {isDe ? 'E-Mail bestätigen' : 'Verify email'}
              </h1>
              <p className="text-[13px] text-[#888888] leading-relaxed">
                {pendingVerification.delivered
                  ? isDe
                    ? `6-stelliger Code über ${pendingVerification.provider?.toUpperCase()} gesendet an:`
                    : `6-digit code sent via ${pendingVerification.provider?.toUpperCase()} to:`
                  : isDe
                  ? 'Gib den 6-stelligen Bestätigungscode ein für:'
                  : 'Enter the 6-digit confirmation code for:'}{' '}
                <span className="text-white font-medium">{pendingVerification.email}</span>
              </p>
            </div>

            {pendingVerification.delivered ? (
              <div className="rounded-[10px] bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isDe
                    ? 'E-Mail zugestellt. Prüfe deinen Posteingang oder Spam-Ordner.'
                    : 'Verification email delivered. Check inbox or spam folder.'}
                </span>
              </div>
            ) : (
              <div className="rounded-[10px] bg-white/[0.04] border border-white/[0.14] p-3 space-y-2 text-[12px]">
                <div className="flex items-center gap-2 text-[#A1A1A1]">
                  <ShieldCheck className="w-4 h-4 shrink-0 text-white" />
                  <span>
                    {isDe
                      ? 'Lokaler Beta-Bestätigungscode (kein Mail-Server konfiguriert):'
                      : 'Local Beta confirmation code (no SMTP provider configured):'}
                  </span>
                </div>
                {pendingVerification.code && (
                  <button
                    type="button"
                    onClick={() => {
                      setOtpDigits(pendingVerification.code.split(''));
                      void submitOtpCode(pendingVerification.code);
                    }}
                    className="w-full h-9 rounded-[8px] bg-white/[0.10] hover:bg-white/[0.18] font-mono font-semibold text-[12.5px] text-white transition"
                  >
                    {isDe
                      ? `Code [${pendingVerification.code}] übernehmen & bestätigen`
                      : `Use code [${pendingVerification.code}] & confirm`}
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((d, idx) => (
                <input
                  key={idx}
                  ref={(el) => (otpRefs.current[idx] = el)}
                  type="text"
                  inputMode="numeric"
                  autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                  maxLength={1}
                  value={d}
                  onPaste={idx === 0 ? handleOtpPaste : undefined}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !d && idx > 0) {
                      otpRefs.current[idx - 1]?.focus();
                    }
                  }}
                  aria-label={`OTP digit ${idx + 1}`}
                  className="h-12 rounded-[10px] bg-black border border-white/[0.14] focus:border-white text-center text-lg font-mono font-semibold text-white outline-none transition"
                />
              ))}
            </div>

            {error && (
              <div className="rounded-[9px] bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[12px] text-rose-200">
                {error}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-[9px] bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-[12px] text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[44px] rounded-full studio-btn-primary font-semibold text-[13.5px] flex items-center justify-center gap-2 disabled:opacity-50 transition"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{isDe ? 'Bestätigen & Projekte öffnen' : 'Verify & Open Projects'}</span>
            </button>

            <div className="flex items-center justify-between text-[12px] text-[#888888]">
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="inline-flex items-center gap-1.5 text-[#EDEDED] hover:text-white min-h-[38px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isDe ? 'Code neu generieren' : 'Regenerate Code'}</span>
              </button>
              <button
                type="button"
                onClick={() => useEditorStore.setState({ pendingVerification: null })}
                className="hover:text-white min-h-[38px]"
              >
                {isDe ? 'E-Mail ändern' : 'Change email'}
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-[10px] bg-black border border-white/[0.16] text-white flex items-center justify-center mx-auto overflow-hidden">
                <VelaBrandLogo className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-semibold text-white tracking-[-0.02em]">
                {authMode === 'signup'
                  ? isDe
                    ? 'Vela-Konto erstellen'
                    : 'Create your Vela account'
                  : isDe
                  ? 'Bei Vela Studio anmelden'
                  : 'Sign in to Vela Studio'}
              </h1>
              <p className="text-[12.5px] text-[#888888]">
                {isDe
                  ? 'Speichert Projekte & Einstellungen lokal und optional als Backup.'
                  : 'Saves your projects & preferences locally with optional cloud backup.'}
              </p>
            </div>

            {/* Honest disabled Google Login placeholder — never a fake manual Google prompt */}
            <button
              type="button"
              disabled
              aria-disabled="true"
              title={
                isDe
                  ? 'Google OAuth befindet sich in Vorbereitung und ist in der Open Beta noch nicht aktiv.'
                  : 'Google OAuth is not yet enabled in Open Beta.'
              }
              className="w-full min-h-[44px] rounded-full bg-[#060607] border border-white/[0.10] text-[#666666] text-[13px] font-medium flex items-center justify-between px-4 cursor-not-allowed opacity-75"
            >
              <span className="inline-flex items-center gap-2.5">
                <GoogleMarkIcon className="w-4 h-4 shrink-0 opacity-60" />
                <span>{isDe ? 'Mit Google fortfahren' : 'Continue with Google'}</span>
              </span>
              <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border border-white/[0.12] text-[#888888]">
                {isDe ? 'Bald verfügbar' : 'Coming soon'}
              </span>
            </button>

            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-widest text-[#666666]">
              <div className="flex-1 h-px bg-white/[0.08]" />
              <span>{isDe ? 'E-Mail Konto' : 'Email Account'}</span>
              <div className="flex-1 h-px bg-white/[0.08]" />
            </div>

            <div className="grid grid-cols-2 rounded-[10px] p-1 bg-black border border-white/[0.10]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setError(null);
                }}
                className={`min-h-[36px] rounded-[7px] text-[12.5px] font-medium transition ${
                  authMode === 'signup' ? 'studio-btn-primary font-semibold' : 'text-[#888888] hover:text-white'
                }`}
              >
                {isDe ? 'Registrieren' : 'Create Account'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setError(null);
                }}
                className={`min-h-[36px] rounded-[7px] text-[12.5px] font-medium transition ${
                  authMode === 'signin' ? 'studio-btn-primary font-semibold' : 'text-[#888888] hover:text-white'
                }`}
              >
                {isDe ? 'Anmelden' : 'Sign In'}
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'signup' && (
                <div className="space-y-1">
                  <label className="text-[12px] text-[#A1A1A1]">{isDe ? 'Dein Name' : 'Your Name'}</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex"
                    className="w-full min-h-[44px] rounded-[10px] bg-black border border-white/[0.14] focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[12px] text-[#A1A1A1]">{isDe ? 'E-Mail-Adresse' : 'Email Address'}</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@studio.de"
                  className="w-full min-h-[44px] rounded-[10px] bg-black border border-white/[0.14] focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] text-[#A1A1A1]">{isDe ? 'Passwort' : 'Password'}</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={isDe ? 'Mind. 6 Zeichen' : 'Min. 6 characters'}
                  className="w-full min-h-[44px] rounded-[10px] bg-black border border-white/[0.14] focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                />
              </div>

              {error && (
                <div className="rounded-[9px] bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[12px] text-rose-200 space-y-1.5">
                  <div>{error}</div>
                  {authMode === 'signin' && /kein konto|no account|registrieren|create an account/i.test(error) && (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setError(null);
                      }}
                      className="text-[11.5px] font-semibold text-white underline underline-offset-4"
                    >
                      {isDe ? 'Jetzt direkt mit dieser E-Mail registrieren →' : 'Create account with this email →'}
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-full studio-btn-primary font-semibold text-[13.5px] flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {authMode === 'signup'
                    ? isDe
                      ? 'Konto erstellen & Code anfordern'
                      : 'Create Account & Request Code'
                    : isDe
                    ? 'Anmelden'
                    : 'Sign In'}
                </span>
              </button>
            </form>

            <button
              type="button"
              onClick={tryDemoInstantly}
              className="w-full min-h-[40px] rounded-full vercel-btn-secondary text-[12.5px] font-medium text-[#A1A1A1] hover:text-white transition"
            >
              {isDe ? 'Ohne Konto im Editor testen' : 'Continue without account'}
            </button>
          </div>
        )}
      </motion.div>

      <div className="text-center font-mono text-[10.5px] text-[#666666]">
        Vela Studio · {isDe ? 'Lokale IndexedDB-Bibliothek · Open Beta' : 'Local IndexedDB library · Open Beta'}
      </div>
    </div>
  );
};
