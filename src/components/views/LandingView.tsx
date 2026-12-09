import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Play, Sliders, UserCheck } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  ApertureIcon,
  FilmstripIcon,
  FrameMatchIcon,
  VelaLogo,
} from '../ui/StudioIcons';

export const LandingView: React.FC = () => {
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);
  const setRoute = useEditorStore((s) => s.setRoute);
  const setAuthMode = useEditorStore((s) => s.setAuthMode);
  const currentUser = useEditorStore((s) => s.currentUser);

  const openAuth = (mode: 'signin' | 'signup') => {
    setAuthMode(mode);
    setRoute('auth');
  };

  return (
    <div className="obsidian-canvas w-full h-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Frosted Studio Navigation */}
      <header className="sticky top-0 z-30 w-full px-4 sm:px-8 py-3 backdrop-blur-2xl bg-[#070708]/80 border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[11px] bg-white/[0.08] border border-white/[0.18] flex items-center justify-center shrink-0 text-[#F5F5F7] shadow-lg">
              <VelaLogo className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="text-[15px] font-semibold tracking-tight text-[#F5F5F7] truncate block">
                Vela
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser && !currentUser.isGuest && currentUser.emailVerified ? (
              <button
                onClick={() => setRoute('hub')}
                className="liquid-pill rounded-full px-4 min-h-[44px] text-[13px] font-medium text-[#F5F5F7] flex items-center gap-1.5 whitespace-nowrap"
              >
                <UserCheck className="w-4 h-4 text-[#D6D3CD] shrink-0" />
                <span>Studio Library</span>
              </button>
            ) : (
              <button
                onClick={() => openAuth('signin')}
                className="liquid-pill rounded-full px-4 min-h-[44px] text-[13px] font-medium text-[#D6D3CD] hover:text-white transition whitespace-nowrap"
              >
                Sign In
              </button>
            )}
            <button
              onClick={tryDemoInstantly}
              className="studio-btn-primary glass-sheen rounded-full px-4 min-h-[44px] text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Open Studio Demo</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* Editorial Hero Showcase */}
      <main className="flex-1 px-4 sm:px-8 pt-12 pb-16 max-w-5xl mx-auto w-full flex flex-col items-center text-center">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 280, damping: 28 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full liquid-pill text-[12px] font-medium text-[#D6D3CD] mb-6"
        >
          <FilmstripIcon className="w-3.5 h-3.5 text-[#F5F5F7] shrink-0" />
          <span>Vela Studio • Precision Creator &amp; Film NLE</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, type: 'spring', stiffness: 260, damping: 28 }}
          className="text-4xl sm:text-6xl font-semibold tracking-tight text-[#F5F5F7] leading-[1.06] max-w-3xl"
        >
          Cut with editorial{' '}
          <span
            className="bg-clip-text text-transparent"
            style={{
              backgroundImage: 'linear-gradient(120deg, #F5F5F7 15%, #D6D3CD 62%, #A8A5A0 100%)',
            }}
          >
            precision.
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, type: 'spring', stiffness: 260, damping: 28 }}
          className="mt-5 text-[15px] sm:text-[18px] text-[#A8A5A0] max-w-2xl leading-relaxed"
        >
          Apply proven TikTok commentary and gaming creator pacing in one tap, or drop a past reference video so Vela matches your exact cut tempo, zooms, contrast, and subtitles.
        </motion.p>

        {/* Primary & Secondary CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.16, type: 'spring', stiffness: 260, damping: 28 }}
          className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
        >
          <button
            onClick={tryDemoInstantly}
            className="studio-btn-primary glass-sheen glass-sheen-ambient rounded-full px-7 min-h-[50px] text-[15px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <Play className="w-4 h-4 fill-current shrink-0" />
            <span>Open Studio Demo</span>
          </button>

          <button
            onClick={() => openAuth('signin')}
            className="liquid-glass glass-sheen rounded-full px-7 min-h-[50px] text-[15px] font-medium text-[#F5F5F7] hover:bg-white/10 active:scale-[0.98] transition flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <span>Continue with Google / Sign In</span>
          </button>
        </motion.div>

        {/* Three Editorial Material Cards */}
        <motion.div
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.24, type: 'spring', stiffness: 240, damping: 28 }}
          className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-4 w-full text-left"
        >
          <div className="liquid-glass glass-sheen rounded-[26px] p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.07] border border-white/[0.14] text-[#F5F5F7] flex items-center justify-center">
              <ApertureIcon className="w-5 h-5" />
            </div>
            <h2 className="text-[17px] font-semibold text-[#F5F5F7]">Studio Director</h2>
            <p className="text-[13.5px] text-[#A8A5A0] leading-relaxed">
              Pick TikTok Viral Commentary, Gaming Leaker News, or describe your cut in plain language — with tight pause trims, zoom beats, and synced captions.
            </p>
          </div>

          <div className="liquid-glass glass-sheen rounded-[26px] p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.07] border border-white/[0.14] text-[#F5F5F7] flex items-center justify-center">
              <FrameMatchIcon className="w-5 h-5" />
            </div>
            <h2 className="text-[17px] font-semibold text-[#F5F5F7]">Match My Cut</h2>
            <p className="text-[13.5px] text-[#A8A5A0] leading-relaxed">
              Provide any finished creator clip and raw dailies. Vela reads the cut rhythm, push-in scale, clarity grade, and typography to mirror your vibe.
            </p>
          </div>

          <div className="liquid-glass glass-sheen rounded-[26px] p-6 space-y-3">
            <div className="w-11 h-11 rounded-2xl bg-white/[0.07] border border-white/[0.14] text-[#F5F5F7] flex items-center justify-center">
              <Sliders className="w-5 h-5" />
            </div>
            <h2 className="text-[17px] font-semibold text-[#F5F5F7]">Full-Frame Precision</h2>
            <p className="text-[13.5px] text-[#A8A5A0] leading-relaxed">
              100% uncropped 9:16 and 16:9 viewport fit with persistent IndexedDB auto-save, multi-track razor edits, and desktop MP4 export.
            </p>
          </div>
        </motion.div>
      </main>
    </div>
  );
};
