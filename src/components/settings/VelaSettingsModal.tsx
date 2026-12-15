import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Brain,
  Check,
  Cpu,
  Download,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import {
  useVelaSettingsStore,
  type VelaSettingsTab,
  type VelaThemeMode,
} from '../../store/useVelaSettingsStore';
import { useEditorStore } from '../../store/useEditorStore';
import { VelaLogo } from '../ui/VelaLogo';

const HIGHLIGHT_SWATCHES = ['#38BDF8', '#FDE047', '#34D399', '#F472B6', '#FB923C', '#FFFFFF'];

const TABS: Array<{
  id: VelaSettingsTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'general', label: 'Allgemein', icon: Sliders },
  { id: 'personalization', label: 'Personalisierung', icon: UserCog },
  { id: 'memory', label: 'Gedächtnis', icon: Brain },
  { id: 'privacy', label: 'Datenschutz & Daten', icon: Shield },
  { id: 'engine', label: 'Eigene KI-Engine', icon: Cpu },
];

export const VelaSettingsModal: React.FC = () => {
  const isOpen = useVelaSettingsStore((s) => s.isSettingsOpen);
  const closeSettings = useVelaSettingsStore((s) => s.closeSettings);
  const activeTab = useVelaSettingsStore((s) => s.settingsTab);
  const setSettingsTab = useVelaSettingsStore((s) => s.setSettingsTab);

  const settings = useVelaSettingsStore((s) => s.settings);
  const updateSettings = useVelaSettingsStore((s) => s.updateSettings);
  const memories = useVelaSettingsStore((s) => s.memories);
  const addMemory = useVelaSettingsStore((s) => s.addMemory);
  const updateMemory = useVelaSettingsStore((s) => s.updateMemory);
  const toggleMemory = useVelaSettingsStore((s) => s.toggleMemory);
  const deleteMemory = useVelaSettingsStore((s) => s.deleteMemory);
  const clearAllMemories = useVelaSettingsStore((s) => s.clearAllMemories);
  const clearAllThreads = useVelaSettingsStore((s) => s.clearAllThreads);
  const clearLocalModelCache = useVelaSettingsStore((s) => s.clearLocalModelCache);
  const reloadHuggingFaceModels = useVelaSettingsStore((s) => s.reloadHuggingFaceModels);
  const exportAllDataAsJson = useVelaSettingsStore((s) => s.exportAllDataAsJson);
  const engineStatus = useVelaSettingsStore((s) => s.engineStatus);
  const activeModelProgress = useVelaSettingsStore((s) => s.activeModelProgress);
  const syncWorkerStatus = useVelaSettingsStore((s) => s.syncWorkerStatus);

  const setAspectRatio = useEditorStore((s) => s.setAspectRatio);

  const [newMemoryInput, setNewMemoryInput] = useState('');
  const [editingMemoryId, setEditingMemoryId] = useState<string | null>(null);
  const [editingMemoryText, setEditingMemoryText] = useState('');
  const [reloadingModels, setReloadingModels] = useState(false);
  const [engineFeedback, setEngineFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [dataConfirmMsg, setDataConfirmMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      syncWorkerStatus();
      setEngineFeedback(null);
      setDataConfirmMsg(null);
    }
  }, [isOpen, syncWorkerStatus]);

  if (!isOpen) return null;

  const handleAddMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryInput.trim()) return;
    addMemory(newMemoryInput.trim(), 'manual');
    setNewMemoryInput('');
  };

  const handleExportJson = () => {
    const json = exportAllDataAsJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vela-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setDataConfirmMsg('Alle Einstellungen, Erinnerungen und Chats als JSON exportiert.');
  };

  const handleReloadModels = async () => {
    setReloadingModels(true);
    setEngineFeedback(null);
    const res = await reloadHuggingFaceModels();
    setEngineFeedback({ ok: res.ok, msg: res.message });
    setReloadingModels(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5"
      onClick={closeSettings}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.965, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97 }}
        transition={{ type: 'spring', stiffness: 420, damping: 34 }}
        onClick={(e) => e.stopPropagation()}
        className="liquid-glass-elevated w-full max-w-3xl max-h-[90dvh] rounded-[20px] flex flex-col md:flex-row overflow-hidden border border-white/[0.14]"
      >
        {/* Left Settings Sidebar */}
        <aside className="md:w-[225px] shrink-0 border-b md:border-b-0 md:border-r border-white/[0.08] bg-black/40 p-3 sm:p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <VelaLogo className="w-6 h-6" />
              <div className="min-w-0">
                <h2 className="text-[14px] font-semibold text-white truncate">Einstellungen</h2>
                <p className="font-mono text-[10px] text-[#888888] truncate">Vela Studio</p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeSettings}
              aria-label="Einstellungen schließen"
              className="md:hidden w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav className="flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSettingsTab(tab.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-[10px] text-[12.5px] font-medium whitespace-nowrap transition text-left shrink-0 ${
                    active
                      ? 'bg-white text-black font-semibold shadow-sm'
                      : 'text-[#A1A1AA] hover:text-white hover:bg-white/[0.06]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{tab.label}</span>
                  {tab.id === 'memory' && memories.length > 0 && (
                    <span
                      className={`ml-auto font-mono text-[10px] px-1.5 py-0.2 rounded-full ${
                        active ? 'bg-black/15 text-black' : 'bg-white/10 text-zinc-300'
                      }`}
                    >
                      {memories.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Scrollable Content */}
        <div className="flex-1 min-w-0 flex flex-col min-h-0">
          <div className="hidden md:flex items-center justify-between px-6 py-4 border-b border-white/[0.08] shrink-0">
            <div>
              <h3 className="text-[15px] font-semibold text-white">
                {TABS.find((t) => t.id === activeTab)?.label}
              </h3>
              <p className="text-[11.5px] text-[#888888]">
                Änderungen werden sofort persistent im Browser gespeichert.
              </p>
            </div>
            <button
              type="button"
              onClick={closeSettings}
              aria-label="Einstellungen schließen"
              className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
            {/* TAB 1: ALLGEMEIN */}
            {activeTab === 'general' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                    <label className="text-[12px] font-medium text-white block">Sprache</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['de', 'en'] as const).map((langOpt) => (
                        <button
                          key={langOpt}
                          type="button"
                          onClick={() => updateSettings({ language: langOpt })}
                          className={`h-9 rounded-[8px] text-[12px] font-medium border transition ${
                            settings.language === langOpt
                              ? 'bg-white text-black border-white font-semibold'
                              : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {langOpt === 'de' ? 'Deutsch' : 'English'}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                    <label className="text-[12px] font-medium text-white block">Erscheinungsbild</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'dark', label: 'Dark' },
                          { id: 'system', label: 'System' },
                          { id: 'light', label: 'Light' },
                        ] as Array<{ id: VelaThemeMode; label: string }>
                      ).map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => updateSettings({ theme: th.id })}
                          className={`h-9 rounded-[8px] text-[11.5px] font-medium border transition ${
                            settings.theme === th.id
                              ? 'bg-white text-black border-white font-semibold'
                              : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {th.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                  <label className="text-[12px] font-medium text-white block">
                    Enter-Verhalten im Chat
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateSettings({ enterBehavior: 'enter-send' })}
                      className={`px-3 py-2.5 rounded-[9px] border text-left transition ${
                        settings.enterBehavior === 'enter-send'
                          ? 'bg-white text-black border-white'
                          : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      <div className="text-[12px] font-semibold">Enter = Senden</div>
                      <div className="text-[10.5px] opacity-75">Shift + Enter für Zeilenumbruch</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ enterBehavior: 'ctrl-enter-send' })}
                      className={`px-3 py-2.5 rounded-[9px] border text-left transition ${
                        settings.enterBehavior === 'ctrl-enter-send'
                          ? 'bg-white text-black border-white'
                          : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      <div className="text-[12px] font-semibold">Strg/Cmd + Enter = Senden</div>
                      <div className="text-[10.5px] opacity-75">Enter fügt neue Zeile ein</div>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                    <label className="text-[12px] font-medium text-white block">
                      Standard Export-Auflösung
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['720p', '1080p'] as const).map((res) => (
                        <button
                          key={res}
                          type="button"
                          onClick={() => updateSettings({ defaultExportResolution: res })}
                          className={`h-9 rounded-[8px] font-mono text-[12px] border transition ${
                            settings.defaultExportResolution === res
                              ? 'bg-white text-black border-white font-semibold'
                              : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {res}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                    <label className="text-[12px] font-medium text-white block">
                      Standard-Format
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(['16:9', '9:16'] as const).map((asp) => (
                        <button
                          key={asp}
                          type="button"
                          onClick={() => {
                            updateSettings({ defaultExportAspect: asp });
                            setAspectRatio(asp);
                          }}
                          className={`h-9 rounded-[8px] font-mono text-[12px] border transition ${
                            settings.defaultExportAspect === asp
                              ? 'bg-white text-black border-white font-semibold'
                              : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                          }`}
                        >
                          {asp === '9:16' ? '9:16 Hoch' : '16:9 Quer'}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: PERSONALISIERUNG & MERKMALE */}
            {activeTab === 'personalization' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-white block">
                    Über mich / Merkmale (wird an myriaaa/vela-ai-chat-v1 übergeben)
                  </label>
                  <textarea
                    rows={3}
                    value={settings.aboutMe}
                    onChange={(e) => updateSettings({ aboutMe: e.target.value })}
                    placeholder="z.B. Ich erstelle Gaming- & Tech-Videos auf Deutsch, spreche schnell und mag dynamische Zoom-Cuts..."
                    className="w-full rounded-[10px] bg-black/60 border border-white/[0.14] focus:border-white/45 px-3 py-2.5 text-[12.5px] text-white outline-none resize-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-[12px] font-medium text-white block">
                    Benutzerdefinierte Anweisungen (System-Prompt)
                  </label>
                  <textarea
                    rows={3}
                    value={settings.customInstructions}
                    onChange={(e) => updateSettings({ customInstructions: e.target.value })}
                    placeholder="z.B. Schlage immer knackige TikTok-Hooks vor und halte Erklärungen kurz."
                    className="w-full rounded-[10px] bg-black/60 border border-white/[0.14] focus:border-white/45 px-3 py-2.5 text-[12.5px] text-white outline-none resize-none"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                    <label className="text-[12px] font-medium text-white block">Antwortstil</label>
                    <select
                      value={settings.responseStyle}
                      onChange={(e) =>
                        updateSettings({
                          responseStyle: e.target.value as 'concise' | 'casual' | 'pro-cutter',
                        })
                      }
                      className="w-full h-9 rounded-[8px] bg-black/70 border border-white/[0.14] px-2.5 text-[12px] text-white outline-none"
                    >
                      <option value="concise">Knapp &amp; direkt</option>
                      <option value="casual">Locker &amp; natürlich</option>
                      <option value="pro-cutter">Profi-Cutter &amp; Regisseur</option>
                    </select>
                  </div>

                  <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2">
                    <label className="text-[12px] font-medium text-white block">
                      Standard-Schnittprofil
                    </label>
                    <select
                      value={settings.defaultCutProfile}
                      onChange={(e) =>
                        updateSettings({
                          defaultCutProfile: e.target.value as
                            | 'tiktok-viral'
                            | 'gaming-leaker'
                            | 'fast-shorts'
                            | 'clean-vlog',
                        })
                      }
                      className="w-full h-9 rounded-[8px] bg-black/70 border border-white/[0.14] px-2.5 text-[12px] text-white outline-none"
                    >
                      <option value="tiktok-viral">TikTok Viral Commentary</option>
                      <option value="gaming-leaker">Gaming &amp; Leaker News</option>
                      <option value="fast-shorts">Fast-Cut Viral Shorts</option>
                      <option value="clean-vlog">Clean Creator Vlog</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.09] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[12px] font-medium text-white">
                      Untertitel Highlight-Farbe (ASS Karaoke-Pop)
                    </label>
                    <span className="font-mono text-[11px] text-[#A1A1AA]">
                      {settings.captionHighlightColor}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {HIGHLIGHT_SWATCHES.map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => updateSettings({ captionHighlightColor: hex })}
                        aria-label={`Highlight ${hex}`}
                        className={`w-7 h-7 rounded-full border-2 transition ${
                          settings.captionHighlightColor.toUpperCase() === hex.toUpperCase()
                            ? 'border-white scale-110'
                            : 'border-white/20 hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={settings.captionHighlightColor}
                      onChange={(e) => updateSettings({ captionHighlightColor: e.target.value })}
                      aria-label="Benutzerdefinierte Untertitel-Farbe"
                      className="w-8 h-7 rounded cursor-pointer bg-transparent border border-white/20"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: GEDÄCHTNIS (GEHIRN) */}
            {activeTab === 'memory' && (
              <div className="space-y-4">
                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.10] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-semibold text-white">
                      Langzeit-Gedächtnis aktivieren
                    </div>
                    <div className="text-[11.5px] text-[#888888]">
                      Erlaubt <code className="text-sky-300">myriaaa/vela-ai-chat-v1</code>{' '}
                      Erinnerungen via <code className="text-zinc-300">[SAVE_MEMORY: …]</code>{' '}
                      dauerhaft zu merken.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ memoryEnabled: !settings.memoryEnabled })}
                    className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${
                      settings.memoryEnabled ? 'bg-sky-500' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                        settings.memoryEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                <form onSubmit={handleAddMemory} className="flex items-center gap-2">
                  <input
                    value={newMemoryInput}
                    onChange={(e) => setNewMemoryInput(e.target.value)}
                    placeholder="Neue Erinnerung manuell hinzufügen…"
                    className="flex-1 h-9 rounded-[9px] bg-black/60 border border-white/[0.14] px-3 text-[12.5px] text-white outline-none focus:border-white/40"
                  />
                  <button
                    type="submit"
                    className="studio-btn-primary h-9 px-3.5 rounded-[9px] text-[12px] font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Speichern</span>
                  </button>
                </form>

                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10.5px] text-[#888888]">
                    {memories.length} GESPEICHERTE ERINNERUNGEN
                  </span>
                  {memories.length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllMemories}
                      className="text-[11px] text-rose-300 hover:text-rose-200 inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Alles leeren</span>
                    </button>
                  )}
                </div>

                <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                  {memories.length === 0 ? (
                    <div className="rounded-[12px] border border-dashed border-white/[0.12] p-5 text-center text-[12px] text-[#71717A]">
                      Noch keine Erinnerungen gespeichert. Schreibe im Chat z.B. etwas über deinen
                      Stil oder füge hier direkt einen Punkt hinzu.
                    </div>
                  ) : (
                    memories.map((mem) => (
                      <div
                        key={mem.id}
                        className="rounded-[10px] bg-white/[0.03] border border-white/[0.09] px-3 py-2.5 flex items-start justify-between gap-2.5"
                      >
                        {editingMemoryId === mem.id ? (
                          <div className="flex-1 flex items-center gap-2">
                            <input
                              value={editingMemoryText}
                              onChange={(e) => setEditingMemoryText(e.target.value)}
                              className="flex-1 h-8 rounded-[7px] bg-black border border-white/25 px-2.5 text-[12px] text-white outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                updateMemory(mem.id, editingMemoryText);
                                setEditingMemoryId(null);
                              }}
                              className="h-8 px-2.5 rounded-[7px] bg-white text-black text-[11px] font-semibold"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <>
                            <div
                              onClick={() => {
                                setEditingMemoryId(mem.id);
                                setEditingMemoryText(mem.content);
                              }}
                              className="flex-1 min-w-0 cursor-pointer"
                            >
                              <p
                                className={`text-[12.5px] leading-snug ${
                                  mem.enabled ? 'text-white' : 'text-[#666666] line-through'
                                }`}
                              >
                                {mem.content}
                              </p>
                              <span className="font-mono text-[9.5px] text-[#71717A]">
                                {mem.source === 'ai' ? 'Von Vela gemerkt' : 'Manuell'} ·{' '}
                                {new Date(mem.updatedAt).toLocaleDateString()}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleMemory(mem.id)}
                                className={`px-2 py-1 rounded-[6px] font-mono text-[10px] border ${
                                  mem.enabled
                                    ? 'border-sky-400/40 bg-sky-500/15 text-sky-200'
                                    : 'border-white/15 bg-white/5 text-[#888888]'
                                }`}
                              >
                                {mem.enabled ? 'Aktiv' : 'Aus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteMemory(mem.id)}
                                aria-label="Erinnerung löschen"
                                className="p-1.5 rounded-[6px] text-[#888888] hover:text-rose-300"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: DATENSCHUTZ & DATEN */}
            {activeTab === 'privacy' && (
              <div className="space-y-4">
                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.10] p-4 space-y-2 text-[12px] text-[#D4D4D8] leading-relaxed">
                  <div className="font-semibold text-white">
                    Transparenz: Was läuft lokal vs. im Web?
                  </div>
                  <ul className="space-y-1 text-[#A1A1AA] list-disc pl-4">
                    <li>
                      <strong className="text-white">100 % Lokal im Browser:</strong>{' '}
                      <code>myriaaa/vela-ai-chat-v1</code>, <code>myriaaa/vela-ai-v5</code>,{' '}
                      <code>Whisper ONNX</code>, Memory, Einstellungen &amp; FFmpeg.wasm-Export
                      rechnen ausschließlich auf deinem Gerät. Keine fremden Chat-APIs.
                    </li>
                    <li>
                      <strong className="text-white">Optionale Web-Tools:</strong>{' '}
                      <code>/api/search</code> fragt nur Wikipedia &amp; DuckDuckGo an, wenn du die
                      Web-Suche aktivierst. <code>/api/broll</code> erzeugt/lädt B-Roll-Bilder.
                    </li>
                  </ul>
                </div>

                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.10] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[12.5px] font-medium text-white">
                      Chat-Verlauf lokal speichern
                    </div>
                    <div className="text-[11px] text-[#888888]">
                      Speichert Unterhaltungen im Browser (localStorage).
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateSettings({ saveChatHistory: !settings.saveChatHistory })}
                    className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${
                      settings.saveChatHistory ? 'bg-white' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full transition-transform ${
                        settings.saveChatHistory
                          ? 'translate-x-5 bg-black'
                          : 'translate-x-0 bg-white'
                      }`}
                    />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="vercel-btn-secondary rounded-[10px] px-3 py-2.5 text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Daten als JSON exportieren</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      clearAllThreads();
                      setDataConfirmMsg('Alle Chat-Verläufe wurden gelöscht.');
                    }}
                    className="vercel-btn-secondary rounded-[10px] px-3 py-2.5 text-[12px] font-medium text-rose-200 hover:border-rose-400/40 inline-flex items-center justify-center gap-1.5"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Alle Chats löschen</span>
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await clearLocalModelCache();
                      setDataConfirmMsg('Lokaler ONNX-Modell-Cache im Browser geleert.');
                    }}
                    className="vercel-btn-secondary rounded-[10px] px-3 py-2.5 text-[12px] font-medium inline-flex items-center justify-center gap-1.5"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>KI-Modell-Cache leeren</span>
                  </button>
                </div>

                {dataConfirmMsg && (
                  <div className="rounded-[9px] bg-emerald-500/15 border border-emerald-400/30 px-3 py-2 text-[12px] text-emerald-200">
                    {dataConfirmMsg}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: EIGENE KI-ENGINE */}
            {activeTab === 'engine' && (
              <div className="space-y-4">
                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.10] p-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-[12.5px] font-semibold text-white">
                      Hardware-Beschleunigung (Web Worker)
                    </div>
                    <div className="font-mono text-[10.5px] text-[#888888]">
                      {engineStatus.webgpuAvailable
                        ? 'WebGPU verfügbar (mit automatischem WASM-Fallback)'
                        : 'WASM SIMD aktiv (kein WebGPU in diesem Browser)'}
                    </div>
                  </div>
                  <span
                    className={`font-mono text-[10.5px] px-2.5 py-1 rounded-full border ${
                      engineStatus.webgpuAvailable
                        ? 'border-emerald-400/35 bg-emerald-500/15 text-emerald-200'
                        : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                    }`}
                  >
                    {engineStatus.webgpuAvailable ? 'WebGPU + WASM' : 'WASM'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    {
                      title: 'Chat, Suche & Regie-KI',
                      state: engineStatus.chatModel,
                      href: 'https://huggingface.co/myriaaa/vela-ai-chat-v1',
                    },
                    {
                      title: 'Fast Video Cutter',
                      state: engineStatus.cutterModel,
                      href: 'https://huggingface.co/myriaaa/vela-ai-v5',
                    },
                  ].map((card) => (
                    <div
                      key={card.title}
                      className="rounded-[12px] bg-white/[0.03] border border-white/[0.10] p-3.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-semibold text-white">{card.title}</span>
                        <a
                          href={card.href}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#888888] hover:text-white"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      </div>
                      <div className="font-mono text-[10.5px] text-sky-300 truncate">
                        {card.state.id}
                      </div>
                      <div className="font-mono text-[10px] text-[#A1A1AA]">
                        Status:{' '}
                        <span className="text-white uppercase">{card.state.status}</span>
                        {card.state.device ? ` · ${card.state.device}` : ''}
                        {card.state.dtype ? ` (${card.state.dtype})` : ''}
                      </div>
                      {card.state.error && (
                        <p className="text-[10.5px] text-rose-300 leading-snug">
                          {card.state.error}
                        </p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Speech-to-Text Mode Selection */}
                <div className="rounded-[12px] bg-white/[0.03] border border-white/[0.10] p-3.5 space-y-2">
                  <label className="text-[12px] font-medium text-white block">
                    Audio-Timestamps (Speech-to-Text für Videoschnitt)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => updateSettings({ sttMode: 'whisper-onnx' })}
                      className={`px-3 py-2 rounded-[9px] border text-left transition ${
                        settings.sttMode === 'whisper-onnx'
                          ? 'bg-white text-black border-white'
                          : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      <div className="text-[12px] font-semibold">Lokal: Whisper ONNX (Standard)</div>
                      <div className="text-[10.5px] opacity-75">
                        Läuft lokal im Web Worker, kein API-Key nötig
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateSettings({ sttMode: 'groq-whisper' })}
                      className={`px-3 py-2 rounded-[9px] border text-left transition ${
                        settings.sttMode === 'groq-whisper'
                          ? 'bg-white text-black border-white'
                          : 'bg-black/40 border-white/[0.1] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      <div className="text-[12px] font-semibold">Optional: Groq Whisper Turbo</div>
                      <div className="text-[10.5px] opacity-75">
                        Nur für Audio-Timestamps (/api/ai-edit), nie für Chat
                      </div>
                    </button>
                  </div>
                </div>

                {/* Optional Tokens */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#D4D4D8]">
                      HF_TOKEN (Optional für private Repos / Flux B-Roll)
                    </label>
                    <input
                      type="password"
                      value={settings.hfToken}
                      onChange={(e) => updateSettings({ hfToken: e.target.value })}
                      placeholder="hf_..."
                      className="w-full h-9 rounded-[8px] bg-black/70 border border-white/[0.14] px-3 font-mono text-[11.5px] text-white outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#D4D4D8]">
                      GROQ_API_KEY (Nur falls Groq-STT gewählt)
                    </label>
                    <input
                      type="password"
                      value={settings.groqApiKey}
                      onChange={(e) => updateSettings({ groqApiKey: e.target.value })}
                      placeholder="gsk_..."
                      className="w-full h-9 rounded-[8px] bg-black/70 border border-white/[0.14] px-3 font-mono text-[11.5px] text-white outline-none"
                    />
                  </div>
                </div>

                {activeModelProgress && (
                  <div className="rounded-[10px] bg-black/60 border border-white/[0.12] p-3 space-y-1.5">
                    <div className="flex items-center justify-between font-mono text-[10.5px]">
                      <span className="text-sky-200 truncate">
                        Lade {activeModelProgress.file || activeModelProgress.modelId}
                      </span>
                      <span className="text-white tabular-timecode">
                        {Math.round(activeModelProgress.progress)}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-all duration-150"
                        style={{ width: `${Math.max(4, Math.round(activeModelProgress.progress))}%` }}
                      />
                    </div>
                  </div>
                )}

                {engineFeedback && (
                  <div
                    className={`rounded-[9px] px-3 py-2 text-[11.5px] border ${
                      engineFeedback.ok
                        ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-200'
                        : 'bg-rose-500/15 border-rose-400/30 text-rose-200'
                    }`}
                  >
                    {engineFeedback.msg}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={reloadingModels}
                    onClick={handleReloadModels}
                    className="studio-btn-primary h-9 px-4 rounded-[9px] text-[12px] font-semibold inline-flex items-center gap-2 disabled:opacity-50"
                  >
                    {reloadingModels ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>Updates von Hugging Face neu laden</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
