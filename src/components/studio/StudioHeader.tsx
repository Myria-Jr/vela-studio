import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Download,
  FolderOpen,
  HelpCircle,
  Loader2,
  Redo2,
  Settings,
  Sliders,
  Undo2,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { AspectRatio } from '../../types/editor';
import { VelaLogo } from '../ui/StudioIcons';

const RATIOS: AspectRatio[] = ['9:16', '16:9', '1:1', '4:5'];

export const StudioHeader: React.FC = () => {
  const projectName = useEditorStore((s) => s.projectName);
  const setProjectName = useEditorStore((s) => s.setProjectName);
  const aspectRatio = useEditorStore((s) => s.aspectRatio);
  const setAspectRatio = useEditorStore((s) => s.setAspectRatio);
  const past = useEditorStore((s) => s.past);
  const future = useEditorStore((s) => s.future);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const geminiConfig = useEditorStore((s) => s.geminiConfig);
  const saveStatus = useEditorStore((s) => s.saveStatus);
  const isManualTimelineOpen = useEditorStore((s) => s.isManualTimelineOpen);
  const setManualTimelineOpen = useEditorStore((s) => s.setManualTimelineOpen);
  const setApiModalOpen = useEditorStore((s) => s.setApiModalOpen);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);
  const setActiveMobileSheet = useEditorStore((s) => s.setActiveMobileSheet);
  const setHelpModalOpen = useEditorStore((s) => s.setHelpModalOpen);
  const saveCurrentProjectToHub = useEditorStore((s) => s.saveCurrentProjectToHub);
  const setRoute = useEditorStore((s) => s.setRoute);

  const [editingName, setEditingName] = useState(false);

  const handleBackToHub = () => {
    saveCurrentProjectToHub();
    setRoute('hub');
  };

  return (
    <header className="w-full shrink-0 z-30">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
        {/* Left Zone: Back to Library + Vela Project Pill + Save Indicator + Undo/Redo */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            onClick={handleBackToHub}
            title="Save and return to Studio Library"
            aria-label="Back to Studio Library"
            className="liquid-glass rounded-full w-11 h-11 md:w-9 md:h-9 flex items-center justify-center text-[#D6D3CD] hover:text-white shrink-0 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="liquid-glass rounded-full px-3 h-11 md:h-9 flex items-center gap-2 min-w-0 max-w-[170px] sm:max-w-[240px]">
            <VelaLogo className="w-3.5 h-3.5 text-[#F5F5F7] shrink-0" />
            {editingName ? (
              <input
                autoFocus
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                onBlur={() => setEditingName(false)}
                onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
                className="bg-white/10 text-[12.5px] text-white px-2 py-0.5 rounded-full outline-none border border-white/35 w-full min-w-0"
              />
            ) : (
              <button
                onClick={() => setEditingName(true)}
                title="Click to rename project"
                className="text-[12.5px] font-medium text-[#F5F5F7] hover:text-white truncate min-w-0"
              >
                {projectName}
              </button>
            )}
          </div>

          <div
            title="Auto-saved continuously to local IndexedDB / Desktop library"
            className="hidden lg:flex items-center gap-1 px-2.5 h-8 rounded-full bg-white/[0.04] border border-white/[0.08] text-[10.5px] text-[#A8A5A0] whitespace-nowrap shrink-0"
          >
            {saveStatus === 'saving' ? (
              <Loader2 className="w-3 h-3 animate-spin text-[#D6D3CD]" />
            ) : (
              <Check className="w-3 h-3 text-[#D6D3CD]" />
            )}
            <span>{saveStatus === 'saving' ? 'Saving…' : 'Saved'}</span>
          </div>

          <div className="liquid-glass rounded-full p-0.5 flex items-center shrink-0">
            <button
              onClick={undo}
              disabled={past.length === 0}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="w-10 h-10 md:w-8 md:h-8 rounded-full flex items-center justify-center text-[#D6D3CD] hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={future.length === 0}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="w-10 h-10 md:w-8 md:h-8 rounded-full flex items-center justify-center text-[#D6D3CD] hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center Zone (Desktop & Tablet): Aspect Ratio Segmented Pill */}
        <div className="hidden md:flex items-center justify-center shrink-0">
          <div
            title="Canvas Aspect Ratio"
            className="liquid-glass rounded-full p-1 flex items-center gap-0.5 relative"
          >
            {RATIOS.map((r) => {
              const active = aspectRatio === r;
              return (
                <button
                  key={r}
                  onClick={() => setAspectRatio(r)}
                  className={`relative px-2.5 lg:px-3 h-7 rounded-full text-[11.5px] font-medium transition-colors z-10 tabular-timecode whitespace-nowrap ${
                    active ? 'text-[#09090B] font-semibold' : 'text-[#A8A5A0] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="studioRatioThumb"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-[#F5F5F7] -z-10"
                    />
                  )}
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Zone: Media + Timeline Toggle + Help (?) + Settings + Finish & Export */}
        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <button
            onClick={() => setActiveMobileSheet('media')}
            title="Open Media Vault & Import Clips"
            aria-label="Media Library"
            className="hidden sm:flex liquid-glass rounded-full px-3 h-9 items-center gap-1.5 text-[12px] font-medium text-[#D6D3CD] hover:text-white transition whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">Media</span>
          </button>

          <button
            onClick={() => setManualTimelineOpen(!isManualTimelineOpen)}
            title="Toggle Multi-Track Fine-Tune Timeline"
            className={`hidden md:flex rounded-full px-3 h-9 items-center gap-1.5 text-[12px] font-medium transition border whitespace-nowrap ${
              isManualTimelineOpen
                ? 'm3-tonal-pill'
                : 'liquid-glass border-transparent text-[#D6D3CD] hover:text-white'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Timeline</span>
          </button>

          <button
            onClick={() => setHelpModalOpen(true)}
            title="Interactive Walkthrough & Keyboard Shortcuts (?)"
            aria-label="Help and Shortcuts"
            className="liquid-glass rounded-full w-11 h-11 md:w-9 md:h-9 flex items-center justify-center text-[#D6D3CD] hover:text-white shrink-0 transition"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            onClick={() => setApiModalOpen(true)}
            title="Studio Engine & Cursor Lens Settings"
            aria-label="Settings"
            className="liquid-glass rounded-full w-11 h-11 md:w-9 md:h-9 xl:w-auto xl:px-3 flex items-center justify-center gap-2 text-[11.5px] font-medium text-[#D6D3CD] hover:text-white transition whitespace-nowrap shrink-0"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                geminiConfig.connected
                  ? 'bg-emerald-400/90'
                  : 'bg-[#D6D3CD]'
              }`}
            />
            <span className="hidden xl:inline">
              {geminiConfig.connected ? 'Gemini 4' : 'Local Engine'}
            </span>
            <Settings className="w-3.5 h-3.5 xl:hidden" />
          </button>

          <button
            onClick={() => setExportModalOpen(true)}
            title="Finish and render MP4 video or EDL JSON"
            className="hidden md:flex studio-btn-primary glass-sheen rounded-full px-4 h-9 text-[12px] font-semibold transition items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Finish &amp; Export</span>
          </button>
        </div>
      </div>
    </header>
  );
};
