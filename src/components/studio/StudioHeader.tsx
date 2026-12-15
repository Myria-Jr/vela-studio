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
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { AspectRatio } from '../../types/editor';
import { VelaBrandLogo } from '../ui/BrandMark';
import { LanguageToggle } from '../ui/LanguageToggle';

const RATIOS: AspectRatio[] = ['9:16', '16:9', '1:1', '4:5'];

export const StudioHeader: React.FC = () => {
  const { t } = useI18n();
  const projectName = useEditorStore((s) => s.projectName);
  const setPricingModalOpen = useEditorStore((s) => s.setPricingModalOpen);
  const setProjectName = useEditorStore((s) => s.setProjectName);
  const aspectRatio = useEditorStore((s) => s.aspectRatio);
  const setAspectRatio = useEditorStore((s) => s.setAspectRatio);
  const past = useEditorStore((s) => s.past);
  const future = useEditorStore((s) => s.future);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const selectedEngineModel = useEditorStore((s) => s.selectedEngineModel);
  const saveStatus = useEditorStore((s) => s.saveStatus);
  const renderJob = useEditorStore((s) => s.renderJob);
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

  const isRendering = renderJob.status === 'loading' || renderJob.status === 'rendering';

  return (
    <header className="w-full shrink-0 z-30">
      <div className="flex items-center justify-between gap-2 min-w-0">
        {/* Left Zone: Back to Library + Vela Breadcrumb Pill + Save Indicator + Undo/Redo */}
        <div className="flex items-center gap-1.5 min-w-0 shrink">
          <button
            onClick={handleBackToHub}
            title="Save and return to Projects"
            aria-label="Back to Studio Library"
            className="vercel-btn-secondary rounded-[8px] w-10 h-10 md:w-9 md:h-9 flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0 transition"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="rounded-[8px] bg-[#0A0A0A] border border-white/[0.12] px-2.5 h-10 md:h-9 flex items-center gap-1.5 min-w-0 max-w-[150px] sm:max-w-[205px]">
            <VelaBrandLogo className="w-3.5 h-3.5 text-white shrink-0" />
            <span className="text-white/20 text-[12px]">/</span>
            {editingName ? (
              <input
                autoFocus
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                onBlur={() => setEditingName(false)}
                onKeyDown={(e) => e.key === 'Enter' && setEditingName(false)}
                className="bg-black text-[12px] text-white px-2 py-0.5 rounded-[5px] outline-none border border-white/35 w-full min-w-0"
              />
            ) : (
              <button
                onClick={() => setEditingName(true)}
                title="Click to rename project"
                className="text-[12px] font-medium text-[#EDEDED] hover:text-white truncate min-w-0"
              >
                {projectName}
              </button>
            )}
          </div>

          <div
            title="Auto-saved continuously to local & cloud library"
            className="hidden xl:flex items-center gap-1 px-2 h-8 rounded-[8px] bg-[#0A0A0A] border border-white/[0.09] font-mono text-[10px] text-[#888888] whitespace-nowrap shrink-0"
          >
            {saveStatus === 'saving' ? (
              <Loader2 className="w-3 h-3 animate-spin text-white" />
            ) : (
              <Check className="w-3 h-3 text-[#A1A1A1]" />
            )}
            <span>{saveStatus === 'saving' ? 'Saving' : 'Saved'}</span>
          </div>

          <div className="rounded-[8px] bg-[#0A0A0A] border border-white/[0.12] p-0.5 flex items-center shrink-0">
            <button
              onClick={undo}
              disabled={past.length === 0}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="w-9 h-9 md:w-8 md:h-8 rounded-[6px] flex items-center justify-center text-[#A1A1A1] hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={redo}
              disabled={future.length === 0}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="w-9 h-9 md:w-8 md:h-8 rounded-[6px] flex items-center justify-center text-[#A1A1A1] hover:text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Center Zone (Desktop & Tablet): Aspect Ratio Segmented Control */}
        <div className="hidden md:flex items-center justify-center shrink-0">
          <div
            title="Canvas Aspect Ratio"
            className="rounded-[9px] bg-[#0A0A0A] border border-white/[0.12] p-1 flex items-center gap-0.5 relative"
          >
            {RATIOS.map((r) => {
              const active = aspectRatio === r;
              return (
                <button
                  key={r}
                  onClick={() => setAspectRatio(r)}
                  className={`relative px-2.5 lg:px-3 h-7 rounded-[6px] font-mono text-[11px] transition-colors z-10 tabular-timecode whitespace-nowrap ${
                    active ? 'text-black font-semibold' : 'text-[#888888] hover:text-white'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="studioRatioThumb"
                      transition={{ type: 'spring', stiffness: 440, damping: 34 }}
                      className="absolute inset-0 rounded-[6px] bg-white -z-10"
                    />
                  )}
                  {r}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Zone: Plan Badge + Lang + Media + Timeline + Help + Settings + Export */}
        <div className="flex items-center justify-end gap-1.5 shrink-0">
          <button
            onClick={() => setPricingModalOpen(true)}
            title="Open Beta Status"
            className="hidden lg:inline-flex vercel-btn-secondary rounded-[8px] px-2.5 h-9 items-center font-mono text-[10.5px] uppercase tracking-wider text-white whitespace-nowrap shrink-0"
          >
            Open Beta
          </button>

          <LanguageToggle className="hidden sm:inline-flex" />

          <button
            onClick={() => setActiveMobileSheet('media')}
            title="Open Media Vault & Import Videos, Images & Audio"
            aria-label="Media Library"
            className="hidden sm:flex vercel-btn-secondary rounded-[8px] px-3 h-9 items-center gap-1.5 text-[12px] font-medium whitespace-nowrap"
          >
            <FolderOpen className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden xl:inline">Media</span>
          </button>

          <button
            onClick={() => setManualTimelineOpen(!isManualTimelineOpen)}
            title="Toggle Multi-Track Fine-Tune Timeline"
            className={`hidden md:flex rounded-[8px] px-3 h-9 items-center gap-1.5 text-[12px] font-medium transition whitespace-nowrap ${
              isManualTimelineOpen ? 'm3-tonal-pill' : 'vercel-btn-secondary text-[#A1A1A1]'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 shrink-0" />
            <span>Timeline</span>
          </button>

          <button
            onClick={() => setHelpModalOpen(true)}
            title="Interactive Walkthrough & Keyboard Shortcuts (?)"
            aria-label="Help and Shortcuts"
            className="vercel-btn-secondary rounded-[8px] w-10 h-10 md:w-9 md:h-9 flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0 transition"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            onClick={() => setRoute('account')}
            title={t('navAccount')}
            aria-label={t('navAccount')}
            className="hidden lg:inline-flex vercel-btn-secondary rounded-[8px] px-2.5 h-9 items-center font-medium text-[11.5px] text-[#EDEDED] hover:text-white whitespace-nowrap shrink-0"
          >
            {t('navAccount')}
          </button>

          <button
            onClick={() => setApiModalOpen(true)}
            title={t('settingsTitle')}
            aria-label="Settings"
            className="vercel-btn-secondary rounded-[8px] w-10 h-10 md:w-9 md:h-9 xl:w-auto xl:px-3 flex items-center justify-center gap-2 font-mono text-[11px] text-[#EDEDED] whitespace-nowrap shrink-0"
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                selectedEngineModel !== 'local-dsp' ? 'bg-emerald-400' : 'bg-white/60'
              }`}
            />
            <span className="hidden xl:inline">
              {selectedEngineModel === 'groq-cloud'
                ? 'Groq'
                : selectedEngineModel === 'gemini-byok'
                ? 'Gemini'
                : 'Lokal DSP'}
            </span>
            <Settings className="w-3.5 h-3.5 xl:hidden" />
          </button>

          <button
            onClick={() => setExportModalOpen(true)}
            title="Render MP4 with FFmpeg or Export Plan JSON"
            className="hidden md:flex studio-btn-primary rounded-[8px] px-3.5 h-9 text-[12px] font-semibold transition items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            {isRendering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {isRendering
                ? `FFmpeg ${Math.round(renderJob.progress * 100)}%`
                : 'Export MP4'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
