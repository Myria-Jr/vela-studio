import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ExportModal } from './components/ExportModal';
import { ManualInspectorPanel } from './components/ManualInspectorPanel';
import { WindowsTitlebar } from './components/desktop/WindowsTitlebar';
import { VelaSettingsModal } from './components/settings/VelaSettingsModal';
import { MediaSheet } from './components/studio/MediaSheet';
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
import { VelaWorkspace } from './components/workspace/VelaWorkspace';
import { useSpecularPointer } from './hooks/useSpecularPointer';
import { setLanguage } from './i18n/useI18n';
import { useEditorStore } from './store/useEditorStore';
import { useVelaSettingsStore } from './store/useVelaSettingsStore';
import { applyMaterialYouTheme } from './utils/materialYouTheme';

export function App() {
  const currentRoute = useEditorStore((s) => s.currentRoute);
  const ambientColors = useEditorStore((s) => s.ambientColors);
  const isManualTimelineOpen = useEditorStore((s) => s.isManualTimelineOpen);
  const activeMobileSheet = useEditorStore((s) => s.activeMobileSheet);
  const setAiSheetOpen = useEditorStore((s) => s.setAiSheetOpen);
  const setActiveMobileSheet = useEditorStore((s) => s.setActiveMobileSheet);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const hydrateFromPersistentStorage = useEditorStore((s) => s.hydrateFromPersistentStorage);

  const velaTheme = useVelaSettingsStore((s) => s.settings.theme);
  const velaLanguage = useVelaSettingsStore((s) => s.settings.language);
  const setWorkspaceMode = useVelaSettingsStore((s) => s.setWorkspaceMode);

  useSpecularPointer();

  // Apply Dark / System / Light theme & DE/EN language cleanly
  useEffect(() => {
    const root = document.documentElement;
    const apply = (isLight: boolean) => {
      root.classList.toggle('light', isLight);
      root.classList.toggle('dark', !isLight);
    };
    if (velaTheme === 'light') {
      apply(true);
      return;
    }
    if (velaTheme === 'dark') {
      apply(false);
      return;
    }
    const mq = window.matchMedia?.('(prefers-color-scheme: light)');
    apply(Boolean(mq?.matches));
    const onChange = (e: MediaQueryListEvent) => apply(e.matches);
    mq?.addEventListener?.('change', onChange);
    return () => mq?.removeEventListener?.('change', onChange);
  }, [velaTheme]);

  useEffect(() => {
    setLanguage(velaLanguage);
  }, [velaLanguage]);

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
        setWorkspaceMode('chat');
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
              className="w-full h-full"
            >
              <VelaWorkspace />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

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

      {/* Walkthrough, Help, Settings, Export, Pricing & Legal Modals */}
      <InteractiveTutorial />
      <HelpShortcutsModal />
      <VelaSettingsModal />
      <ExportModal />
      <PricingModal />
      <LegalModal />
      {currentRoute === 'landing' && <PrivacyNoticeBanner />}
      <TactileCursor />
    </div>
  );
}

export default App;
