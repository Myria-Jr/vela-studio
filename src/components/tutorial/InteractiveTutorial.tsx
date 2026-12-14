import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Check, Sliders, Upload, X } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { FrameMatchIcon, VelaLogo } from '../ui/StudioIcons';

export const InteractiveTutorial: React.FC = () => {
  const { lang } = useI18n();
  const isDe = lang === 'de';
  const isOpen = useEditorStore((s) => s.isTutorialOpen);
  const currentRoute = useEditorStore((s) => s.currentRoute);
  const completeTutorial = useEditorStore((s) => s.completeTutorial);
  const [stepIdx, setStepIdx] = useState(0);

  if (!isOpen || (currentRoute !== 'studio' && currentRoute !== 'hub')) return null;

  const STEPS = [
    {
      id: 'upload',
      title: isDe ? '1. Alles direkt reinziehen' : '1. Drop your media in',
      subtitle: isDe ? 'Schritt 1 von 3' : 'Step 1 of 3',
      description: isDe
        ? 'Lade dein Hauptvideo, mehrere Bilder und Musik einfach über „Video / Bild / Musik“ in die Studio Konsole.'
        : 'Attach your main video, multiple images, and background music straight inside Studio Console.',
      icon: Upload,
    },
    {
      id: 'direct',
      title: isDe ? '2. Ablauf beschreiben oder Stil wählen' : '2. Describe or match a cut',
      subtitle: isDe ? 'Schritt 2 von 3' : 'Step 2 of 3',
      description: isDe
        ? 'Schreibe z. B. „Pausen raus, von 4s bis 8s 2x Speed, Bilder zum Satz einblenden“ oder übernimm im Tab „Referenz-Cut“ ein Vorbild-Video mit einem Klick.'
        : 'Type natural instructions like “Remove pauses, 2x speed 4s–8s, place images at matching sentences” or copy any reference clip in one click.',
      icon: FrameMatchIcon,
    },
    {
      id: 'export',
      title: isDe ? '3. Prüfen & in 4K exportieren' : '3. Fine-tune & export MP4',
      subtitle: isDe ? 'Schritt 3 von 3' : 'Step 3 of 3',
      description: isDe
        ? 'Jeder Schnitt liegt sauber in der Timeline. Über „Export MP4“ renderst du dein fertiges Video ohne Wasserzeichen — im Konto bleiben alle Projekte geräteübergreifend synchron.'
        : 'Every edit lands cleanly on the timeline. Render clean MP4 masters anytime and keep your projects synced across devices.',
      icon: Sliders,
    },
  ];

  const step = STEPS[stepIdx];
  const Icon = step.icon;
  const isLast = stepIdx === STEPS.length - 1;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vela Quick Guide"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 16, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
        className="liquid-glass-elevated rounded-[16px] w-full max-w-[calc(100vw-24px)] sm:max-w-md p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-[10px] bg-black border border-white/[0.14] flex items-center justify-center text-white shrink-0">
              {stepIdx === 0 ? <VelaLogo className="w-5 h-5" /> : <Icon className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <div className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#888888]">
                {step.subtitle}
              </div>
              <h2 className="text-[16px] font-semibold text-white tracking-tight truncate">
                {step.title}
              </h2>
            </div>
          </div>
          <button
            onClick={() => {
              setStepIdx(0);
              completeTutorial();
            }}
            aria-label="Close Guide"
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <AnimatePresence mode="wait">
          <motion.p
            key={step.id}
            initial={{ opacity: 0, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -8 }}
            transition={{ duration: 0.16 }}
            className="text-[13.5px] leading-relaxed text-[#A1A1A1]"
          >
            {step.description}
          </motion.p>
        </AnimatePresence>

        <div className="flex items-center justify-between pt-2 gap-2">
          <div className="flex items-center gap-1.5">
            {STEPS.map((s, idx) => (
              <button
                key={s.id}
                aria-label={`Step ${idx + 1}`}
                onClick={() => setStepIdx(idx)}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIdx ? 'w-6 bg-white' : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setStepIdx(0);
                completeTutorial();
              }}
              className="vercel-btn-secondary rounded-full px-3.5 h-9 text-[12px] font-medium text-[#A1A1A1] hover:text-white whitespace-nowrap"
            >
              {isDe ? 'Überspringen' : 'Skip'}
            </button>

            <button
              onClick={() => {
                if (isLast) {
                  setStepIdx(0);
                  completeTutorial();
                } else {
                  setStepIdx((i) => i + 1);
                }
              }}
              className="studio-btn-primary rounded-full px-4 h-9 text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>
                {isLast ? (isDe ? 'Loslegen' : 'Get Started') : isDe ? 'Weiter' : 'Next'}
              </span>
              {isLast ? <Check className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
