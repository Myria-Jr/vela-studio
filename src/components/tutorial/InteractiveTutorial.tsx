import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Film, Sliders, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { ApertureIcon, FrameMatchIcon, VelaLogo } from '../ui/StudioIcons';

const STEPS = [
  {
    id: 'library',
    title: 'Your Studio Library',
    subtitle: 'Step 1 of 4 • Auto-Save & Media Vault',
    description:
      'Every cut, subtitle, color grade, and uploaded video auto-saves continuously to local IndexedDB on the web or disk in the Windows app. Open any production anytime from the Library.',
    hint: 'Tip: Look for the "Saved" pill in the top bar for real-time persistence status.',
    icon: VelaLogo,
  },
  {
    id: 'match-cut',
    title: 'Match My Cut',
    subtitle: 'Step 2 of 4 • Reference Style Cloning',
    description:
      'Have a TikTok edit, gaming leak video, or past reel you love? Drop it into Match My Cut alongside your raw clip. Vela extracts its cut tempo, zooms, contrast, and captions automatically.',
    hint: 'Tip: Toggle individual layers (Pacing, Framing, Color, Subtitles) before applying.',
    icon: FrameMatchIcon,
  },
  {
    id: 'direct',
    title: 'Direct Your Edit',
    subtitle: 'Step 3 of 4 • Creator Styles & Prompting',
    description:
      'Pick a one-tap Creator Style like TikTok Viral Commentary or Gaming & Leaker News, or describe changes in plain language — Vela cuts pauses, adds zoom beats, and syncs highlights.',
    hint: 'Tip: Try "Gaming & Leaker News" for crisp contrast and a top LEAK // UPDATE badge.',
    icon: ApertureIcon,
  },
  {
    id: 'timeline-export',
    title: 'Fine-Tune & Export',
    subtitle: 'Step 4 of 4 • Full-Frame Preview & MP4',
    description:
      'Both 9:16 vertical and 16:9 widescreen frames stay 100% visible with zero cropping. Toggle Timeline anytime for manual razor cuts, Smart Reframe, Voice Clarity, and instant MP4 export.',
    hint: 'Press ? anytime to open Keyboard Shortcuts & feature guides.',
    icon: Sliders,
  },
];

export const InteractiveTutorial: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isTutorialOpen);
  const currentRoute = useEditorStore((s) => s.currentRoute);
  const completeTutorial = useEditorStore((s) => s.completeTutorial);
  const [stepIdx, setStepIdx] = useState(0);

  if (!isOpen || (currentRoute !== 'studio' && currentRoute !== 'hub')) return null;

  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vela Interactive Walkthrough"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 18, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="liquid-glass-elevated rounded-[26px] w-full max-w-[calc(100vw-24px)] sm:max-w-md p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-white/[0.08] border border-white/[0.15] flex items-center justify-center text-[#F5F5F7] shrink-0">
              <Icon className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#A8A5A0] truncate">
                {step.subtitle}
              </div>
              <h2 className="text-[17px] font-semibold text-[#F5F5F7] tracking-tight truncate">
                {step.title}
              </h2>
            </div>
          </div>
          <button
            onClick={() => {
              setStepIdx(0);
              completeTutorial();
            }}
            aria-label="Skip Tutorial"
            className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.15] flex items-center justify-center text-white/70 hover:text-white shrink-0 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step.id}
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            transition={{ duration: 0.18 }}
            className="space-y-3"
          >
            <p className="text-[13.5px] leading-relaxed text-[#D6D3CD]">{step.description}</p>
            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.1] px-3.5 py-2.5 text-[12px] text-[#A8A5A0] flex items-start gap-2">
              <Film className="w-4 h-4 text-[#F5F5F7] shrink-0 mt-0.5" />
              <span>{step.hint}</span>
            </div>
          </motion.div>
        </AnimatePresence>

        {/* Progress dots */}
        <div className="flex items-center justify-between pt-1 gap-2">
          <div className="flex items-center gap-1.5">
            {STEPS.map((s, idx) => (
              <button
                key={s.id}
                aria-label={`Go to step ${idx + 1}`}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? 'w-6 bg-[#F5F5F7]' : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIdx > 0 ? (
              <button
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="liquid-pill rounded-full px-3.5 min-h-[40px] text-[12px] font-medium text-white/80 whitespace-nowrap"
              >
                Back
              </button>
            ) : (
              <button
                onClick={() => {
                  setStepIdx(0);
                  completeTutorial();
                }}
                className="liquid-pill rounded-full px-3.5 min-h-[40px] text-[12px] font-medium text-white/70 whitespace-nowrap"
              >
                Skip Tour
              </button>
            )}

            <button
              onClick={() => {
                if (isLast) {
                  setStepIdx(0);
                  completeTutorial();
                } else {
                  setStepIdx((i) => i + 1);
                }
              }}
              className="studio-btn-primary glass-sheen rounded-full px-4 min-h-[40px] text-[12.5px] font-semibold text-[#09090B] flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{isLast ? 'Start Creating' : 'Next'}</span>
              {isLast ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
