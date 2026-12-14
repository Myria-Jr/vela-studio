import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUpDown,
  Check,
  Copy,
  Edit3,
  Film,
  HelpCircle,
  Image as ImageIcon,
  LogOut,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { formatShortSec } from '../../utils/timecode';
import { useCustomBrandAssets, VelaBrandLogo } from '../ui/BrandMark';
import { LanguageToggle } from '../ui/LanguageToggle';
import { FilmstripIcon, FrameMatchIcon } from '../ui/StudioIcons';

export const ProjectHubView: React.FC = () => {
  const { t } = useI18n();
  const currentUser = useEditorStore((s) => s.currentUser);
  const currentPlan = useEditorStore((s) => s.currentPlan);
  const setPricingModalOpen = useEditorStore((s) => s.setPricingModalOpen);
  const savedProjects = useEditorStore((s) => s.savedProjects);
  const styleVault = useEditorStore((s) => s.styleVault);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const createNewAiProject = useEditorStore((s) => s.createNewAiProject);
  const openSavedProject = useEditorStore((s) => s.openSavedProject);
  const renameSavedProject = useEditorStore((s) => s.renameSavedProject);
  const duplicateSavedProject = useEditorStore((s) => s.duplicateSavedProject);
  const deleteSavedProject = useEditorStore((s) => s.deleteSavedProject);
  const loadVaultPresetAsActive = useEditorStore((s) => s.loadVaultPresetAsActive);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const signOutUser = useEditorStore((s) => s.signOutUser);
  const setHelpModalOpen = useEditorStore((s) => s.setHelpModalOpen);
  const setApiModalOpen = useEditorStore((s) => s.setApiModalOpen);
  const setRoute = useEditorStore((s) => s.setRoute);
  const setAiSheetOpen = useEditorStore((s) => s.setAiSheetOpen);

  const { bannerUrl } = useCustomBrandAssets();

  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<'recent' | 'name'>('recent');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');

  const fileRef = useRef<HTMLInputElement>(null);

  const handleUploadNewProject = async (files: FileList | null) => {
    if (!files?.length) return;
    const added = await addChatAttachments(files);
    const firstVideoRef = added.find((a) => a.kind === 'video');
    if (firstVideoRef) {
      const asset = useEditorStore.getState().mediaAssets.find((m) => m.id === firstVideoRef.assetId);
      createNewAiProject(
        firstVideoRef.name.replace(/\.[^.]+$/, ''),
        firstVideoRef.assetId,
        asset && asset.height > asset.width ? '9:16' : '16:9'
      );
    } else if (added.length > 0) {
      setAiSheetOpen(true);
      setRoute('studio');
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
  const vaultImages = mediaAssets.filter((m) => m.kind === 'image');

  return (
    <div className="bg-black text-[#EDEDED] w-full h-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 backdrop-blur-md bg-black/85 border-b border-white/[0.08] shrink-0">
        <div className="max-w-[1200px] h-full mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setRoute('landing')}
              className="w-7 h-7 rounded-[7px] bg-[#0A0A0A] border border-white/[0.16] text-white flex items-center justify-center shrink-0 overflow-hidden"
            >
              <VelaBrandLogo className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-[14px] font-semibold text-white truncate">
                Vela / Projects
              </div>
              {currentUser && (
                <div className="font-mono text-[10.5px] text-[#888888] flex items-center gap-1 truncate">
                  <ShieldCheck className="w-3 h-3 text-[#A1A1A1] shrink-0" />
                  <span className="truncate">
                    {currentUser.provider === 'google' ? 'Google · ' : ''}
                    {currentUser.email}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle />

            <button
              onClick={() => setPricingModalOpen(true)}
              className="vercel-btn-secondary rounded-[8px] px-2.5 h-9 font-mono text-[10.5px] uppercase tracking-wider text-white whitespace-nowrap shrink-0"
            >
              {currentPlan}
            </button>
            {currentUser && (
              <button
                type="button"
                onClick={() => setRoute('account')}
                title="Kontoeinstellungen öffnen"
                className="flex items-center gap-2 rounded-full bg-[#0A0A0A] hover:bg-[#141417] border border-white/[0.14] pl-1.5 pr-2.5 sm:pr-3 h-8 max-w-[170px] transition"
              >
                <span className="w-5 h-5 rounded-full bg-white text-black text-[10.5px] font-bold flex items-center justify-center shrink-0 overflow-hidden">
                  {currentUser.avatarUrl ? (
                    <img src={currentUser.avatarUrl} alt={currentUser.name} className="w-full h-full object-cover" />
                  ) : (
                    userInitial
                  )}
                </span>
                <span className="hidden sm:inline text-[12px] text-[#EDEDED] truncate">
                  {currentUser.name}
                </span>
              </button>
            )}

            <button
              onClick={() => setApiModalOpen(true)}
              title="Modelle & Schlüssel"
              aria-label="Settings"
              className="vercel-btn-secondary rounded-[8px] w-9 h-9 flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              onClick={() => setHelpModalOpen(true)}
              title="Walkthrough & Shortcuts (?)"
              aria-label="Help and Shortcuts"
              className="vercel-btn-secondary rounded-[8px] w-9 h-9 flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <button
              onClick={() => createNewAiProject('Untitled Edit')}
              className="studio-btn-primary rounded-[8px] px-3.5 h-9 font-semibold text-[12.5px] flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">New Project</span>
            </button>

            <button
              onClick={() => signOutUser()}
              title="Sign Out"
              aria-label="Sign Out"
              className="vercel-btn-secondary rounded-[8px] w-9 h-9 flex items-center justify-center text-[#888888] hover:text-white shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 sm:px-8 py-7 space-y-8">
        {bannerUrl && (
          <div className="rounded-[12px] overflow-hidden border border-white/[0.10] max-h-44 bg-[#0A0A0A]">
            <img src={bannerUrl} alt="Vela Banner" className="w-full max-h-44 object-cover" />
          </div>
        )}

        {/* Vercel Dashboard Overview Header */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.10] p-5 sm:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5"
        >
          <div className="space-y-1.5 max-w-xl min-w-0">
            <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase tracking-wider text-[#888888]">
              <FilmstripIcon className="w-3.5 h-3.5 text-white shrink-0" />
              <span>Persistent Local Workspace · IndexedDB Auto-Save</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-semibold text-white tracking-[-0.03em]">
              Welcome back{currentUser?.name ? `, ${currentUser.name}` : ''}.
            </h1>
            <p className="text-[13.5px] text-[#888888] leading-relaxed">
              Importiere Videos, Bilder und Musik direkt für die Gemini Schnitt-Bridge oder öffne ein bestehendes Projekt.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="video/*,image/*,audio/*"
              className="hidden"
              onChange={(e) => handleUploadNewProject(e.target.files)}
            />
            <button
              onClick={() => fileRef.current?.click()}
              className="vercel-btn-secondary rounded-[8px] px-4 min-h-[40px] text-[12.5px] font-medium flex items-center justify-center gap-2 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
              <span>Video / Bild / Musik laden</span>
            </button>
            <button
              onClick={() => createNewAiProject('Vertical Creator Cut', 'asset-vertical-creator', '9:16')}
              className="studio-btn-primary rounded-[8px] px-4 min-h-[40px] font-semibold text-[12.5px] flex items-center justify-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>New 9:16 Reel</span>
            </button>
          </div>
        </motion.section>

        {/* Search + Project Grid */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-[#666666] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search projects..."
                className="w-full h-10 rounded-[8px] bg-[#0A0A0A] border border-white/[0.12] focus:border-white/40 pl-9 pr-3 text-[13px] text-white placeholder:text-[#666666] outline-none"
              />
            </div>

            <button
              onClick={() => setSortBy(sortBy === 'recent' ? 'name' : 'recent')}
              title="Switch sort order"
              className="vercel-btn-secondary rounded-[8px] px-3.5 h-10 text-[12px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
              <span>Sort: {sortBy === 'recent' ? 'Recent' : 'Name'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredProjects.map((proj) => {
              const isEditing = editingId === proj.id;
              return (
                <div
                  key={proj.id}
                  className="vercel-card rounded-[12px] overflow-hidden group hover:border-white/[0.26] transition flex flex-col"
                >
                  <button
                    onClick={() => openSavedProject(proj.id)}
                    className="relative h-40 w-full bg-[#050505] border-b border-white/[0.08] overflow-hidden text-left"
                  >
                    {proj.thumbnail ? (
                      <img
                        src={proj.thumbnail}
                        alt={proj.name}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-white/20">
                        <Film className="w-7 h-7" />
                      </div>
                    )}
                    <div className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[6px] bg-black/85 border border-white/15 font-mono text-[10px] text-white tabular-timecode">
                      {proj.aspectRatio}
                    </div>
                    <div className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-[6px] bg-black/85 border border-white/15 font-mono text-[10px] text-white tabular-timecode">
                      {formatShortSec(proj.durationSec)}
                    </div>
                  </button>

                  <div className="p-4 space-y-3">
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
                          className="flex-1 min-w-0 rounded-[8px] bg-black border border-white/30 px-2.5 py-1.5 text-[13px] text-white outline-none"
                        />
                        <button
                          type="submit"
                          aria-label="Save name"
                          className="w-8 h-8 rounded-[8px] studio-btn-primary flex items-center justify-center shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </form>
                    ) : (
                      <button
                        onClick={() => openSavedProject(proj.id)}
                        className="w-full min-w-0 text-left flex flex-col"
                      >
                        <div className="text-[14px] font-semibold text-white truncate">
                          {proj.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#888888] truncate mt-0.5">
                          {proj.updatedAt} · {proj.aiSummary}
                        </div>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-1.5 pt-2 border-t border-white/[0.07]">
                      <button
                        onClick={() => openSavedProject(proj.id)}
                        className="vercel-btn-secondary rounded-[7px] px-3 h-8 text-[11.5px] font-medium whitespace-nowrap"
                      >
                        Open Studio
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            setEditingId(proj.id);
                            setEditTitle(proj.name);
                          }}
                          title="Rename Project"
                          aria-label={`Rename ${proj.name}`}
                          className="w-8 h-8 rounded-[7px] flex items-center justify-center text-[#888888] hover:text-white hover:bg-white/10 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => duplicateSavedProject(proj.id)}
                          title="Duplicate Project"
                          aria-label={`Duplicate ${proj.name}`}
                          className="w-8 h-8 rounded-[7px] flex items-center justify-center text-[#888888] hover:text-white hover:bg-white/10 transition"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => deleteSavedProject(proj.id)}
                          title="Delete Project"
                          aria-label={`Delete ${proj.name}`}
                          className="w-8 h-8 rounded-[7px] flex items-center justify-center text-[#888888] hover:text-white hover:bg-white/10 transition"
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

        {/* Saved Reference Styles */}
        <section className="space-y-3">
          <h2 className="text-[15px] font-semibold text-white flex items-center gap-2">
            <FrameMatchIcon className="w-4 h-4 text-[#A1A1A1] shrink-0" />
            <span>Reference Styles ({styleVault.length})</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {styleVault.map((dna) => (
              <div
                key={dna.id}
                className="vercel-card rounded-[12px] p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <span className="text-[13.5px] font-semibold text-white truncate block">
                    {dna.name}
                  </span>
                  <p className="text-[11.5px] text-[#888888] line-clamp-3 leading-relaxed">
                    {dna.summary}
                  </p>
                </div>

                <button
                  onClick={() => loadVaultPresetAsActive(dna)}
                  className="w-full h-8 rounded-[7px] vercel-btn-secondary text-[11.5px] font-medium whitespace-nowrap px-3"
                >
                  Apply in Studio
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Media Vault (Videos + Uploaded Images) */}
        <section className="space-y-3 pb-8">
          <h2 className="text-[15px] font-semibold text-white flex items-center gap-2">
            <FilmstripIcon className="w-4 h-4 text-[#A1A1A1] shrink-0" />
            <span>
              Media Vault ({vaultVideos.length} Videos
              {vaultImages.length > 0 ? ` · ${vaultImages.length} Bilder` : ''})
            </span>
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
                className="w-48 shrink-0 vercel-card rounded-[10px] overflow-hidden text-left group hover:border-white/30 transition"
              >
                <div className="h-24 bg-[#050505] relative border-b border-white/[0.06]">
                  {vid.thumbnails[0] && (
                    <img
                      src={vid.thumbnails[0]}
                      alt={vid.name}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition"
                    />
                  )}
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 font-mono text-[9.5px] text-white tabular-timecode">
                    {formatShortSec(vid.duration)}
                  </span>
                </div>
                <div className="p-2.5">
                  <div className="text-[12px] font-medium text-white truncate">{vid.name}</div>
                  <div className="font-mono text-[10px] text-[#888888]">
                    {vid.height > vid.width ? '9:16 Vertical' : '16:9 Widescreen'}
                  </div>
                </div>
              </button>
            ))}
            {vaultImages.map((img) => (
              <button
                key={img.id}
                onClick={() => {
                  setAiSheetOpen(true);
                  setRoute('studio');
                }}
                className="w-44 shrink-0 vercel-card rounded-[10px] overflow-hidden text-left group hover:border-white/30 transition"
              >
                <div className="h-24 bg-[#050505] relative border-b border-white/[0.06]">
                  {(img.thumbnails[0] || img.objectUrl) && (
                    <img
                      src={img.thumbnails[0] || img.objectUrl}
                      alt={img.name}
                      className="w-full h-full object-contain"
                    />
                  )}
                  <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 font-mono text-[9.5px] text-white inline-flex items-center gap-1">
                    <ImageIcon className="w-2.5 h-2.5" />
                    <span>IMG</span>
                  </span>
                </div>
                <div className="p-2.5">
                  <div className="text-[12px] font-medium text-white truncate">{img.name}</div>
                  <div className="font-mono text-[10px] text-[#888888]">
                    {img.width}×{img.height}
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
