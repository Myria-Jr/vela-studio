import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ApiSettingsModal } from './components/ApiSettingsModal';
import { ExportModal } from './components/ExportModal';
import { ManualInspectorPanel } from './components/ManualInspectorPanel';
import { MultiTrackTimeline } from './components/MultiTrackTimeline';
import { WindowsTitlebar } from './components/desktop/WindowsTitlebar';
import { MediaSheet } from './components/studio/MediaSheet';
import { MobileBottomNav } from './components/studio/MobileBottomNav';
import { PureAiStage } from './components/studio/PureAiStage';
import { StudioDirectorSheet } from './components/studio/StudioDirectorSheet';
import { StudioHeader } from './components/studio/StudioHeader';
import { HelpShortcutsModal } from './components/tutorial/HelpShortcutsModal';
import { InteractiveTutorial } from './components/tutorial/InteractiveTutorial';
import { PrivacyNoticeBanner } from './components/ui/PrivacyNoticeBanner';
import { TactileCursor } from './components/ui/TactileCursor';
import { AccountSettingsView } from './components/views/AccountSettingsView';
import { AuthView } from './components/views/AuthView';
import { LandingView } from './components/views/LandingView';
import { LegalModal } from './components/views/LegalModal';
import { PricingModal } from './components/views/PricingModal';
import { ProjectHubView } from './components/views/ProjectHubView';
import { useSpecularPointer } from './hooks/useSpecularPointer';
import { useEditorStore } from './store/useEditorStore';
import { applyMaterialYouTheme } from './utils/materialYouTheme';

export function App() {
  const currentRoute = useEditorStore((s) => s.currentRoute);
  const ambientColors = useEditorStore((s) => s.ambientColors);
  const isManualTimelineOpen = useEditorStore((s) => s.isManualTimelineOpen);
  const isAiSheetOpen = useEditorStore((s) => s.isAiSheetOpen);
  const activeMobileSheet = useEditorStore((s) => s.activeMobileSheet);
  const setAiSheetOpen = useEditorStore((s) => s.setAiSheetOpen);
  const setActiveMobileSheet = useEditorStore((s) => s.setActiveMobileSheet);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const hydrateFromPersistentStorage = useEditorStore((s) => s.hydrateFromPersistentStorage);

  useSpecularPointer();

  // Hydrate persistent library, saved creator styles, and media blobs on launch
  useEffect(() => {
    hydrateFromPersistentStorage();
  }, [hydrateFromPersistentStorage]);

  // Sync understated monochrome/stone CSS tokens with active video luminance
  useEffect(() => {
    applyMaterialYouTheme(ambientColors);
  }, [ambientColors]);

  // Global keyboard shortcuts when in Studio or Help (?)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);
      if (isTyping) return;

      const state = useEditorStore.getState();

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        state.setHelpModalOpen(!state.isHelpModalOpen);
        return;
      }

      if (state.currentRoute !== 'studio') return;

      if (e.code === 'Space') {
        e.preventDefault();
        state.togglePlayback();
      } else if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        state.redo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        state.undo();
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        if (state.selectedClipId) state.duplicateClip(state.selectedClipId);
      } else if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        state.splitSelectedAtPlayhead();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedClipId && state.isManualTimelineOpen) {
          e.preventDefault();
          state.deleteClip(state.selectedClipId);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        state.stepFrame(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        state.stepFrame(1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleGlobalDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (e.dataTransfer.files?.length) {
      await addChatAttachments(e.dataTransfer.files);
      if (currentRoute === 'studio') {
        setAiSheetOpen(true);
      }
    }
  };

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleGlobalDrop}
      className="obsidian-canvas w-full h-[100dvh] flex flex-col overflow-hidden select-none"
    >
      {/* Translucent Custom Windows Titlebar (Hidden Automatically in Browser) */}
      <WindowsTitlebar />

      <div className="flex-1 min-h-0 min-w-0 relative overflow-hidden">
        <AnimatePresence mode="wait">
          {currentRoute === 'landing' && (
            <motion.div
              key="route-landing"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full"
            >
              <LandingView />
            </motion.div>
          )}

          {currentRoute === 'auth' && (
            <motion.div
              key="route-auth"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="w-full h-full"
            >
              <AuthView />
            </motion.div>
          )}

          {currentRoute === 'hub' && (
            <motion.div
              key="route-hub"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="w-full h-full"
            >
              <ProjectHubView />
            </motion.div>
          )}

          {currentRoute === 'account' && (
            <motion.div
              key="route-account"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="w-full h-full"
            >
              <AccountSettingsView />
            </motion.div>
          )}

          {currentRoute === 'studio' && (
            <motion.div
              key="route-studio"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="w-full h-full grid grid-rows-[auto_minmax(0,1fr)_auto] p-2.5 sm:p-3.5 gap-2.5 sm:gap-3 overflow-hidden"
            >
              {/* Row 1: Collision-Free Header */}
              <StudioHeader />

              {/* Row 2: Uncropped Cinema Stage + Optional Desktop Studio Director Side Sheet */}
              <main className="min-h-0 min-w-0 flex items-stretch gap-3 overflow-hidden">
                <PureAiStage />

                <AnimatePresence>
                  {isAiSheetOpen && (
                    <div className="hidden lg:flex h-full min-h-0">
                      <StudioDirectorSheet
                        variant="desktop-side"
                        onClose={() => setAiSheetOpen(false)}
                      />
                    </div>
                  )}
                </AnimatePresence>
              </main>

              {/* Row 3: Optional Fine-Tune Timeline + Mobile Bottom Nav */}
              <div className="flex flex-col gap-2 shrink-0 min-w-0">
                <AnimatePresence>
                  {isManualTimelineOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="overflow-hidden"
                    >
                      <MultiTrackTimeline />
                    </motion.div>
                  )}
                </AnimatePresence>

                <MobileBottomNav />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile & Tablet Draggable Bottom Sheet for Studio Director */}
      <AnimatePresence>
        {(activeMobileSheet === 'ai' || activeMobileSheet === 'clone') && (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm lg:hidden">
            <div className="absolute inset-0" onClick={() => setActiveMobileSheet('none')} />
            <StudioDirectorSheet
              variant="mobile-sheet"
              onClose={() => setActiveMobileSheet('none')}
            />
          </div>
        )}
      </AnimatePresence>

      {/* Media Library Sheet */}
      <AnimatePresence>
        {activeMobileSheet === 'media' && (
          <MediaSheet onClose={() => setActiveMobileSheet('none')} />
        )}
      </AnimatePresence>

      {/* Clip Inspector Sheet */}
      <AnimatePresence>
        {activeMobileSheet === 'inspector' && (
          <ManualInspectorPanel onClose={() => setActiveMobileSheet('none')} />
        )}
      </AnimatePresence>

      {/* Walkthrough, Help, Engine, Export, Pricing & Legal Modals */}
      <InteractiveTutorial />
      <HelpShortcutsModal />
      <ApiSettingsModal />
      <ExportModal />
      <PricingModal />
      <LegalModal />
      {currentRoute === 'landing' && <PrivacyNoticeBanner />}
      <TactileCursor />
    </div>
  );
}

export default App;
