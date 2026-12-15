import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Download,
  Film,
  Menu,
  MessageSquare,
  PanelLeftOpen,
  Settings,
  Sliders,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useVelaSettingsStore } from '../../store/useVelaSettingsStore';
import { MultiTrackTimeline } from '../MultiTrackTimeline';
import { PureAiStage } from '../studio/PureAiStage';
import { VelaLogo } from '../ui/VelaLogo';
import { FloatingChatComposer } from './FloatingChatComposer';
import { VelaChatStage } from './VelaChatStage';
import { WorkspaceSidebar } from './WorkspaceSidebar';

export const VelaWorkspace: React.FC = () => {
  const isSidebarOpen = useVelaSettingsStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useVelaSettingsStore((s) => s.setSidebarOpen);
  const workspaceMode = useVelaSettingsStore((s) => s.workspaceMode);
  const setWorkspaceMode = useVelaSettingsStore((s) => s.setWorkspaceMode);
  const openSettings = useVelaSettingsStore((s) => s.openSettings);
  const engineStatus = useVelaSettingsStore((s) => s.engineStatus);

  const projectName = useEditorStore((s) => s.projectName);
  const isManualTimelineOpen = useEditorStore((s) => s.isManualTimelineOpen);
  const setManualTimelineOpen = useEditorStore((s) => s.setManualTimelineOpen);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);
  const activeCutPlan = useEditorStore((s) => s.activeCutPlan);

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  return (
    <div className="w-full h-full flex items-stretch gap-2.5 sm:gap-3 p-2 sm:p-3 overflow-hidden stripe-mesh-bg">
      {/* Collapsible Left ChatGPT Sidebar */}
      <WorkspaceSidebar
        mobileOpen={mobileDrawerOpen}
        onCloseMobile={() => setMobileDrawerOpen(false)}
      />

      {/* Center Main Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-2.5 overflow-hidden">
        {/* Top Liquid Glass Workspace Header */}
        <header className="h-12 px-3 rounded-[14px] liquid-glass-surface flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              aria-label="Menü öffnen"
              className="lg:hidden w-9 h-9 rounded-[9px] vercel-btn-secondary flex items-center justify-center shrink-0"
            >
              <Menu className="w-4 h-4" />
            </button>

            {!isSidebarOpen && (
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Sidebar öffnen"
                className="hidden lg:flex w-9 h-9 rounded-[9px] vercel-btn-secondary items-center justify-center shrink-0"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div className="flex items-center gap-2 min-w-0">
              <VelaLogo className="w-5 h-5" />
              <span className="text-[13px] font-semibold text-white truncate max-w-[150px] sm:max-w-[240px]">
                {projectName}
              </span>
            </div>

            <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.05] border border-white/[0.10] font-mono text-[10px] text-[#A1A1AA] shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400" />
              <span>
                {engineStatus.webgpuAvailable ? 'WebGPU + WASM' : 'WASM ONNX'} ·{' '}
                {activeCutPlan ? `${activeCutPlan.keepSegments.length} Schnitte` : 'Lokal bereit'}
              </span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Switch Chat vs Video Stage */}
            <div className="rounded-[9px] bg-black/50 border border-white/[0.10] p-0.5 flex items-center">
              <button
                type="button"
                onClick={() => setWorkspaceMode('chat')}
                className={`h-7 px-2.5 rounded-[7px] text-[11.5px] font-medium inline-flex items-center gap-1.5 transition ${
                  workspaceMode === 'chat'
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setWorkspaceMode('stage')}
                className={`h-7 px-2.5 rounded-[7px] text-[11.5px] font-medium inline-flex items-center gap-1.5 transition ${
                  workspaceMode === 'stage'
                    ? 'bg-white text-black font-semibold'
                    : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Stage</span>
              </button>
            </div>

            {workspaceMode === 'stage' && (
              <button
                type="button"
                onClick={() => setManualTimelineOpen(!isManualTimelineOpen)}
                className={`h-8 px-2.5 rounded-[9px] text-[11.5px] font-medium border inline-flex items-center gap-1.5 transition ${
                  isManualTimelineOpen
                    ? 'bg-white/15 border-white/30 text-white'
                    : 'vercel-btn-secondary'
                }`}
              >
                <Sliders className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Timeline</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              className="h-8 px-3 rounded-[9px] studio-btn-primary text-[11.5px] font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Export</span>
            </button>

            <button
              type="button"
              onClick={() => openSettings('general')}
              aria-label="Einstellungen öffnen"
              className="w-8 h-8 rounded-[9px] vercel-btn-secondary flex items-center justify-center"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Main Workspace Stage */}
        {workspaceMode === 'chat' ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-[16px] liquid-glass-surface">
            <VelaChatStage />
            <FloatingChatComposer />
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
            <div className="flex-1 min-h-0 flex items-stretch gap-2.5 overflow-hidden">
              <PureAiStage />
            </div>

            <AnimatePresence>
              {isManualTimelineOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                  className="overflow-hidden shrink-0"
                >
                  <MultiTrackTimeline />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  );
};
