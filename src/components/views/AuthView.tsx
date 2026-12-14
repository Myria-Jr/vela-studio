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
import { useEditorStore } from '../../store/useEditorStore';
import { VelaBrandLogo } from '../ui/BrandMark';
import { GoogleMarkIcon } from '../ui/StudioIcons';

export const AuthView: React.FC = () => {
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
      setError(err instanceof Error ? err.message : 'Authentication failed.');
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
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otpDigits.join('');
    if (code.length < 6) {
      setError('Please enter all 6 verification digits.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await verifyEmailWithCode(code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid verification code.');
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

  const handleResend = async () => {
    setError(null);
    await resendVerificationEmail();
    setInfoMsg('Sent a fresh 6-digit verification code to your inbox.');
  };

  return (
    <div className="obsidian-canvas w-full h-full min-h-0 overflow-y-auto flex flex-col justify-between p-4 sm:p-8">
      <div className="max-w-md w-full mx-auto flex items-center justify-between gap-2">
        <button
          onClick={() => setRoute('landing')}
          className="liquid-pill rounded-full px-3.5 min-h-[44px] text-[13px] text-[#D6D3CD] hover:text-white flex items-center gap-1.5 whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>Back</span>
        </button>

        <button
          onClick={tryDemoInstantly}
          className="text-[13px] font-medium text-[#D6D3CD] hover:text-white min-h-[44px] px-3 whitespace-nowrap"
        >
          Open Demo Instead →
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 320, damping: 30 }}
        className="max-w-md w-full mx-auto my-8 liquid-glass-elevated rounded-[16px] p-6 sm:p-8 space-y-5"
      >
        {pendingVerification ? (
          <form onSubmit={handleVerifySubmit} className="space-y-5">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-white/[0.08] border border-white/[0.16] text-[#F5F5F7] flex items-center justify-center mx-auto">
                <Mail className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-semibold text-[#F5F5F7]">Check your email</h1>
              <p className="text-[13px] text-[#A8A5A0] leading-relaxed">
                Enter the 6-digit verification code sent to{' '}
                <span className="text-[#F5F5F7] font-medium">{pendingVerification.email}</span>.
              </p>
            </div>

            <div className="rounded-2xl bg-white/[0.05] border border-white/[0.14] px-3.5 py-2.5 flex items-center justify-between gap-2 text-[12px]">
              <div className="flex items-center gap-2 text-[#D6D3CD] min-w-0">
                <ShieldCheck className="w-4 h-4 shrink-0 text-[#F5F5F7]" />
                <span className="truncate">Verification code:</span>
              </div>
              <button
                type="button"
                onClick={() => setOtpDigits(pendingVerification.code.split(''))}
                className="font-mono font-semibold text-[13px] tracking-widest bg-white/10 hover:bg-white/20 text-[#F5F5F7] px-2.5 py-1 rounded-lg transition shrink-0"
                title="Tap to autofill verification code"
              >
                {pendingVerification.code}
              </button>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {otpDigits.map((d, idx) => (
                <input
                  key={idx}
                  ref={(el) => (otpRefs.current[idx] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={d}
                  onChange={(e) => handleOtpChange(idx, e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Backspace' && !d && idx > 0) {
                      otpRefs.current[idx - 1]?.focus();
                    }
                  }}
                  className="h-12 rounded-xl bg-black/45 border border-white/15 focus:border-white/55 text-center text-lg font-mono font-semibold text-white outline-none transition"
                />
              ))}
            </div>

            {error && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[12px] text-rose-200">
                {error}
              </div>
            )}

            {infoMsg && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-[12px] text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{infoMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-full studio-btn-primary glass-sheen font-semibold text-[14px] flex items-center justify-center gap-2 disabled:opacity-50 transition"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Verify &amp; Open Studio Library</span>
            </button>

            <div className="flex items-center justify-between text-[12px] text-[#A8A5A0]">
              <button
                type="button"
                onClick={handleResend}
                className="inline-flex items-center gap-1.5 text-[#D6D3CD] hover:text-white min-h-[40px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Resend Verification Email</span>
              </button>
              <button
                type="button"
                onClick={() => useEditorStore.setState({ pendingVerification: null })}
                className="hover:text-white min-h-[40px]"
              >
                Change email
              </button>
            </div>
          </form>
        ) : googlePromptOpen ? (
          <form onSubmit={handleGoogleComplete} className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center text-[#F5F5F7]">
                  <GoogleMarkIcon className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-[16px] font-semibold text-[#F5F5F7]">Continue with Google</h1>
                  <p className="text-[11.5px] text-[#A8A5A0]">
                    Syncs your Vela Studio Library &amp; saved styles
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[12px] text-[#D6D3CD]">Google Account Name</label>
                <input
                  type="text"
                  required
                  value={googleName}
                  onChange={(e) => setGoogleName(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl bg-black/45 border border-white/15 focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[12px] text-[#D6D3CD]">Google Email</label>
                <input
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  className="w-full min-h-[44px] rounded-2xl bg-black/45 border border-white/15 focus:border-white/50 px-3.5 text-[13.5px] text-white outline-none"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGooglePromptOpen(false)}
                className="liquid-pill rounded-full px-4 min-h-[44px] text-[13px] text-[#D6D3CD]"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 min-h-[44px] rounded-full studio-btn-primary glass-sheen text-[13.5px] font-semibold flex items-center justify-center gap-2"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>Sign In &amp; Open Library</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-5">
            <div className="text-center space-y-2">
              <div className="w-11 h-11 rounded-[10px] bg-[#0A0A0A] border border-white/[0.16] text-white flex items-center justify-center mx-auto overflow-hidden">
                <VelaBrandLogo className="w-5 h-5" />
              </div>
              <h1 className="text-xl font-semibold text-[#F5F5F7]">
                {authMode === 'signup' ? 'Create your Vela account' : 'Sign in to Vela Studio'}
              </h1>
              <p className="text-[12.5px] text-[#A8A5A0]">
                Sync saved creator styles, recent timelines, and media libraries.
              </p>
            </div>

            {/* Continue with Google */}
            <button
              type="button"
              onClick={() => setGooglePromptOpen(true)}
              className="w-full min-h-[46px] rounded-full liquid-glass glass-sheen border border-white/[0.18] hover:border-white/35 text-[#F5F5F7] text-[13.5px] font-medium flex items-center justify-center gap-2.5 transition"
            >
              <GoogleMarkIcon className="w-4 h-4 shrink-0" />
              <span>Continue with Google</span>
            </button>

            <div className="flex items-center gap-3 text-[11px] uppercase tracking-widest text-[#A8A5A0]">
              <div className="flex-1 h-px bg-[#2E2E32]" />
              <span>or email</span>
              <div className="flex-1 h-px bg-[#2E2E32]" />
            </div>

            <div className="grid grid-cols-2 rounded-full p-1 bg-white/[0.06]">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setError(null);
                }}
                className={`min-h-[40px] rounded-full text-[13px] font-medium transition ${
                  authMode === 'signup' ? 'studio-btn-primary' : 'text-[#A8A5A0] hover:text-white'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signin');
                  setError(null);
                }}
                className={`min-h-[40px] rounded-full text-[13px] font-medium transition ${
                  authMode === 'signin' ? 'studio-btn-primary' : 'text-[#A8A5A0] hover:text-white'
                }`}
              >
                Sign In
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              {authMode === 'signup' && (
                <div className="space-y-1">
                  <label className="text-[12px] text-[#D6D3CD]">Your Name</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Rivera"
                    className="w-full min-h-[46px] rounded-2xl bg-black/45 border border-white/15 focus:border-white/50 px-3.5 text-[14px] text-white outline-none"
                  />
                </div>
              )}

              <div className="space-y-1">
                <label className="text-[12px] text-[#D6D3CD]">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@studio.com"
                  className="w-full min-h-[46px] rounded-2xl bg-black/45 border border-white/15 focus:border-white/50 px-3.5 text-[14px] text-white outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[12px] text-[#D6D3CD]">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min. 6 characters"
                  className="w-full min-h-[46px] rounded-2xl bg-black/45 border border-white/15 focus:border-white/50 px-3.5 text-[14px] text-white outline-none"
                />
              </div>

              {error && (
                <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[12px] text-rose-200">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[46px] rounded-full studio-btn-primary glass-sheen font-semibold text-[14px] flex items-center justify-center gap-2 transition disabled:opacity-50"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {authMode === 'signup' ? 'Create Account & Verify Email' : 'Sign In'}
                </span>
              </button>
            </form>

            <button
              type="button"
              onClick={tryDemoInstantly}
              className="w-full min-h-[42px] rounded-full liquid-pill text-[12.5px] font-medium text-[#D6D3CD] hover:text-white transition"
            >
              Continue as Guest / Try Demo
            </button>
          </div>
        )}
      </motion.div>

      <div className="text-center text-[11px] text-[#A8A5A0]/70">
        Vela Studio • Persistent local IndexedDB library &amp; drop-in OAuth adapter
      </div>
    </div>
  );
};
