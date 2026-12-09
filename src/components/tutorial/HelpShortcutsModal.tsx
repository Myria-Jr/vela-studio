import React from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Compass, HelpCircle, Keyboard, Play, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';

const SHORTCUTS = [
  { keys: 'Space', label: 'Play / Pause timeline' },
  { keys: 'S', label: 'Split selected clip at playhead' },
  { keys: 'Ctrl / Cmd + Z', label: 'Undo last timeline or style action' },
  { keys: 'Ctrl + Shift + Z', label: 'Redo undone action' },
  { keys: 'Ctrl / Cmd + D', label: 'Duplicate selected clip' },
  { keys: 'Delete / Backspace', label: 'Ripple delete selected clip' },
  { keys: '← / →', label: 'Step backward / forward 1 frame' },
  { keys: '?', label: 'Open Help & Keyboard Shortcuts' },
];

const FEATURE_GUIDE = [
  {
    name: 'Match My Cut',
    desc: 'Drop a reference clip + your raw footage to copy cut rhythm, zooms, color contrast, and subtitle formatting.',
  },
  {
    name: 'Creator Styles & Direct Your Edit',
    desc: 'One-tap TikTok Storyteller or Gaming Leaker profiles plus plain-language prompt directing with non-destructive EDL history.',
  },
  {
    name: 'Smart Reframe & Full-Frame Fit',
    desc: 'Switches seamlessly between 16:9, 9:16, 1:1, and 4:5 while keeping 100% of vertical and horizontal edges uncropped.',
  },
  {
    name: 'Voice Clarity & Auto-Ducking',
    desc: 'Engages an 85Hz clean vocal filter + presence compressor and automatically ducks music -15 dB under dialogue.',
  },
];

export const HelpShortcutsModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isHelpModalOpen);
  const setOpen = useEditorStore((s) => s.setHelpModalOpen);
  const setTutorialOpen = useEditorStore((s) => s.setTutorialOpen);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Help and Keyboard Shortcuts"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 360, damping: 30 }}
        className="liquid-glass-elevated rounded-t-[28px] sm:rounded-[28px] w-full sm:max-w-lg max-h-[86dvh] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center text-[#F5F5F7] shrink-0">
              <HelpCircle className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#F5F5F7] truncate">
                Vela Guide &amp; Shortcuts
              </h2>
              <p className="text-[11px] text-[#A8A5A0] truncate">
                Feature explanations, walkthrough &amp; hotkeys
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close Help"
            className="w-10 h-10 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white/75 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <button
            onClick={() => {
              setOpen(false);
              setTutorialOpen(true);
            }}
            className="w-full min-h-[46px] rounded-full studio-btn-primary glass-sheen text-[13px] font-semibold flex items-center justify-center gap-2"
          >
            <Compass className="w-4 h-4" />
            <span>Replay 4-Step Interactive Walkthrough</span>
          </button>

          <div className="space-y-2.5">
            <div className="text-[11px] uppercase tracking-[0.14em] text-[#A8A5A0] font-semibold flex items-center gap-1.5">
              <BookOpen className="w-3.5 h-3.5" />
              <span>How Key Studio Tools Work</span>
            </div>
            <div className="space-y-2">
              {FEATURE_GUIDE.map((f) => (
                <div
                  key={f.name}
                  className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3 space-y-1"
                >
                  <div className="text-[12.5px] font-semibold text-[#F5F5F7]">{f.name}</div>
                  <p className="text-[11.5px] text-[#A8A5A0] leading-relaxed">{f.desc}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="text-[11px] uppercase tracking-[0.14em] text-[#A8A5A0] font-semibold flex items-center gap-1.5">
              <Keyboard className="w-3.5 h-3.5" />
              <span>Keyboard Shortcuts</span>
            </div>
            <div className="rounded-2xl bg-white/[0.03] border border-white/[0.08] divide-y divide-white/[0.06]">
              {SHORTCUTS.map((sc) => (
                <div
                  key={sc.keys}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-[12px]"
                >
                  <span className="text-[#D6D3CD] min-w-0 truncate">{sc.label}</span>
                  <kbd className="px-2 py-0.5 rounded-md bg-white/[0.08] border border-white/[0.14] text-[10.5px] font-mono text-[#F5F5F7] whitespace-nowrap shrink-0">
                    {sc.keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              onClick={() => setOpen(false)}
              className="liquid-pill rounded-full px-5 min-h-[40px] text-[12.5px] font-medium text-white flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Back to Editing</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
