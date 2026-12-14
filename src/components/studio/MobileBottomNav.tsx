import React from 'react';
import { Download, FolderOpen, Sliders } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { ApertureIcon, FrameMatchIcon } from '../ui/StudioIcons';

export const MobileBottomNav: React.FC = () => {
  const { lang } = useI18n();
  const activeMobileSheet = useEditorStore((s) => s.activeMobileSheet);
  const setActiveMobileSheet = useEditorStore((s) => s.setActiveMobileSheet);
  const setAiSubMode = useEditorStore((s) => s.setAiSubMode);
  const isManualTimelineOpen = useEditorStore((s) => s.isManualTimelineOpen);
  const setManualTimelineOpen = useEditorStore((s) => s.setManualTimelineOpen);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);

  const items = [
    {
      id: 'ai',
      label: 'Console',
      icon: ApertureIcon,
      active: activeMobileSheet === 'ai',
      onPress: () => {
        setAiSubMode('prompt');
        setActiveMobileSheet(activeMobileSheet === 'ai' ? 'none' : 'ai');
      },
    },
    {
      id: 'clone',
      label: 'Match Cut',
      icon: FrameMatchIcon,
      active: activeMobileSheet === 'clone',
      onPress: () => {
        setAiSubMode('style-dna');
        setActiveMobileSheet(activeMobileSheet === 'clone' ? 'none' : 'clone');
      },
    },
    {
      id: 'media',
      label: lang === 'de' ? 'Medien' : 'Media',
      icon: FolderOpen,
      active: activeMobileSheet === 'media',
      onPress: () => setActiveMobileSheet(activeMobileSheet === 'media' ? 'none' : 'media'),
    },
    {
      id: 'manual',
      label: 'Timeline',
      icon: Sliders,
      active: isManualTimelineOpen,
      onPress: () => {
        setActiveMobileSheet('none');
        setManualTimelineOpen(!isManualTimelineOpen);
      },
    },
    {
      id: 'export',
      label: 'Export',
      icon: Download,
      active: false,
      onPress: () => setExportModalOpen(true),
    },
  ];

  return (
    <nav
      aria-label="Mobile Studio Navigation"
      className="md:hidden liquid-glass rounded-[22px] px-1.5 py-1.5 grid grid-cols-5 gap-1 shrink-0 z-30"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            onClick={item.onPress}
            className={`min-h-[46px] rounded-[16px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition ${
              item.active
                ? 'm3-tonal-pill font-semibold'
                : 'text-white/65 hover:text-white hover:bg-white/5'
            }`}
          >
            <Icon className="w-4 h-4" />
            <span>{item.label}</span>
          </button>
        );
      })}
    </nav>
  );
};
