import React, { useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { VelaLogo } from '../ui/StudioIcons';

export const WindowsTitlebar: React.FC = () => {
  const isDesktop = typeof window !== 'undefined' && Boolean(window.velaDesktop?.isDesktop);
  const projectName = useEditorStore((s) => s.projectName);
  const currentRoute = useEditorStore((s) => s.currentRoute);
  const saveStatus = useEditorStore((s) => s.saveStatus);

  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!isDesktop || !window.velaDesktop) return;
    window.velaDesktop.isMaximized().then(setMaximized).catch(() => {});
    return window.velaDesktop.onMaximizedChange((m) => setMaximized(m));
  }, [isDesktop]);

  if (!isDesktop) return null;

  return (
    <div
      style={{ WebkitAppRegion: 'drag' } as React.CSSProperties}
      className="h-[34px] w-full bg-[#09090B]/90 backdrop-blur-2xl border-b border-white/[0.08] px-3 flex items-center justify-between gap-3 shrink-0 z-50 select-none"
    >
      <div className="flex items-center gap-2 min-w-0">
        <div className="w-5 h-5 rounded-md bg-white/[0.08] border border-white/[0.14] flex items-center justify-center text-[#F5F5F7] shrink-0">
          <VelaLogo className="w-3.5 h-3.5" />
        </div>
        <span className="text-[11.5px] font-semibold tracking-tight text-[#F5F5F7] whitespace-nowrap">
          Vela Studio
        </span>
        {currentRoute === 'studio' && (
          <>
            <span className="text-white/20 text-[11px]">/</span>
            <span className="text-[11.5px] text-[#A8A5A0] truncate max-w-[200px]">
              {projectName}
            </span>
            <span className="px-2 py-0.5 rounded-full bg-white/[0.06] text-[10px] text-[#D6D3CD] whitespace-nowrap">
              {saveStatus === 'saving' ? 'Saving…' : 'Saved'}
            </span>
          </>
        )}
      </div>

      <div
        style={{ WebkitAppRegion: 'no-drag' } as React.CSSProperties}
        className="flex items-center h-full shrink-0"
      >
        <button
          onClick={() => window.velaDesktop?.minimize()}
          aria-label="Minimize window"
          className="w-10 h-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/[0.08] transition"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={() => window.velaDesktop?.toggleMaximize()}
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          className="w-10 h-full flex items-center justify-center text-white/65 hover:text-white hover:bg-white/[0.08] transition"
        >
          {maximized ? <Copy className="w-3 h-3" /> : <Square className="w-3 h-3" />}
        </button>
        <button
          onClick={() => window.velaDesktop?.close()}
          aria-label="Close window"
          className="w-10 h-full flex items-center justify-center text-white/70 hover:text-white hover:bg-[#E81123] transition"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
