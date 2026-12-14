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
  const signInWithGoogle = useEditorStore((s) => s.signInWithGoogle);
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpDigits, setOtpDigits] = useState(['', '', '', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [googlePromptOpen, setGooglePromptOpen] = useState(false);
  const [googleName, setGoogleName] = useState('Creator Account');
  const [googleEmail, setGoogleEmail] = useState('creator@gmail.com');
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

  const handleGoogleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle({ name: googleName, email: googleEmail });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isDe
          ? 'Google-Anmeldung fehlgeschlagen.'
          : 'Google Sign-In failed.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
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
          ? 'Ein neuer 6-stelliger Bestätigungscode wurde gesendet.'
          : 'Sent a fresh 6-digit verification code.'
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
            {isDe ? 'Direkt ins Studio →' : 'Open Studio →'}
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
                {isDe ? 'E-Mail bestätigen' : 'Check your inbox'}
              </h1>
              <p className="text-[13px] text-[#888888] leading-relaxed">
                {pendingVerification.delivered
                  ? isDe
                    ? `Wir haben deinen 6-stelligen Code über ${pendingVerification.provider?.toUpperCase()} gesendet an:`
                    : `We sent your 6-digit code via ${pendingVerification.provider?.toUpperCase()} to:`
                  : isDe
                  ? 'Gib den 6-stelligen Bestätigungscode ein für:'
                  : 'Enter the 6-digit verification code for:'}{' '}
                <span className="text-white font-medium">{pendingVerification.email}</span>
              </p>
            </div>

            {pendingVerification.delivered ? (
              <div className="rounded-[10px] bg-emerald-500/10 border border-emerald-400/30 px-3.5 py-2.5 flex items-center gap-2 text-[12px] text-emerald-200">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {isDe
                    ? 'E-Mail zugestellt. Prüfe Posteingang oder Spam-Ordner.'
                    : 'Verification email delivered. Check inbox or spam folder.'}
                </span>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="rounded-[10px] bg-white/[0.04] border border-white/[0.14] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
                  <div className="flex items-center gap-2 text-[#A1A1A1] min-w-0">
                    <ShieldCheck className="w-4 h-4 shrink-0 text-white" />
                    <span className="truncate">
                      {isDe ? 'Test-Code (E-Mail-Provider noch nicht gesetzt):' : 'Test code (email provider not set yet):'}
                    </span>
                  </div>
                  {pendingVerification.code && (
                    <button
                      type="button"
                      onClick={() => setOtpDigits(pendingVerification.code.split(''))}
                      className="font-mono font-semibold text-[13px] tracking-widest bg-white/10 hover:bg-white/20 text-white px-2.5 py-1 rounded-[7px] transition shrink-0"
                      title={isDe ? 'Klicken zum Ausfüllen' : 'Click to autofill'}
                    >
                      {pendingVerification.code}
                    </button>
                  )}
                </div>
                <p className="font-mono text-[10.5px] text-[#666666] leading-relaxed">
                  {isDe
                    ? 'Für echten kostenlosen Mail-Versand in Vercel → Environment Variables: BREVO_API_KEY (300/Tag gratis) oder RESEND_API_KEY setzen.'
                    : 'For live inbox delivery add free BREVO_API_KEY (300/day free) or RESEND_API_KEY in Vercel → Environment Variables.'}
                </p>
              </div>
            )}

            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((d, idx) => (
                <input
                  key={idx}
                  ref={(el) => (otpRefs.current[idx] = el)}
                  type="text"
                  inputMode="numeric"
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
                <span>{isDe ? 'Code erneut senden' : 'Resend Code'}</span>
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
        ) : googlePromptOpen ? (
          <form onSubmit={handleGoogleComplete} className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-[10px] bg-white/[0.06] border border-white/[0.14] flex items-center justify-center text-white">
                <GoogleMarkIcon className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-[16px] font-semibold text-white">
                  {isDe ? 'Mit Google fortfahren' : 'Continue with Google'}
                </h1>
                <p className="text-[11.5px] text-[#888888]">
                  {isDe ? 'Synchronisiert Projekte & gespeicherte Stile' : 'Syncs your projects & saved styles'}
                </p>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] text-[#A1A1A1]">{isDe ? 'Kontoname' : 'Account Name'}</label>
                <input
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  className="w-full min-h-[42px] rounded-[10px] bg-black border border-white/[0.14] focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#A1A1A1]">{isDe ? 'Google E-Mail' : 'Google Email'}</label>
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  className="w-full min-h-[42px] rounded-[10px] bg-black border border-white/[0.14] focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGooglePromptOpen(false)}
                className="vercel-btn-secondary rounded-full px-4 min-h-[42px] text-[13px] text-[#EDEDED]"
              >
                {isDe ? 'Zurück' : 'Back'}
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[42px] rounded-full studio-btn-primary text-[13.5px] font-semibold flex items-center justify-center gap-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isDe ? 'Anmelden & Öffnen' : 'Sign In & Open'}</span>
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
                  ? 'Speichere deine Projekte, Referenz-Stile & Schnittpläne dauerhaft.'
                  : 'Sync saved creator styles, timelines, and media libraries.'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setGooglePromptOpen(true)}
              className="w-full min-h-[44px] rounded-full vercel-btn-secondary text-[#EDEDED] text-[13px] font-medium flex items-center justify-center gap-2.5 transition"
            >
              <GoogleMarkIcon className="w-4 h-4 shrink-0" />
              <span>{isDe ? 'Mit Google fortfahren' : 'Continue with Google'}</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] font-mono uppercase tracking-widest text-[#666666]">
              <div className="flex-1 h-px bg-white/[0.08]" />
              <span>{isDe ? 'oder E-Mail' : 'or email'}</span>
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
                    placeholder="Alex Rivera"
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
                <div className="rounded-[9px] bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[12px] text-rose-200">
                  {error}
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
                      ? 'Konto erstellen & Code senden'
                      : 'Create Account & Send Code'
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
              {isDe ? 'Ohne Konto im Studio testen' : 'Continue as Guest / Try Demo'}
            </button>
          </div>
        )}
      </motion.div>

      <div className="text-center font-mono text-[10.5px] text-[#666666]">
        Vela Studio · {isDe ? 'Lokale IndexedDB-Bibliothek & E-Mail-Verifizierung' : 'Local IndexedDB library & email verification'}
      </div>
    </div>
  );
};
