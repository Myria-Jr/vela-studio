import React, { useState } from 'react';
import {
  Check,
  Film,
  FolderOpen,
  MessageSquare,
  PanelLeftClose,
  Pencil,
  Plus,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useVelaSettingsStore } from '../../store/useVelaSettingsStore';
import { VelaLogo } from '../ui/VelaLogo';

interface WorkspaceSidebarProps {
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  mobileOpen,
  onCloseMobile,
}) => {
  const isSidebarOpen = useVelaSettingsStore((s) => s.isSidebarOpen);
  const setSidebarOpen = useVelaSettingsStore((s) => s.setSidebarOpen);
  const threads = useVelaSettingsStore((s) => s.threads);
  const activeThreadId = useVelaSettingsStore((s) => s.activeThreadId);
  const createNewThread = useVelaSettingsStore((s) => s.createNewThread);
  const selectThread = useVelaSettingsStore((s) => s.selectThread);
  const renameThread = useVelaSettingsStore((s) => s.renameThread);
  const deleteThread = useVelaSettingsStore((s) => s.deleteThread);
  const openSettings = useVelaSettingsStore((s) => s.openSettings);
  const memoriesCount = useVelaSettingsStore((s) => s.memories.filter((m) => m.enabled).length);
  const workspaceMode = useVelaSettingsStore((s) => s.workspaceMode);
  const setWorkspaceMode = useVelaSettingsStore((s) => s.setWorkspaceMode);

  const savedProjects = useEditorStore((s) => s.savedProjects);
  const currentProjectId = useEditorStore((s) => s.currentProjectId);
  const openSavedProject = useEditorStore((s) => s.openSavedProject);
  const setRoute = useEditorStore((s) => s.setRoute);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const sidebarContent = (
    <div className="h-full flex flex-col liquid-glass-surface rounded-[16px] overflow-hidden select-none">
      {/* Top Brand + New Chat */}
      <div className="p-3 border-b border-white/[0.08] space-y-2.5 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setRoute('landing')}
            className="flex items-center gap-2.5 min-w-0 text-left group"
          >
            <VelaLogo className="w-7 h-7" />
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-white tracking-tight truncate">
                Vela Studio
              </div>
              <div className="font-mono text-[9.5px] text-sky-300/90 truncate">
                ONNX · Browser-KI
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSidebarOpen(false);
              onCloseMobile();
            }}
            title="Sidebar einklappen"
            aria-label="Sidebar einklappen"
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1AA] hover:text-white shrink-0"
          >
            {mobileOpen ? (
              <X className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            createNewThread();
            onCloseMobile();
          }}
          className="w-full h-9 rounded-[10px] studio-btn-primary text-[12.5px] font-semibold flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>Neuer Chat</span>
        </button>

        {/* View Switcher */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-[10px] bg-black/45 border border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('chat');
              onCloseMobile();
            }}
            className={`h-7 rounded-[7px] text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition ${
              workspaceMode === 'chat'
                ? 'bg-white/15 text-white font-semibold'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            <MessageSquare className="w-3.5 h-3.5" />
            <span>KI-Chat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setWorkspaceMode('stage');
              onCloseMobile();
            }}
            className={`h-7 rounded-[7px] text-[11.5px] font-medium flex items-center justify-center gap-1.5 transition ${
              workspaceMode === 'stage'
                ? 'bg-white/15 text-white font-semibold'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            <Film className="w-3.5 h-3.5" />
            <span>Video-Stage</span>
          </button>
        </div>
      </div>

      {/* Scrollable Chat History & Quick Video Projects */}
      <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-4">
        {/* Chat Threads */}
        <div className="space-y-1">
          <div className="px-2 py-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#71717A]">
            Chat-Verlauf
          </div>
          {threads.map((th) => {
            const active = th.id === activeThreadId;
            return (
              <div
                key={th.id}
                className={`group rounded-[9px] px-2.5 py-2 flex items-center justify-between gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-white/[0.10] border border-white/[0.16] text-white'
                    : 'border border-transparent text-[#A1A1AA] hover:bg-white/[0.05] hover:text-white'
                }`}
                onClick={() => {
                  if (editingId !== th.id) {
                    selectThread(th.id);
                    onCloseMobile();
                  }
                }}
              >
                {editingId === th.id ? (
                  <div
                    className="flex-1 flex items-center gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      autoFocus
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          renameThread(th.id, editTitle);
                          setEditingId(null);
                        }
                      }}
                      className="flex-1 min-w-0 h-6 rounded bg-black border border-white/30 px-1.5 text-[11.5px] text-white outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        renameThread(th.id, editTitle);
                        setEditingId(null);
                      }}
                      className="p-1 text-emerald-300"
                    >
                      <Check className="w-3 h-3" />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="text-[12px] truncate flex-1 min-w-0">{th.title}</span>
                    <div
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        aria-label="Chat umbenennen"
                        onClick={() => {
                          setEditingId(th.id);
                          setEditTitle(th.title);
                        }}
                        className="p-1 rounded hover:bg-white/10 text-[#A1A1AA] hover:text-white"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        aria-label="Chat löschen"
                        onClick={() => deleteThread(th.id)}
                        className="p-1 rounded hover:bg-white/10 text-[#A1A1AA] hover:text-rose-300"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>

        {/* Quick Video Projects */}
        <div className="space-y-1">
          <div className="px-2 py-1 flex items-center justify-between">
            <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-[#71717A]">
              Video-Projekte
            </span>
            <button
              type="button"
              onClick={() => setRoute('hub')}
              className="font-mono text-[9.5px] text-sky-300 hover:underline"
            >
              Alle
            </button>
          </div>
          {savedProjects.slice(0, 4).map((proj) => (
            <button
              key={proj.id}
              type="button"
              onClick={() => {
                openSavedProject(proj.id);
                setWorkspaceMode('stage');
                onCloseMobile();
              }}
              className={`w-full rounded-[9px] px-2.5 py-2 flex items-center gap-2 text-left transition ${
                proj.id === currentProjectId
                  ? 'bg-white/[0.06] text-white border border-white/[0.10]'
                  : 'text-[#A1A1AA] hover:bg-white/[0.04] hover:text-white border border-transparent'
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-sky-300/80" />
              <div className="min-w-0 flex-1">
                <div className="text-[11.5px] font-medium truncate">{proj.name}</div>
                <div className="font-mono text-[9.5px] text-[#71717A]">
                  {proj.aspectRatio} · {proj.durationSec.toFixed(0)}s
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Settings Entry */}
      <div className="p-2.5 border-t border-white/[0.08] shrink-0">
        <button
          type="button"
          onClick={() => {
            openSettings('general');
            onCloseMobile();
          }}
          className="w-full rounded-[10px] px-3 py-2.5 vercel-btn-secondary flex items-center justify-between gap-2 text-[12px] font-medium"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Settings className="w-4 h-4 shrink-0" />
            <span className="truncate">Einstellungen</span>
          </span>
          <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-white/[0.08] text-[#A1A1AA] shrink-0">
            {memoriesCount} Mem
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop collapsible sidebar */}
      {isSidebarOpen && (
        <aside className="hidden lg:block w-[264px] h-full shrink-0">
          {sidebarContent}
        </aside>
      )}

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm lg:hidden flex"
          onClick={onCloseMobile}
        >
          <div className="w-[280px] max-w-[85vw] h-full p-2.5" onClick={(e) => e.stopPropagation()}>
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
