import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Check,
  Clock,
  Cloud,
  Code2,
  Database,
  Download,
  KeyRound,
  Loader2,
  LogOut,
  MailCheck,
  RefreshCw,
  Shield,
  Sliders,
  Trash2,
  Upload,
  User,
} from 'lucide-react';
import { PLANS, STUDIO_MODELS, StudioEngineModelId } from '../../billing/plans';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { AspectRatio } from '../../types/editor';
import { VelaBrandLogo } from '../ui/BrandMark';
import { LanguageToggle } from '../ui/LanguageToggle';
import { WaitlistModal } from './WaitlistModal';

type AccountTab = 'profile' | 'billing' | 'personalization' | 'data' | 'keys';

export const AccountSettingsView: React.FC = () => {
  const { lang, t } = useI18n();
  const isDe = lang === 'de';

  const currentUser = useEditorStore((s) => s.currentUser);
  const selectedEngineModel = useEditorStore((s) => s.selectedEngineModel);
  const setSelectedEngineModel = useEditorStore((s) => s.setSelectedEngineModel);
  const userPreferences = useEditorStore((s) => s.userPreferences);
  const updateUserPreferences = useEditorStore((s) => s.updateUserPreferences);
  const updateUserProfile = useEditorStore((s) => s.updateUserProfile);
  const savedProjects = useEditorStore((s) => s.savedProjects);
  const styleVault = useEditorStore((s) => s.styleVault);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const cloudSyncStatus = useEditorStore((s) => s.cloudSyncStatus);
  const lastCloudSyncAt = useEditorStore((s) => s.lastCloudSyncAt);
  const syncWorkspaceToCloud = useEditorStore((s) => s.syncWorkspaceToCloud);
  const pullWorkspaceFromCloud = useEditorStore((s) => s.pullWorkspaceFromCloud);
  const clearLocalStudioData = useEditorStore((s) => s.clearLocalStudioData);
  const geminiConfig = useEditorStore((s) => s.geminiConfig);
  const setApiModalOpen = useEditorStore((s) => s.setApiModalOpen);
  const setLegalModalOpen = useEditorStore((s) => s.setLegalModalOpen);
  const signOutUser = useEditorStore((s) => s.signOutUser);
  const setRoute = useEditorStore((s) => s.setRoute);
  const setAuthMode = useEditorStore((s) => s.setAuthMode);

  const [activeTab, setActiveTab] = useState<AccountTab>('profile');
  const [nameDraft, setNameDraft] = useState(currentUser?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const avatarInputRef = useRef<HTMLInputElement>(null);

  const isSignedIn = Boolean(currentUser && !currentUser.isGuest && currentUser.emailVerified);
  const freePlan = PLANS.free;
  const proPlan = PLANS.pro_waitlist;
  const initial = (currentUser?.name || currentUser?.email || 'V')[0].toUpperCase();

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameDraft.trim()) return;
    setSavingProfile(true);
    setProfileNotice(null);
    try {
      await updateUserProfile({ name: nameDraft.trim() });
      setProfileNotice(isDe ? 'Profil gespeichert.' : 'Profile saved.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        await updateUserProfile({ avatarUrl: reader.result });
        setProfileNotice(isDe ? 'Profilbild aktualisiert.' : 'Avatar updated.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleExportAllData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      account: currentUser ? { name: currentUser.name, email: currentUser.email } : null,
      preferences: userPreferences,
      projects: savedProjects,
      styleVault,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vela-studio-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const TABS: Array<{ id: AccountTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'profile', label: isDe ? 'Profil & Konto' : 'Profile & Account', icon: User },
    { id: 'billing', label: isDe ? 'Open Beta & Pro' : 'Open Beta & Pro', icon: Clock },
    { id: 'personalization', label: isDe ? 'Personalisierung' : 'Personalization', icon: Sliders },
    { id: 'data', label: isDe ? 'Speicher & Daten' : 'Storage & Data', icon: Database },
    { id: 'keys', label: isDe ? 'KI-Provider & Keys' : 'AI Providers & Keys', icon: KeyRound },
  ];

  return (
    <div className="bg-black text-[#EDEDED] w-full h-full min-h-0 overflow-y-auto flex flex-col">
      <header className="sticky top-0 z-30 h-16 px-4 sm:px-8 backdrop-blur-md bg-black/85 border-b border-white/[0.08] shrink-0">
        <div className="max-w-[1160px] h-full mx-auto flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              onClick={() => setRoute(isSignedIn ? 'hub' : 'studio')}
              className="vercel-btn-secondary rounded-[8px] px-2.5 h-9 flex items-center gap-1.5 text-[12.5px] text-[#EDEDED] shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{isDe ? 'Zurück' : 'Back'}</span>
            </button>
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-[7px] bg-black border border-white/[0.14] flex items-center justify-center shrink-0">
                <VelaBrandLogo className="w-4 h-4" />
              </div>
              <span className="text-[14px] font-semibold text-white truncate">
                Vela / {isDe ? 'Kontoeinstellungen' : 'Account Settings'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <LanguageToggle />
            <button
              onClick={() => setRoute('studio')}
              className="studio-btn-primary rounded-full px-3.5 h-8 text-[12px] font-semibold whitespace-nowrap"
            >
              {t('navOpenStudio')}
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1160px] w-full mx-auto px-4 sm:px-8 py-6 sm:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[240px_minmax(0,1fr)] gap-6 lg:gap-10">
          <aside className="space-y-4">
            <div className="hidden lg:block px-2 space-y-0.5">
              <div className="text-[12px] font-mono uppercase tracking-[0.12em] text-[#666666]">
                {isDe ? 'KONTO & DATEN' : 'ACCOUNT & SETTINGS'}
              </div>
              <div className="text-[13.5px] font-medium text-white truncate">
                {currentUser?.name || (isDe ? 'Lokaler Modus' : 'Local Mode')}
              </div>
              <div className="text-[11.5px] text-[#888888] truncate">
                {currentUser?.email || 'IndexedDB'}
              </div>
            </div>

            <nav className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar pb-1 lg:pb-0">
              {TABS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`rounded-[9px] px-3 h-10 text-[13px] font-medium flex items-center gap-2.5 whitespace-nowrap shrink-0 transition text-left ${
                      active
                        ? 'bg-[#141417] text-white border border-white/[0.14]'
                        : 'text-[#888888] hover:text-white hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <motion.section
            key={activeTab}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18 }}
            className="space-y-6 min-w-0"
          >
            {/* TAB 1: PROFILE */}
            {activeTab === 'profile' && (
              <div className="rounded-[14px] bg-[#0A0A0A] border border-white/[0.10] p-5 sm:p-7 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-white/[0.08]">
                  <div className="flex items-center gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => avatarInputRef.current?.click()}
                      title={isDe ? 'Profilbild ändern' : 'Change avatar'}
                      className="relative w-16 h-16 rounded-full bg-white text-black font-semibold text-xl flex items-center justify-center overflow-hidden shrink-0 border border-white/25 hover:opacity-90 transition"
                    >
                      {currentUser?.avatarUrl ? (
                        <img
                          src={currentUser.avatarUrl}
                          alt={currentUser.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span>{initial}</span>
                      )}
                    </button>
                    <input
                      ref={avatarInputRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleAvatarUpload(e.target.files?.[0])}
                    />
                    <div className="min-w-0 space-y-1">
                      <h1 className="text-[18px] font-semibold text-white truncate">
                        {currentUser?.name || (isDe ? 'Lokaler Arbeitsbereich' : 'Local Workspace')}
                      </h1>
                      <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#888888]">
                        <span className="truncate">{currentUser?.email || 'lokal@browser'}</span>
                        {isSignedIn ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 text-[10.5px] font-mono">
                            <MailCheck className="w-3 h-3" />
                            <span>{isDe ? 'Verifiziert' : 'Verified'}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/[0.06] text-[#A1A1A1] text-[10.5px] font-mono">
                            {isDe ? 'Lokal ohne Konto' : 'Local Session'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {!isSignedIn ? (
                    <button
                      type="button"
                      onClick={() => {
                        setAuthMode('signup');
                        setRoute('auth');
                      }}
                      className="studio-btn-primary rounded-full px-4 h-10 text-[12.5px] font-semibold shrink-0"
                    >
                      {isDe ? 'Konto erstellen' : 'Create Account'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => signOutUser()}
                      className="vercel-btn-secondary rounded-full px-4 h-10 text-[12.5px] flex items-center gap-1.5 text-[#EDEDED] shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>{isDe ? 'Abmelden' : 'Sign Out'}</span>
                    </button>
                  )}
                </div>

                {isSignedIn ? (
                  <form onSubmit={handleSaveProfile} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[12px] text-[#A1A1A1]">
                          {isDe ? 'Anzeigename' : 'Display Name'}
                        </label>
                        <input
                          type="text"
                          value={nameDraft}
                          onChange={(e) => setNameDraft(e.target.value)}
                          className="w-full h-10 rounded-[9px] bg-black border border-white/[0.14] focus:border-white px-3 text-[13px] text-white outline-none"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[12px] text-[#A1A1A1]">
                          {isDe ? 'E-Mail-Adresse' : 'Email Address'}
                        </label>
                        <input
                          type="email"
                          disabled
                          value={currentUser?.email || ''}
                          className="w-full h-10 rounded-[9px] bg-[#050505] border border-white/[0.08] px-3 text-[13px] text-[#666666] outline-none"
                        />
                      </div>
                    </div>

                    {profileNotice && (
                      <div className="rounded-[9px] bg-emerald-500/10 border border-emerald-400/25 px-3 py-2 text-[12px] text-emerald-200 flex items-center gap-2">
                        <Check className="w-4 h-4 shrink-0" />
                        <span>{profileNotice}</span>
                      </div>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="studio-btn-primary rounded-full px-5 h-10 text-[12.5px] font-semibold flex items-center gap-2"
                      >
                        {savingProfile && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isDe ? 'Änderungen speichern' : 'Save Changes'}</span>
                      </button>
                    </div>
                  </form>
                ) : (
                  <p className="text-[13px] text-[#888888] leading-relaxed">
                    {isDe
                      ? 'Du kannst den kompletten Editor kostenlos ohne Konto nutzen. Mit einem optionalen Konto werden nur deine Projekt-Einstellungen und Timeline-Strukturen zusätzlich gesichert — Videodateien bleiben immer lokal.'
                      : 'You can use the entire editor for free without an account. Signing in optionally backs up project metadata; video files always stay local.'}
                  </p>
                )}
              </div>
            )}

            {/* TAB 2: HONEST OPEN BETA & PLANNED PRO */}
            {activeTab === 'billing' && (
              <div className="rounded-[14px] bg-[#0A0A0A] border border-white/[0.10] p-5 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#888888]">
                      {isDe ? 'Aktiver Status' : 'Current Status'}
                    </div>
                    <h2 className="text-xl font-semibold text-white mt-1">
                      {freePlan.name[lang]} · 0 €
                    </h2>
                  </div>
                  <span className="font-mono text-[10.5px] px-2.5 py-1 rounded bg-white text-black font-semibold self-start">
                    {isDe ? 'KOSTENLOS AKTIV' : 'FREE BETA ACTIVE'}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="rounded-[12px] bg-black border border-white/[0.12] p-4 space-y-2.5">
                    <div className="text-[14px] font-semibold text-white">{freePlan.name[lang]}</div>
                    <ul className="space-y-1.5 text-[12px] text-[#A1A1A1]">
                      {freePlan.features[lang].map((f) => (
                        <li key={f} className="flex items-start gap-2">
                          <Check className="w-3.5 h-3.5 text-white shrink-0 mt-0.5" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-[12px] bg-black border border-white/[0.10] p-4 flex flex-col justify-between gap-4">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-semibold text-white">{proPlan.name[lang]}</span>
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded border border-white/15 text-[#888888]">
                          {isDe ? 'IN ENTWICKLUNG' : 'PLANNED'}
                        </span>
                      </div>
                      <ul className="space-y-1.5 text-[12px] text-[#888888]">
                        {proPlan.features[lang].map((f) => (
                          <li key={f} className="flex items-start gap-2">
                            <Clock className="w-3.5 h-3.5 text-[#666666] shrink-0 mt-0.5" />
                            <span>{f}</span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <button
                      type="button"
                      onClick={() => setWaitlistOpen(true)}
                      className="w-full h-10 rounded-full vercel-btn-secondary text-[12.5px] font-medium"
                    >
                      {isDe ? 'Pro-Warteliste & Infos öffnen' : 'Open Pro Waitlist'}
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: PERSONALIZATION */}
            {activeTab === 'personalization' && (
              <div className="rounded-[14px] bg-[#0A0A0A] border border-white/[0.10] p-5 sm:p-7 space-y-5">
                <div className="border-b border-white/[0.08] pb-4">
                  <h2 className="text-[17px] font-semibold text-white">
                    {isDe ? 'Personalisierung & Editor-Standards' : 'Personalization & Defaults'}
                  </h2>
                  <p className="text-[12.5px] text-[#888888] mt-1">
                    {isDe
                      ? 'Voreinstellungen für neue Timeline-Projekte in diesem Browser.'
                      : 'Default settings applied to new projects.'}
                  </p>
                </div>

                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-[13px] font-medium text-white">
                        {isDe ? 'Oberflächen-Sprache' : 'Interface Language'}
                      </div>
                      <div className="text-[11.5px] text-[#888888]">Deutsch / English</div>
                    </div>
                    <LanguageToggle />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                    <div className="space-y-1.5">
                      <label className="text-[12px] text-[#A1A1A1]">
                        {isDe ? 'Standard-Format' : 'Default Aspect Ratio'}
                      </label>
                      <select
                        value={userPreferences.defaultAspectRatio}
                        onChange={(e) =>
                          updateUserPreferences({ defaultAspectRatio: e.target.value as AspectRatio })
                        }
                        className="w-full h-10 rounded-[9px] bg-black border border-white/[0.14] px-3 text-[12.5px] text-white outline-none"
                      >
                        <option value="16:9">16:9 (YouTube / Querformat)</option>
                        <option value="9:16">9:16 (TikTok / Reels / Shorts)</option>
                        <option value="4:5">4:5 (Instagram Feed)</option>
                        <option value="1:1">1:1 (Quadrat)</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[12px] text-[#A1A1A1]">
                        {isDe ? 'Standard KI-Provider' : 'Default AI Provider'}
                      </label>
                      <select
                        value={userPreferences.defaultModelId}
                        onChange={(e) =>
                          updateUserPreferences({
                            defaultModelId: e.target.value as StudioEngineModelId,
                          })
                        }
                        className="w-full h-10 rounded-[9px] bg-black border border-white/[0.14] px-3 text-[12.5px] text-white outline-none"
                      >
                        {STUDIO_MODELS.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label} ({m.speedClass[lang]})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: LOCAL STORAGE & OPTIONAL SETTINGS SYNC */}
            {activeTab === 'data' && (
              <div className="rounded-[14px] bg-[#0A0A0A] border border-white/[0.10] p-5 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <h2 className="text-[17px] font-semibold text-white flex items-center gap-2">
                      <Cloud className="w-4 h-4 text-white" />
                      <span>{isDe ? 'Lokale Medien & optionale Sicherung' : 'Local Media & Optional Sync'}</span>
                    </h2>
                    <p className="text-[12.5px] text-[#888888] mt-1">
                      {isDe
                        ? 'Hochgeladene Videos, Bilder & Audios bleiben lokal in deinem Browser (IndexedDB). Mit Konto werden nur Projekt-Metadaten & Schnitt-Einstellungen gesichert.'
                        : 'Uploaded videos, images & audio files stay local in browser IndexedDB. Accounts optionally back up project metadata only.'}
                    </p>
                  </div>
                  <span className="font-mono text-[11px] px-2.5 py-1 rounded-full bg-black border border-white/[0.14] text-[#EDEDED] self-start shrink-0">
                    {cloudSyncStatus === 'syncing'
                      ? t('cloudSyncing')
                      : cloudSyncStatus === 'synced'
                      ? t('cloudSynced')
                      : isDe
                      ? 'Nur lokal'
                      : 'Local only'}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-[10px] bg-black border border-white/[0.09] p-3.5">
                    <div className="font-mono text-[10px] uppercase text-[#666666]">
                      {isDe ? 'Projekte' : 'Projects'}
                    </div>
                    <div className="text-lg font-semibold text-white mt-0.5">{savedProjects.length}</div>
                  </div>
                  <div className="rounded-[10px] bg-black border border-white/[0.09] p-3.5">
                    <div className="font-mono text-[10px] uppercase text-[#666666]">
                      {isDe ? 'Stil-Vorlagen' : 'Style Presets'}
                    </div>
                    <div className="text-lg font-semibold text-white mt-0.5">{styleVault.length}</div>
                  </div>
                  <div className="rounded-[10px] bg-black border border-white/[0.09] p-3.5">
                    <div className="font-mono text-[10px] uppercase text-[#666666]">
                      {isDe ? 'Medien (Lokal)' : 'Local Assets'}
                    </div>
                    <div className="text-lg font-semibold text-white mt-0.5">{mediaAssets.length}</div>
                  </div>
                </div>

                {lastCloudSyncAt && (
                  <div className="font-mono text-[11px] text-[#888888]">
                    {isDe ? 'Letzter Backup-Abgleich:' : 'Last settings backup:'}{' '}
                    {new Date(lastCloudSyncAt).toLocaleTimeString()}
                  </div>
                )}

                <div className="flex flex-wrap gap-2.5">
                  {isSignedIn && (
                    <>
                      <button
                        type="button"
                        onClick={() => syncWorkspaceToCloud()}
                        disabled={cloudSyncStatus === 'syncing'}
                        className="studio-btn-primary rounded-full px-4 h-10 text-[12.5px] font-semibold flex items-center gap-2"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>{t('cloudSyncNow')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => pullWorkspaceFromCloud()}
                        disabled={cloudSyncStatus === 'syncing'}
                        className="vercel-btn-secondary rounded-full px-4 h-10 text-[12.5px] font-medium flex items-center gap-2"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{isDe ? 'Einstellungen laden' : 'Restore Settings'}</span>
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={handleExportAllData}
                    className="vercel-btn-secondary rounded-full px-4 h-10 text-[12.5px] font-medium flex items-center gap-2"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isDe ? 'Projekte als JSON exportieren' : 'Download Backup JSON'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLegalModalOpen(true)}
                    className="vercel-btn-secondary rounded-full px-4 h-10 text-[12.5px] font-medium flex items-center gap-2"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>{isDe ? 'Datenschutz & Rechtliches' : 'Privacy & Legal'}</span>
                  </button>
                </div>

                <div className="pt-3 border-t border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="text-[13px] font-medium text-white">
                      {isDe ? 'Lokale Projekte zurücksetzen' : 'Clear Saved Projects'}
                    </div>
                    <div className="text-[11.5px] text-[#888888]">
                      {isDe
                        ? 'Entfernt gespeicherte lokale Projektstände aus diesem Browser.'
                        : 'Removes saved local project drafts from this browser.'}
                    </div>
                  </div>
                  {confirmClear ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await clearLocalStudioData();
                          setConfirmClear(false);
                        }}
                        className="px-3.5 h-9 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[12px] font-semibold"
                      >
                        {isDe ? 'Ja, wirklich löschen' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClear(false)}
                        className="vercel-btn-secondary px-3 h-9 rounded-full text-[12px]"
                      >
                        {isDe ? 'Abbrechen' : 'Cancel'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClear(true)}
                      className="vercel-btn-secondary rounded-full px-4 h-9 text-[12px] text-rose-300 flex items-center gap-1.5 self-start"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isDe ? 'Daten löschen' : 'Reset Data'}</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* TAB 5: AI PROVIDERS & MODULAR INTERFACE */}
            {activeTab === 'keys' && (
              <div className="rounded-[14px] bg-[#0A0A0A] border border-white/[0.10] p-5 sm:p-7 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
                  <div>
                    <h2 className="text-[17px] font-semibold text-white">
                      {isDe ? 'KI-Provider & API-Schlüssel' : 'AI Providers & API Keys'}
                    </h2>
                    <p className="text-[12.5px] text-[#888888] mt-1">
                      {isDe
                        ? 'Alle Provider implementieren dieselbe Schnittstelle analyzeAndPlanCuts() in lib/ai-engine.ts.'
                        : 'All providers implement the unified analyzeAndPlanCuts() interface in lib/ai-engine.ts.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setApiModalOpen(true)}
                    className="studio-btn-primary rounded-full px-4 h-9 text-[12px] font-semibold shrink-0"
                  >
                    {geminiConfig.groqApiKey || geminiConfig.apiKey
                      ? isDe
                        ? 'Keys verwalten'
                        : 'Manage Keys'
                      : isDe
                      ? 'API-Key verbinden'
                      : 'Connect API Key'}
                  </button>
                </div>

                <div className="space-y-2">
                  {STUDIO_MODELS.map((m) => {
                    const active = selectedEngineModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setSelectedEngineModel(m.id)}
                        className={`w-full rounded-[10px] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left border transition ${
                          active
                            ? 'bg-white/[0.07] border-white text-white'
                            : 'bg-black border-white/[0.09] hover:border-white/25'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[13.5px] font-semibold text-white">{m.label}</span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/[0.06] text-[#A1A1A1]">
                              {m.badge[lang]}
                            </span>
                            {active && (
                              <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white text-black font-semibold">
                                {isDe ? 'Aktiv' : 'Active'}
                              </span>
                            )}
                          </div>
                          <p className="text-[12px] text-[#888888] mt-0.5">{m.description[lang]}</p>
                        </div>
                      </button>
                    );
                  })}

                  <div className="rounded-[10px] bg-[#060607] border border-white/[0.08] px-4 py-3 flex items-start gap-2.5 text-[12px] text-[#A1A1A1]">
                    <Code2 className="w-4 h-4 text-white shrink-0 mt-0.5" />
                    <span>
                      <strong className="text-white font-mono">lib/ai-engine.ts:</strong>{' '}
                      {isDe
                        ? 'Eigene trainierte Modelle (ONNX / Transformers.js / HTTP-Endpoint) lassen sich direkt über registerAiProvider() ohne UI-Umbau anbinden.'
                        : 'Attach custom self-trained models (ONNX / Transformers.js / HTTP endpoint) via registerAiProvider() without touching UI code.'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </motion.section>
        </div>
      </main>

      <WaitlistModal open={waitlistOpen} onClose={() => setWaitlistOpen(false)} />
    </div>
  );
};
