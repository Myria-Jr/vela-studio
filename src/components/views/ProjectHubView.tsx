import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpDown,
  Check,
  Copy,
  Edit3,
  Film,
  HelpCircle,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { formatShortSec } from '../../utils/timecode';
import { FilmstripIcon, FrameMatchIcon, VelaLogo } from '../ui/StudioIcons';

export const ProjectHubView: React.FC = () => {
  const currentUser = useEditorStore((s) => s.currentUser);
  const savedProjects = useEditorStore((s) => s.savedProjects);
  const styleVault = useEditorStore((s) => s.styleVault);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const createNewAiProject = useEditorStore((s) => s.createNewAiProject);
  const openSavedProject = useEditorStore((s) => s.openSavedProject);
  const renameSavedProject = useEditorStore((s) => s.renameSavedProject);
  const duplicateSavedProject = useEditorStore((s) => s.duplicateSavedProject);
  const deleteSavedProject = useEditorStore((s) => s.deleteSavedProject);
  const loadVaultPresetAsActive = useEditorStore((s) => s.loadVaultPresetAsActive);
  const uploadFiles = useEditorStore((s) => s.uploadFiles);
  const signOutUser = useEditorStore((s) => s.signOutUser);
  const setHelpModalOpen = useEditorStore((s) => s.setHelpModalOpen);

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  const handleUploadNewProject = async (files: FileList | null) => {
    if (!files?.length) return;
    const imported = await uploadFiles(files);
    const firstVideo = imported.find((a) => a.kind === 'video');
    if (firstVideo) {
      createNewAiProject(
        firstVideo.name.replace(/\.[^.]+$/, ''),
        firstVideo.id,
        firstVideo.height > firstVideo.width ? '9:16' : '16:9'
      );
    }
  };

  const filteredProjects = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q
      ? savedProjects.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.aiSummary.toLowerCase().includes(q) ||
            p.aspectRatio.toLowerCase().includes(q)
        )
      : savedProjects.slice();
    return list.sort((a, b) =>
      sortBy === 'name'
        ? a.name.localeCompare(b.name)
        : (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
    );
  }, [savedProjects, query, sortBy]);

  const userInitial = (currentUser?.name || currentUser?.email || 'V')[0].toUpperCase();
  const vaultVideos = mediaAssets.filter((m) => m.kind === 'video');

  return (
    <div className="obsidian-canvas w-full h-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
      <header className="sticky top-0 z-30 px-4 sm:px-8 py-3 backdrop-blur-2xl bg-[#070708]/80 border-b border-white/[0.08]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[11px] bg-white/[0.08] border border-white/[0.16] text-[#F5F5F7] flex items-center justify-center shrink-0">
              <VelaLogo className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                Vela Studio Library
              </div>
              {currentUser && (
                <div className="text-[11px] text-[#A8A5A0] flex items-center gap-1 truncate">
                  <ShieldCheck className="w-3 h-3 text-[#D6D3CD] shrink-0" />
                  <span className="truncate">
                    {currentUser.provider === 'google' ? 'Google • ' : ''}
                    {currentUser.email}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser && (
              <div
                title={currentUser.email}
                className="hidden sm:flex items-center gap-2 liquid-pill rounded-full pl-1.5 pr-3 h-9 max-w-[170px]"
              >
                <span className="w-6 h-6 rounded-full bg-[#F5F5F7] text-[#09090B] text-[11px] font-bold flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
                <span className="text-[12px] text-[#F5F5F7] truncate">{currentUser.name}</span>
              </div>
            )}

            <button
              onClick={() => setHelpModalOpen(true)}
              title="Walkthrough & Shortcuts (?)"
              aria-label="Help and Shortcuts"
              className="liquid-pill rounded-full w-10 h-10 flex items-center justify-center text-[#D6D3CD] hover:text-white shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              onClick={() => createNewAiProject('Untitled Edit')}
              className="studio-btn-primary glass-sheen rounded-full px-4 min-h-[42px] font-semibold text-[13px] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline sm:inline">New Project</span>
            </button>

            <button
              onClick={() => signOutUser()}
              title="Sign Out"
              aria-label="Sign Out"
              className="liquid-pill rounded-full w-10 h-10 flex items-center justify-center text-[#A8A5A0] hover:text-white shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-7 space-y-9">
        {/* Hero Action Banner */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="liquid-glass glass-sheen rounded-[26px] p-5 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5"
        >
          <div className="space-y-2 max-w-xl min-w-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full m3-tonal-pill text-[11px] font-semibold">
              <FilmstripIcon className="w-3.5 h-3.5 shrink-0" />
              <span>Persistent Local Library • Auto-Save Active</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#F5F5F7] tracking-tight">
              Welcome back{currentUser?.name ? `, ${currentUser.name}` : ''}.
            </h1>
            <p className="text-[13.5px] sm:text-[14px] text-[#A8A5A0] leading-relaxed">
              Every project, uploaded clip, subtitle edit, and saved Reference Style persists automatically across sessions.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
            <input
              ref={fileRef}
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => handleUploadNewProject(e.target.files)}
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="liquid-pill rounded-full px-5 min-h-[46px] text-[13px] font-medium text-[#F5F5F7] flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-4 h-4 text-[#D6D3CD] shrink-0" />
              <span>Import Footage</span>
            </button>
            <button
              onClick={() => createNewAiProject('Vertical Creator Cut', 'asset-vertical-creator', '9:16')}
              className="studio-btn-primary glass-sheen rounded-full px-5 min-h-[46px] font-semibold text-[13px] flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>New 9:16 Reel</span>
            </button>
          </div>
        </motion.section>

        {/* Persistent Project Cards Grid (CapCut / Photoshop Style) */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-[17px] font-semibold text-[#F5F5F7] flex items-center gap-2">
              <Film className="w-4 h-4 text-[#D6D3CD] shrink-0" />
              <span>Saved Projects ({filteredProjects.length})</span>
            </h2>

            <div className="flex items-center gap-2 min-w-0">
              <div className="relative flex-1 sm:w-56 min-w-0">
                <Search className="w-3.5 h-3.5 text-[#A8A5A0] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search projects..."
                  className="w-full min-h-[38px] rounded-full bg-white/[0.05] border border-white/[0.1] focus:border-white/35 pl-8 pr-3 text-[12px] text-[#F5F5F7] placeholder:text-[#A8A5A0]/70 outline-none"
                />
              </div>

              <button
                onClick={() => setSortBy(sortBy === 'recent' ? 'name' : 'recent')}
                title="Switch sort order"
                className="liquid-pill rounded-full px-3 min-h-[38px] text-[11.5px] font-medium text-[#D6D3CD] hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                <span>Sort: {sortBy === 'recent' ? 'Recent' : 'Name'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => {
              const isEditing = editingId === proj.id;
              return (
                <div
                  key={proj.id}
                  className="liquid-glass rounded-[22px] overflow-hidden group hover:border-white/25 transition flex flex-col"
                >
                  <button
                    onClick={() => openSavedProject(proj.id)}
                    className="relative h-44 w-full bg-[#09090B] overflow-hidden text-left"
                  >
                    {proj.thumbnail ? (
                      <img
                        src={proj.thumbnail}
                        alt={proj.name}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/25">
                        <Film className="w-8 h-8" />
                      </div>
                    )}
                    <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 backdrop-blur-md text-[10.5px] font-medium text-[#F5F5F7] tabular-timecode">
                      {proj.aspectRatio}
                    </div>
                    <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 backdrop-blur-md text-[10.5px] font-mono text-[#F5F5F7] tabular-timecode">
                      {formatShortSec(proj.durationSec)}
                    </div>
                  </button>

                  <div className="p-4 space-y-2.5">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          renameSavedProject(proj.id, editTitle);
                          setEditingId(null);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          autoFocus
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="flex-1 min-w-0 rounded-xl bg-black/50 border border-white/30 px-2.5 py-1.5 text-[13px] text-white outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save name"
                          className="w-9 h-9 rounded-full studio-btn-primary flex items-center justify-center shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        onClick={() => openSavedProject(proj.id)}
                        className="w-full min-w-0 text-left flex flex-col"
                      >
                        <div className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                          {proj.name}
                        </div>
                        <div className="text-[11.5px] text-[#A8A5A0] truncate mt-0.5">
                          {proj.updatedAt} • {proj.aiSummary}
                        </div>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-white/[0.06]">
                      <button
                        onClick={() => openSavedProject(proj.id)}
                        className="liquid-pill rounded-full px-3 min-h-[34px] text-[11.5px] font-medium text-[#F5F5F7] hover:bg-white/15 whitespace-nowrap"
                      >
                        Open
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingId(proj.id);
                            setEditTitle(proj.name);
                          }}
                          title="Rename Project"
                          aria-label={`Rename ${proj.name}`}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#A8A5A0] hover:text-white hover:bg-white/10 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => duplicateSavedProject(proj.id)}
                          title="Duplicate Project"
                          aria-label={`Duplicate ${proj.name}`}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#A8A5A0] hover:text-white hover:bg-white/10 transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteSavedProject(proj.id)}
                          title="Delete Project"
                          aria-label={`Delete ${proj.name}`}
                          className="w-9 h-9 rounded-full flex items-center justify-center text-[#A8A5A0] hover:text-rose-400 hover:bg-white/10 transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Persistent Saved Creator Styles Vault */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-[17px] font-semibold text-[#F5F5F7] flex items-center gap-2">
              <FrameMatchIcon className="w-4 h-4 text-[#D6D3CD] shrink-0" />
              <span>Saved Reference Styles ({styleVault.length})</span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {styleVault.map((dna) => (
              <div
                key={dna.id}
                className="liquid-glass rounded-[22px] p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[13.5px] font-semibold text-[#F5F5F7] truncate">
                      {dna.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {dna.color.paletteHex.map((hex, idx) => (
                        <span
                          key={idx}
                          className="w-2.5 h-2.5 rounded-full border border-white/25"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="text-[11.5px] text-[#A8A5A0] line-clamp-3 leading-relaxed">
                    {dna.summary}
                  </p>
                </div>

                <button
                  onClick={() => loadVaultPresetAsActive(dna)}
                  className="w-full min-h-[40px] rounded-full m3-tonal-pill text-[12px] font-semibold whitespace-nowrap px-3"
                >
                  Apply in Studio
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Persistent Media Vault */}
        <section className="space-y-3 pb-8">
          <h2 className="text-[15px] font-semibold text-[#F5F5F7] flex items-center gap-2">
            <FilmstripIcon className="w-4 h-4 text-[#D6D3CD] shrink-0" />
            <span>Media Vault ({vaultVideos.length} Clips)</span>
          </h2>
          <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
            {vaultVideos.map((vid) => (
              <button
                key={vid.id}
                onClick={() =>
                  createNewAiProject(
                    vid.name.replace(/\.[^.]+$/, ''),
                    vid.id,
                    vid.height > vid.width ? '9:16' : '16:9'
                  )
                }
                className="w-48 shrink-0 liquid-glass rounded-2xl overflow-hidden text-left group hover:border-white/30 transition"
              >
                <div className="h-24 bg-[#09090B] relative">
                  {vid.thumbnails[0] && (
                    <img
                      src={vid.thumbnails[0]}
                      alt={vid.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition"
                    />
                  )}
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9.5px] font-mono text-white tabular-timecode">
                    {formatShortSec(vid.duration)}
                  </span>
                </div>
                <div className="p-2.5">
                  <div className="text-[12px] font-medium text-[#F5F5F7] truncate">{vid.name}</div>
                  <div className="text-[10.5px] text-[#A8A5A0]">
                    {vid.height > vid.width ? '9:16 Vertical' : '16:9 Widescreen'}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};
