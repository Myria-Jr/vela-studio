import { create } from 'zustand';
import {
  CAPTION_STYLE_PRESETS,
  CURATED_STYLE_VAULT,
  DEFAULT_COLOR_GRADE,
  SPEED_CURVE_PRESETS,
} from '../constants/presets';
import { audioScheduler } from '../engine/audioScheduler';
import { createInitialDemoAssets } from '../engine/demoMedia';
import { applyCompiledEDLToTracks } from '../engine/edlCompiler';
import { getTimelineDuration } from '../engine/exporter';
import {
  directPromptToEdlWithGemini,
  extractStyleDnaWithGemini,
} from '../engine/geminiBridge';
import {
  AiImpactStats,
  analyzeReferenceVideoLocally,
  compilePromptLocally,
  compileStyleDnaToEDL,
  computeAiImpactStats,
  detectSilenceGaps,
} from '../engine/localAiEngine';
import { importLocalMediaFile } from '../engine/mediaImport';
import { getAuthService } from '../auth/authService';
import {
  loadProjectsPersistent,
  loadStoredMediaAssets,
  loadStyleVaultPersistent,
  saveMediaAssetBlob,
  saveProjectsPersistent,
  saveStyleVaultPersistent,
} from '../services/storageService';
import {
  AppRoute,
  PendingVerification,
  SavedProjectSummary,
  UserAccount,
} from '../types/authAndProjects';
import {
  AiSubMode,
  AspectRatio,
  CaptionStyle,
  ColorGradeParams,
  FxType,
  HeadlineBadge,
  Keyframe,
  MediaAsset,
  ReframeSettings,
  SpeedCurve,
  TimelineClip,
  TimelineMarker,
  TimelineTool,
  TimelineTrack,
  TrackType,
  TransitionType,
} from '../types/editor';
import {
  AIChatMessage,
  CompiledEDL,
  ExecutionChecklistStep,
  GeminiConfig,
  StyleDNABlueprint,
} from '../types/edl';

interface HistorySnapshot {
  tracks: TimelineTrack[];
  aspectRatio: AspectRatio;
  selectedClipId: string | null;
}

function cloneSnapshot(
  tracks: TimelineTrack[],
  aspectRatio: AspectRatio,
  selectedClipId: string | null
): HistorySnapshot {
  return {
    aspectRatio,
    selectedClipId,
    tracks: tracks.map((t) => ({
      ...t,
      clips: t.clips.map((c) => ({
        ...c,
        transform: { ...c.transform },
        keyframes: c.keyframes.map((k) => ({ ...k })),
        speedCurve: {
          ...c.speedCurve,
          points: c.speedCurve.points.map((p) => ({ ...p })),
        },
        colorGrade: { ...c.colorGrade },
        captionWords: c.captionWords ? c.captionWords.map((w) => ({ ...w })) : undefined,
        captionStyle: c.captionStyle ? { ...c.captionStyle } : undefined,
      })),
    })),
  };
}

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function createInitialTracks(assets: MediaAsset[], assetId = 'asset-keynote-raw'): TimelineTrack[] {
  const mainAsset = assets.find((a) => a.id === assetId) || assets.find((a) => a.kind === 'video');
  const mainClip: TimelineClip[] = mainAsset
    ? [
        {
          id: uid('clip'),
          trackId: 'track-video-main',
          type: 'video-main',
          name: mainAsset.name.replace(/\.[^.]+$/, ''),
          assetId: mainAsset.id,
          startTime: 0,
          duration: mainAsset.duration,
          sourceIn: 0,
          sourceOut: mainAsset.duration,
          transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
          keyframes: [],
          speedCurve: { ...SPEED_CURVE_PRESETS.normal },
          freezeFrameAt: null,
          colorGrade: { ...DEFAULT_COLOR_GRADE },
          transitionIn: 'none',
          transitionDuration: 0,
          volume: 0.9,
          muted: false,
          fadeIn: 0,
          fadeOut: 0,
          aiOrigin: 'manual',
        },
      ]
    : [];

  return [
    {
      id: 'track-video-main',
      type: 'video-main',
      label: 'Primary Track',
      color: '#F5F5F7',
      muted: false,
      locked: false,
      hidden: false,
      clips: mainClip,
    },
    {
      id: 'track-video-overlay',
      type: 'video-overlay',
      label: 'B-Roll',
      color: '#D6D3CD',
      muted: false,
      locked: false,
      hidden: false,
      clips: [],
    },
    {
      id: 'track-captions',
      type: 'captions',
      label: 'Subtitles',
      color: '#C8BFA8',
      muted: false,
      locked: false,
      hidden: false,
      clips: [],
    },
    {
      id: 'track-fx',
      type: 'fx',
      label: 'Look / FX',
      color: '#A8A5A0',
      muted: false,
      locked: false,
      hidden: false,
      clips: [],
    },
    {
      id: 'track-audio-sfx',
      type: 'audio-sfx',
      label: 'Audio',
      color: '#8A8884',
      muted: false,
      locked: false,
      hidden: false,
      clips: [],
    },
  ];
}

const initialAssets = createInitialDemoAssets();
const initialTracks = createInitialTracks(initialAssets);

const PROJECTS_STORAGE_KEY = 'vela_studio_projects_v1';
const TUTORIAL_SEEN_KEY = 'vela_tutorial_seen_v1';

let autoSaveTimer: ReturnType<typeof setTimeout> | null = null;

function loadInitialSavedProjects(assets: MediaAsset[]): SavedProjectSummary[] {
  const keynoteThumb = assets[0]?.thumbnails[1] || '';
  const verticalThumb = assets[2]?.thumbnails[1] || assets[1]?.thumbnails[1] || '';
  const nowMs = Date.now();
  const defaults: SavedProjectSummary[] = [
    {
      id: 'proj-keynote-launch',
      name: 'Studio Reveal Assembly',
      updatedAt: 'Today',
      updatedAtMs: nowMs,
      aspectRatio: '16:9',
      durationSec: 18.0,
      thumbnail: keynoteThumb,
      aiSummary: 'Ready for Studio Director • 4 pauses flagged',
    },
    {
      id: 'proj-viral-reel',
      name: 'Vertical Creator Cut (9:16)',
      updatedAt: 'Yesterday',
      updatedAtMs: nowMs - 86_400_000,
      aspectRatio: '9:16',
      durationSec: 14.0,
      thumbnail: verticalThumb,
      aiSummary: 'TikTok Storyteller preset ready',
    },
  ];
  try {
    const raw = localStorage.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as SavedProjectSummary[];
    return parsed.length > 0 ? parsed : defaults;
  } catch {
    return defaults;
  }
}

export type ActiveMobileSheet = 'none' | 'ai' | 'clone' | 'media' | 'inspector' | 'export';

export interface EditorState {
  // Multi-view app navigation & auth
  currentRoute: AppRoute;
  currentUser: UserAccount | null;
  pendingVerification: PendingVerification | null;
  authMode: 'signin' | 'signup';
  savedProjects: SavedProjectSummary[];
  currentProjectId: string;

  // Studio Project State
  projectName: string;
  aspectRatio: AspectRatio;
  fps: number;
  mediaAssets: MediaAsset[];
  tracks: TimelineTrack[];
  past: HistorySnapshot[];
  future: HistorySnapshot[];

  // Transport & Stage
  isPlaying: boolean;
  playheadTime: number;
  loop: boolean;
  masterVolume: number;
  ambientColors: [string, string];
  showSafeZones: boolean;
  comparison: {
    enabled: boolean;
    mode: 'ai-edit' | 'raw-original' | 'split';
    splitPct: number;
    holdOriginal: boolean;
  };

  // Clutter-free AI-First UI Controls
  isManualTimelineOpen: boolean;
  isAiSheetOpen: boolean;
  activeMobileSheet: ActiveMobileSheet;
  isInspectorOpen: boolean;
  aiSubMode: AiSubMode;
  isApiModalOpen: boolean;
  isExportModalOpen: boolean;
  cursorLensEnabled: boolean;
  isTutorialOpen: boolean;
  isHelpModalOpen: boolean;

  // Persistent Library, Auto-Save & Pro Controls
  saveStatus: 'saved' | 'saving' | 'idle';
  headlineBadge: HeadlineBadge;
  reframe: ReframeSettings;
  markers: TimelineMarker[];
  audioClarityEnabled: boolean;
  autoDuckingEnabled: boolean;

  // Timeline UI
  activeTool: TimelineTool;
  zoomPxPerSec: number;
  magneticSnap: boolean;
  autoRipple: boolean;
  selectedClipId: string | null;
  snapGuideTime: number | null;

  // AI Director & Style DNA
  styleVault: StyleDNABlueprint[];
  referenceAssetId: string | null;
  targetAssetId: string | null;
  activeStyleDna: StyleDNABlueprint | null;
  matchIntensity: number;
  isScanningDna: boolean;
  dnaScanProgress: number;
  dnaScanStage: string;

  aiMessages: AIChatMessage[];
  isAiExecuting: boolean;
  liveChecklist: ExecutionChecklistStep[];
  lastAppliedEdl: CompiledEDL | null;
  aiImpactStats: AiImpactStats | null;

  geminiConfig: GeminiConfig;

  // Navigation & Auth Actions
  setRoute: (route: AppRoute) => void;
  setAuthMode: (mode: 'signin' | 'signup') => void;
  tryDemoInstantly: () => void;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  verifyEmailWithCode: (code: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signInWithGoogle: (profileOverride?: { name: string; email: string }) => Promise<void>;
  signOutUser: () => Promise<void>;
  createNewAiProject: (title?: string, assetId?: string, ratio?: AspectRatio) => void;
  openSavedProject: (projectId: string) => void;
  renameSavedProject: (projectId: string, newName: string) => void;
  duplicateSavedProject: (projectId: string) => void;
  deleteSavedProject: (projectId: string) => void;
  saveCurrentProjectToHub: (capturedThumb?: string) => void;
  triggerAutoSave: () => void;
  hydrateFromPersistentStorage: () => Promise<void>;

  // Studio UI Toggles
  setProjectName: (name: string) => void;
  setAspectRatio: (ratio: AspectRatio) => void;
  setIsPlaying: (playing: boolean) => void;
  togglePlayback: () => void;
  setPlayheadTime: (t: number) => void;
  stepFrame: (dir: -1 | 1) => void;
  setLoop: (loop: boolean) => void;
  setMasterVolume: (v: number) => void;
  setAmbientColors: (colors: [string, string]) => void;
  setShowSafeZones: (v: boolean) => void;
  setComparisonMode: (mode: 'ai-edit' | 'raw-original' | 'split') => void;
  setComparisonSplitPct: (pct: number) => void;
  setHoldOriginal: (v: boolean) => void;

  setManualTimelineOpen: (open: boolean) => void;
  setAiSheetOpen: (open: boolean) => void;
  setActiveMobileSheet: (sheet: ActiveMobileSheet) => void;
  setInspectorOpen: (open: boolean) => void;
  setAiSubMode: (mode: AiSubMode) => void;
  setApiModalOpen: (open: boolean) => void;
  setExportModalOpen: (open: boolean) => void;

  setActiveTool: (tool: TimelineTool) => void;
  setZoomPxPerSec: (px: number) => void;
  setMagneticSnap: (v: boolean) => void;
  setAutoRipple: (v: boolean) => void;
  selectClip: (clipId: string | null) => void;
  setSnapGuideTime: (t: number | null) => void;

  undo: () => void;
  redo: () => void;
  pushHistory: () => void;

  // Media & Clip Operations
  uploadFiles: (files: FileList | File[]) => Promise<MediaAsset[]>;
  setPrimaryRawVideo: (assetId: string) => void;
  addAssetToTimeline: (assetId: string, targetTrackType?: TrackType, startTime?: number) => void;
  addFxClipToTimeline: (fxType: FxType, label: string) => void;
  splitClipAtTime: (clipId: string, time: number) => void;
  splitSelectedAtPlayhead: () => void;
  deleteClip: (clipId: string, ripple?: boolean) => void;
  duplicateClip: (clipId: string) => void;
  freezeFrameClip: (clipId: string) => void;
  moveClip: (clipId: string, newStartTime: number, commitHistory?: boolean) => void;
  trimClipEdge: (clipId: string, edge: 'left' | 'right', newTime: number, commitHistory?: boolean) => void;
  updateClipProps: (clipId: string, patch: Partial<TimelineClip>, commitHistory?: boolean) => void;
  updateClipColorGrade: (clipId: string, gradePatch: Partial<ColorGradeParams>, commitHistory?: boolean) => void;
  applyLutToMainOrSelected: (lutGrade: Partial<ColorGradeParams>) => void;
  applyTransitionToSelectedOrAll: (transition: TransitionType, duration: number) => void;
  addOrUpdateKeyframe: (clipId: string, kf: Omit<Keyframe, 'id'>) => void;
  deleteKeyframe: (clipId: string, keyframeId: string) => void;
  updateClipSpeedCurve: (clipId: string, curve: SpeedCurve) => void;
  updateAllCaptionStyles: (stylePatch: Partial<CaptionStyle>) => void;
  toggleTrackMute: (trackId: string) => void;
  toggleTrackHidden: (trackId: string) => void;
  toggleTrackLock: (trackId: string) => void;

  // AI Workflows
  setReferenceAssetId: (id: string | null) => void;
  setTargetAssetId: (id: string | null) => void;
  loadDemoStylePair: () => void;
  scanReferenceStyleDna: () => Promise<void>;
  toggleDnaDomain: (domain: 'pacing' | 'motion' | 'color' | 'captions' | 'audio') => void;
  setMatchIntensity: (v: number) => void;
  applyActiveStyleDna: () => Promise<void>;
  saveActiveStyleDnaToVault: () => void;
  loadVaultPresetAsActive: (dna: StyleDNABlueprint) => void;

  runAiDirectorPrompt: (prompt: string) => Promise<void>;
  runSmartRemoveSilences: () => Promise<void>;
  runSmartAutoReframe: (
    ratio?: AspectRatio,
    fillMode?: ReframeSettings['fillMode'],
    focusX?: number,
    focusY?: number
  ) => void;
  runAutoGenerateCaptions: (presetId?: string) => void;

  setHeadlineBadge: (patch: Partial<HeadlineBadge>) => void;
  setReframe: (patch: Partial<ReframeSettings>) => void;
  addMarker: (time: number, label?: string, kind?: TimelineMarker['kind']) => void;
  removeMarker: (id: string) => void;
  setAudioClarityEnabled: (enabled: boolean) => void;
  setAutoDuckingEnabled: (enabled: boolean) => void;
  setTutorialOpen: (open: boolean) => void;
  completeTutorial: () => void;
  setHelpModalOpen: (open: boolean) => void;

  updateGeminiConfig: (patch: Partial<GeminiConfig>) => void;
  setCursorLensEnabled: (enabled: boolean) => void;
}

const initialSession = getAuthService().getCurrentSession();

export const useEditorStore = create<EditorState>((set, get) => ({
  currentRoute: 'landing',
  currentUser: initialSession,
  pendingVerification: null,
  authMode: 'signup',
  savedProjects: loadInitialSavedProjects(initialAssets),
  currentProjectId: 'proj-keynote-launch',

  projectName: 'Hardware Reveal Assembly',
  aspectRatio: '16:9',
  fps: 30,
  mediaAssets: initialAssets,
  tracks: initialTracks,
  past: [],
  future: [],

  isPlaying: false,
  playheadTime: 0,
  loop: true,
  masterVolume: 0.85,
  ambientColors: ['rgba(205,212,226,0.20)', 'rgba(188,162,130,0.16)'],
  showSafeZones: false,
  comparison: {
    enabled: false,
    mode: 'ai-edit',
    splitPct: 50,
    holdOriginal: false,
  },

  isManualTimelineOpen: false,
  isAiSheetOpen: false,
  activeMobileSheet: 'none',
  isInspectorOpen: false,
  aiSubMode: 'prompt',
  isApiModalOpen: false,
  isExportModalOpen: false,
  cursorLensEnabled: true,
  isTutorialOpen:
    typeof window !== 'undefined' ? !localStorage.getItem(TUTORIAL_SEEN_KEY) : false,
  isHelpModalOpen: false,

  saveStatus: 'saved',
  headlineBadge: { enabled: false, tag: 'LEAK // UPDATE', text: 'BREAKING PATCH NOTES' },
  reframe: { fillMode: 'fit', focusX: 0, focusY: 0 },
  markers: [],
  audioClarityEnabled: true,
  autoDuckingEnabled: true,

  activeTool: 'select',
  zoomPxPerSec: 54,
  magneticSnap: true,
  autoRipple: true,
  selectedClipId: initialTracks[0]?.clips[0]?.id || null,
  snapGuideTime: null,

  styleVault: CURATED_STYLE_VAULT,
  referenceAssetId: 'asset-viral-reference',
  targetAssetId: 'asset-keynote-raw',
  activeStyleDna: null,
  matchIntensity: 0.9,
  isScanningDna: false,
  dnaScanProgress: 0,
  dnaScanStage: '',

  aiMessages: [
    {
      id: 'msg-welcome',
      role: 'assistant',
      timestamp: 'Ready',
      content:
        'Describe the cut you want or select a finishing recipe below. Studio Director handles pacing, breath-aware trims, framing curves, filmic color, subtitles, and audio balance.',
    },
  ],
  isAiExecuting: false,
  liveChecklist: [],
  lastAppliedEdl: null,
  aiImpactStats: null,

  geminiConfig: {
    apiKey: '',
    model: 'gemini-4-hydrogen',
    connected: false,
  },

  setRoute: (currentRoute) => {
    if (get().isPlaying && currentRoute !== 'studio') {
      get().setIsPlaying(false);
    }
    set({ currentRoute });
  },

  setAuthMode: (authMode) => set({ authMode }),

  tryDemoInstantly: () => {
    const guestUser: UserAccount = get().currentUser || {
      id: 'guest-demo',
      name: 'Guest Creator',
      email: 'demo@vela.studio',
      emailVerified: true,
      isGuest: true,
      provider: 'guest',
      createdAt: new Date().toISOString(),
    };
    const seenTutorial =
      typeof window !== 'undefined' && Boolean(localStorage.getItem(TUTORIAL_SEEN_KEY));
    set({
      currentUser: guestUser,
      currentRoute: 'studio',
      isManualTimelineOpen: false,
      isAiSheetOpen: true,
      aiSubMode: 'prompt',
      playheadTime: 0,
      isTutorialOpen: !seenTutorial,
    });
  },

  signUpWithEmail: async (name, email, password) => {
    const res = await getAuthService().signUp(name, email, password);
    set({
      currentUser: res.user,
      pendingVerification: res.verification,
    });
  },

  verifyEmailWithCode: async (code) => {
    const pending = get().pendingVerification;
    if (!pending) throw new Error('No pending verification found.');
    const verifiedUser = await getAuthService().verifyEmailCode(pending.email, code);
    set({
      currentUser: verifiedUser,
      pendingVerification: null,
      currentRoute: 'hub',
    });
  },

  resendVerificationEmail: async () => {
    const pending = get().pendingVerification;
    if (!pending) return;
    const next = await getAuthService().resendVerificationCode(pending.email);
    set({ pendingVerification: next });
  },

  signInWithEmail: async (email, password) => {
    const res = await getAuthService().signIn(email, password);
    if (res.needsVerification && res.verification) {
      set({
        currentUser: res.user,
        pendingVerification: res.verification,
      });
      return;
    }
    set({
      currentUser: res.user,
      pendingVerification: null,
      currentRoute: 'hub',
    });
  },

  signInWithGoogle: async (profileOverride) => {
    const user = await getAuthService().signInWithGoogle(profileOverride);
    set({
      currentUser: user,
      pendingVerification: null,
      currentRoute: 'hub',
    });
  },

  signOutUser: async () => {
    await getAuthService().signOut();
    if (get().isPlaying) get().setIsPlaying(false);
    set({
      currentUser: null,
      pendingVerification: null,
      currentRoute: 'landing',
    });
  },

  createNewAiProject: (title = 'Untitled Edit', assetId = 'asset-keynote-raw', ratio = '16:9') => {
    const state = get();
    if (state.isPlaying) state.setIsPlaying(false);
    const freshTracks = createInitialTracks(state.mediaAssets, assetId);
    const newId = uid('proj');
    const asset = state.mediaAssets.find((a) => a.id === assetId) || state.mediaAssets[0];
    const nowMs = Date.now();
    const summary: SavedProjectSummary = {
      id: newId,
      name: title,
      updatedAt: 'Just now',
      updatedAtMs: nowMs,
      aspectRatio: ratio,
      durationSec: asset?.duration || 18,
      thumbnail: asset?.thumbnails[0] || '',
      aiSummary: 'Ready for Studio Director',
      tracks: freshTracks,
      headlineBadge: { enabled: false, tag: 'LEAK // UPDATE', text: 'BREAKING PATCH NOTES' },
      reframe: { fillMode: 'fit', focusX: 0, focusY: 0 },
      markers: [],
      audioClarity: true,
      autoDucking: true,
    };
    const nextProjects = [summary, ...state.savedProjects];
    saveProjectsPersistent(nextProjects).catch(() => {});
    set({
      currentProjectId: newId,
      projectName: title,
      aspectRatio: ratio,
      tracks: freshTracks,
      past: [],
      future: [],
      playheadTime: 0,
      selectedClipId: freshTracks[0]?.clips[0]?.id || null,
      targetAssetId: asset?.id || null,
      savedProjects: nextProjects,
      currentRoute: 'studio',
      isManualTimelineOpen: false,
      isAiSheetOpen: true,
      aiImpactStats: null,
      lastAppliedEdl: null,
      headlineBadge: { enabled: false, tag: 'LEAK // UPDATE', text: 'BREAKING PATCH NOTES' },
      reframe: { fillMode: 'fit', focusX: 0, focusY: 0 },
      markers: [],
      saveStatus: 'saved',
    });
  },

  openSavedProject: (projectId) => {
    const state = get();
    if (state.isPlaying) state.setIsPlaying(false);
    const proj = state.savedProjects.find((p) => p.id === projectId);
    if (!proj) return;
    const tracksToLoad =
      proj.tracks && proj.tracks.length > 0
        ? proj.tracks
        : createInitialTracks(
            state.mediaAssets,
            proj.aspectRatio === '9:16' ? 'asset-vertical-creator' : 'asset-keynote-raw'
          );
    set({
      currentProjectId: proj.id,
      projectName: proj.name,
      aspectRatio: proj.aspectRatio,
      tracks: tracksToLoad,
      headlineBadge: proj.headlineBadge || {
        enabled: false,
        tag: 'LEAK // UPDATE',
        text: 'BREAKING PATCH NOTES',
      },
      reframe: proj.reframe || { fillMode: 'fit', focusX: 0, focusY: 0 },
      markers: proj.markers || [],
      audioClarityEnabled: proj.audioClarity ?? true,
      autoDuckingEnabled: proj.autoDucking ?? true,
      past: [],
      future: [],
      playheadTime: 0,
      selectedClipId: tracksToLoad[0]?.clips[0]?.id || null,
      currentRoute: 'studio',
      isManualTimelineOpen: false,
      aiImpactStats: null,
      saveStatus: 'saved',
    });
  },

  renameSavedProject: (projectId, newName) => {
    const clean = newName.trim();
    if (!clean) return;
    const state = get();
    const next = state.savedProjects.map((p) =>
      p.id === projectId ? { ...p, name: clean, updatedAt: 'Just now', updatedAtMs: Date.now() } : p
    );
    saveProjectsPersistent(next).catch(() => {});
    set({
      savedProjects: next,
      projectName: state.currentProjectId === projectId ? clean : state.projectName,
    });
  },

  duplicateSavedProject: (projectId) => {
    const state = get();
    const src = state.savedProjects.find((p) => p.id === projectId);
    if (!src) return;
    const copy: SavedProjectSummary = {
      ...src,
      id: uid('proj'),
      name: `${src.name} (Copy)`,
      updatedAt: 'Just now',
      updatedAtMs: Date.now(),
    };
    const next = [copy, ...state.savedProjects];
    saveProjectsPersistent(next).catch(() => {});
    set({ savedProjects: next });
  },

  deleteSavedProject: (projectId) => {
    const next = get().savedProjects.filter((p) => p.id !== projectId);
    saveProjectsPersistent(next).catch(() => {});
    set({ savedProjects: next });
  },

  saveCurrentProjectToHub: (capturedThumb) => {
    const state = get();
    const dur = getTimelineDuration(state.tracks);
    const mainAssetId = state.tracks.find((t) => t.type === 'video-main')?.clips[0]?.assetId;
    const thumb =
      capturedThumb ||
      state.mediaAssets.find((a) => a.id === mainAssetId)?.thumbnails[0] ||
      state.mediaAssets[0]?.thumbnails[0] ||
      '';
    const aiLabel = state.aiImpactStats
      ? `${state.aiImpactStats.cutsCount} cuts • ${state.aiImpactStats.styleLabel}`
      : state.lastAppliedEdl?.title || 'Manual Studio Draft';

    const existingIdx = state.savedProjects.findIndex((p) => p.id === state.currentProjectId);
    const updatedItem: SavedProjectSummary = {
      id: state.currentProjectId,
      name: state.projectName,
      updatedAt: 'Just now',
      updatedAtMs: Date.now(),
      aspectRatio: state.aspectRatio,
      durationSec: Number(dur.toFixed(1)),
      thumbnail: thumb,
      aiSummary: aiLabel,
      tracks: state.tracks,
      headlineBadge: state.headlineBadge,
      markers: state.markers,
      reframe: state.reframe,
      audioClarity: state.audioClarityEnabled,
      autoDucking: state.autoDuckingEnabled,
    };

    const nextList =
      existingIdx >= 0
        ? state.savedProjects.map((p, i) => (i === existingIdx ? updatedItem : p))
        : [updatedItem, ...state.savedProjects];
    saveProjectsPersistent(nextList).catch(() => {});
    set({ savedProjects: nextList, saveStatus: 'saved' });
  },

  triggerAutoSave: () => {
    set({ saveStatus: 'saving' });
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      get().saveCurrentProjectToHub();
    }, 650);
  },

  hydrateFromPersistentStorage: async () => {
    try {
      const [storedProjects, storedStyles, storedMedia] = await Promise.all([
        loadProjectsPersistent(),
        loadStyleVaultPersistent(),
        loadStoredMediaAssets(),
      ]);
      set((s) => {
        const mergedMedia =
          storedMedia.length > 0
            ? [...storedMedia, ...s.mediaAssets.filter((m) => !storedMedia.some((sm) => sm.id === m.id))]
            : s.mediaAssets;
        return {
          mediaAssets: mergedMedia,
          savedProjects: storedProjects && storedProjects.length > 0 ? storedProjects : s.savedProjects,
          styleVault: storedStyles && storedStyles.length > 0 ? storedStyles : s.styleVault,
        };
      });
    } catch {
      // Safe fallback to defaults
    }
  },

  setProjectName: (projectName) => {
    set({ projectName });
    get().triggerAutoSave();
  },
  setAspectRatio: (aspectRatio) => {
    get().pushHistory();
    set({ aspectRatio });
    get().triggerAutoSave();
  },

  setIsPlaying: (isPlaying) => {
    const state = get();
    if (isPlaying) {
      const isRaw = state.comparison.mode === 'raw-original' || state.comparison.holdOriginal;
      const mainAssetId = state.tracks.find((t) => t.type === 'video-main')?.clips[0]?.assetId;
      const rawAsset =
        state.mediaAssets.find((a) => a.id === mainAssetId) ||
        state.mediaAssets.find((a) => a.kind === 'video');
      const dur = isRaw ? rawAsset?.duration || 18 : getTimelineDuration(state.tracks);
      const startFrom = state.playheadTime >= dur - 0.05 ? 0 : state.playheadTime;
      if (startFrom !== state.playheadTime) set({ playheadTime: startFrom });
      audioScheduler.start(state.tracks, state.mediaAssets, startFrom, state.masterVolume, isRaw, {
        audioClarity: state.audioClarityEnabled,
        autoDucking: state.autoDuckingEnabled,
      });
      set({ isPlaying: true });
    } else {
      audioScheduler.stop();
      set({ isPlaying: false });
    }
  },

  togglePlayback: () => {
    const state = get();
    state.setIsPlaying(!state.isPlaying);
  },

  setPlayheadTime: (t) => {
    const state = get();
    const clamped = Math.max(0, t);
    const isRaw = state.comparison.mode === 'raw-original' || state.comparison.holdOriginal;
    if (state.isPlaying) {
      audioScheduler.start(state.tracks, state.mediaAssets, clamped, state.masterVolume, isRaw, {
        audioClarity: state.audioClarityEnabled,
        autoDucking: state.autoDuckingEnabled,
      });
    }
    set({ playheadTime: clamped });
  },

  stepFrame: (dir) => {
    const state = get();
    if (state.isPlaying) state.setIsPlaying(false);
    const next = Math.max(0, state.playheadTime + dir * (1 / state.fps));
    set({ playheadTime: Number(next.toFixed(4)) });
  },

  setLoop: (loop) => set({ loop }),
  setMasterVolume: (masterVolume) => {
    set({ masterVolume });
    const s = get();
    audioScheduler.resyncIfPlaying(
      s.tracks,
      s.mediaAssets,
      s.playheadTime,
      masterVolume,
      s.comparison.mode === 'raw-original' || s.comparison.holdOriginal
    );
  },

  setAmbientColors: (ambientColors) => set({ ambientColors }),
  setShowSafeZones: (showSafeZones) => set({ showSafeZones }),

  setComparisonMode: (mode) => {
    set((s) => ({
      comparison: {
        ...s.comparison,
        enabled: mode === 'split',
        mode,
      },
    }));
    const s = get();
    audioScheduler.resyncIfPlaying(
      s.tracks,
      s.mediaAssets,
      s.playheadTime,
      s.masterVolume,
      mode === 'raw-original' || s.comparison.holdOriginal
    );
  },

  setComparisonSplitPct: (splitPct) =>
    set((s) => ({
      comparison: { ...s.comparison, splitPct: Math.max(5, Math.min(95, splitPct)) },
    })),

  setHoldOriginal: (holdOriginal) => {
    set((s) => ({ comparison: { ...s.comparison, holdOriginal } }));
    const s = get();
    audioScheduler.resyncIfPlaying(
      s.tracks,
      s.mediaAssets,
      s.playheadTime,
      s.masterVolume,
      holdOriginal || s.comparison.mode === 'raw-original'
    );
  },

  setManualTimelineOpen: (isManualTimelineOpen) => set({ isManualTimelineOpen }),
  setAiSheetOpen: (isAiSheetOpen) => set({ isAiSheetOpen }),
  setActiveMobileSheet: (activeMobileSheet) => set({ activeMobileSheet }),
  setInspectorOpen: (isInspectorOpen) => set({ isInspectorOpen }),
  setAiSubMode: (aiSubMode) => set({ aiSubMode, isAiSheetOpen: true }),
  setApiModalOpen: (isApiModalOpen) => set({ isApiModalOpen }),
  setExportModalOpen: (isExportModalOpen) => set({ isExportModalOpen }),

  setActiveTool: (activeTool) => set({ activeTool }),
  setZoomPxPerSec: (zoomPxPerSec) => set({ zoomPxPerSec: Math.max(20, Math.min(180, zoomPxPerSec)) }),
  setMagneticSnap: (magneticSnap) => set({ magneticSnap }),
  setAutoRipple: (autoRipple) => set({ autoRipple }),
  selectClip: (selectedClipId) => set({ selectedClipId }),
  setSnapGuideTime: (snapGuideTime) => set({ snapGuideTime }),

  pushHistory: () => {
    const { tracks, aspectRatio, selectedClipId, past } = get();
    const snap = cloneSnapshot(tracks, aspectRatio, selectedClipId);
    set({
      past: [...past.slice(-39), snap],
      future: [],
    });
    get().triggerAutoSave();
  },

  undo: () => {
    const { past, future, tracks, aspectRatio, selectedClipId } = get();
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    const currentSnap = cloneSnapshot(tracks, aspectRatio, selectedClipId);
    set({
      tracks: prev.tracks,
      aspectRatio: prev.aspectRatio,
      selectedClipId: prev.selectedClipId,
      past: past.slice(0, -1),
      future: [currentSnap, ...future],
    });
    const s = get();
    audioScheduler.resyncIfPlaying(s.tracks, s.mediaAssets, s.playheadTime, s.masterVolume);
  },

  redo: () => {
    const { past, future, tracks, aspectRatio, selectedClipId } = get();
    if (future.length === 0) return;
    const next = future[0];
    const currentSnap = cloneSnapshot(tracks, aspectRatio, selectedClipId);
    set({
      tracks: next.tracks,
      aspectRatio: next.aspectRatio,
      selectedClipId: next.selectedClipId,
      past: [...past, currentSnap],
      future: future.slice(1),
    });
    const s = get();
    audioScheduler.resyncIfPlaying(s.tracks, s.mediaAssets, s.playheadTime, s.masterVolume);
  },

  uploadFiles: async (files) => {
    const arr = Array.from(files);
    const imported: MediaAsset[] = [];
    for (const f of arr) {
      const asset = await importLocalMediaFile(f);
      imported.push(asset);
      saveMediaAssetBlob(asset).catch(() => {});
    }
    set((s) => ({ mediaAssets: [...imported, ...s.mediaAssets] }));
    return imported;
  },

  setPrimaryRawVideo: (assetId) => {
    const state = get();
    const asset = state.mediaAssets.find((a) => a.id === assetId && a.kind === 'video');
    if (!asset) return;
    state.pushHistory();
    const freshTracks = createInitialTracks(state.mediaAssets, asset.id);
    let detectedRatio = state.aspectRatio;
    if (asset.width > 0 && asset.height > 0) {
      const r = asset.width / asset.height;
      detectedRatio = r < 0.68 ? '9:16' : r < 0.9 ? '4:5' : r <= 1.15 ? '1:1' : '16:9';
    }
    set({
      tracks: freshTracks,
      aspectRatio: detectedRatio,
      reframe: { fillMode: 'fit', focusX: 0, focusY: 0 },
      targetAssetId: asset.id,
      selectedClipId: freshTracks[0]?.clips[0]?.id || null,
      playheadTime: 0,
      aiImpactStats: null,
    });
    audioScheduler.resyncIfPlaying(freshTracks, state.mediaAssets, 0, state.masterVolume);
    state.triggerAutoSave();
  },

  addAssetToTimeline: (assetId, targetTrackType, startTime) => {
    const state = get();
    const asset = state.mediaAssets.find((a) => a.id === assetId);
    if (!asset) return;
    state.pushHistory();

    const resolvedTrackType: TrackType =
      targetTrackType || (asset.kind === 'audio' ? 'audio-sfx' : 'video-main');

    const nextTracks = state.tracks.map((tr) => {
      if (tr.type !== resolvedTrackType) return tr;
      const trackEnd = tr.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
      const insertAt = typeof startTime === 'number' ? startTime : trackEnd;
      const newClip: TimelineClip = {
        id: uid('clip'),
        trackId: tr.id,
        type: tr.type,
        name: asset.name.replace(/\.[^.]+$/, ''),
        assetId: asset.id,
        startTime: Number(insertAt.toFixed(3)),
        duration: Number(asset.duration.toFixed(3)),
        sourceIn: 0,
        sourceOut: Number(asset.duration.toFixed(3)),
        transform:
          resolvedTrackType === 'video-overlay'
            ? { scale: 0.38, x: 220, y: -150, rotation: 0, opacity: 1, borderRadius: 24 }
            : { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
        keyframes: [],
        speedCurve: { ...SPEED_CURVE_PRESETS.normal },
        freezeFrameAt: null,
        colorGrade: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionDuration: 0,
        volume: asset.sfxKind === 'music-bed' ? 0.5 : 0.85,
        muted: false,
        fadeIn: 0.05,
        fadeOut: 0.1,
        duckUnderSpeech: asset.sfxKind === 'music-bed',
        aiOrigin: 'manual',
      };
      return { ...tr, clips: [...tr.clips, newClip] };
    });

    const added = nextTracks.find((t) => t.type === resolvedTrackType)?.clips.slice(-1)[0];
    set({ tracks: nextTracks, selectedClipId: added?.id || state.selectedClipId });
    audioScheduler.resyncIfPlaying(nextTracks, state.mediaAssets, state.playheadTime, state.masterVolume);
  },

  addFxClipToTimeline: (fxType, label) => {
    const state = get();
    state.pushHistory();
    const startAt = state.playheadTime;
    const dur = 3.0;
    const fxId = uid('fx');
    const nextTracks = state.tracks.map((tr) => {
      if (tr.type !== 'fx') return tr;
      const newFx: TimelineClip = {
        id: fxId,
        trackId: tr.id,
        type: 'fx',
        name: label,
        startTime: Number(startAt.toFixed(2)),
        duration: dur,
        sourceIn: 0,
        sourceOut: dur,
        transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: 0 },
        keyframes: [],
        speedCurve: { ...SPEED_CURVE_PRESETS.normal },
        colorGrade: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionDuration: 0,
        volume: 0,
        muted: false,
        fadeIn: 0,
        fadeOut: 0,
        fxType,
        fxIntensity: 0.72,
        aiOrigin: 'manual',
      };
      return { ...tr, clips: [...tr.clips, newFx] };
    });
    set({ tracks: nextTracks, selectedClipId: fxId });
  },

  splitClipAtTime: (clipId, time) => {
    const state = get();
    let targetClip: TimelineClip | undefined;
    for (const tr of state.tracks) {
      const found = tr.clips.find((c) => c.id === clipId);
      if (found) {
        targetClip = found;
        break;
      }
    }
    if (!targetClip) return;
    const offset = time - targetClip.startTime;
    if (offset < 0.15 || offset > targetClip.duration - 0.15) return;

    state.pushHistory();
    const splitRatio = offset / targetClip.duration;
    const srcSplit = targetClip.sourceIn + (targetClip.sourceOut - targetClip.sourceIn) * splitRatio;

    const leftClip: TimelineClip = {
      ...targetClip,
      duration: Number(offset.toFixed(3)),
      sourceOut: Number(srcSplit.toFixed(3)),
    };
    const rightClip: TimelineClip = {
      ...targetClip,
      id: uid('clip'),
      startTime: Number(time.toFixed(3)),
      duration: Number((targetClip.duration - offset).toFixed(3)),
      sourceIn: Number(srcSplit.toFixed(3)),
      keyframes: targetClip.keyframes
        .filter((k) => k.timeOffset >= offset)
        .map((k) => ({ ...k, id: uid('kf'), timeOffset: k.timeOffset - offset })),
    };

    const nextTracks = state.tracks.map((tr) => ({
      ...tr,
      clips: tr.clips.flatMap((c) => (c.id === clipId ? [leftClip, rightClip] : [c])),
    }));
    set({ tracks: nextTracks, selectedClipId: rightClip.id });
  },

  splitSelectedAtPlayhead: () => {
    const state = get();
    const { selectedClipId, playheadTime, tracks } = state;
    if (selectedClipId) {
      state.splitClipAtTime(selectedClipId, playheadTime);
      return;
    }
    const main = tracks.find((t) => t.type === 'video-main');
    const under = main?.clips.find(
      (c) => playheadTime > c.startTime + 0.15 && playheadTime < c.startTime + c.duration - 0.15
    );
    if (under) state.splitClipAtTime(under.id, playheadTime);
  },

  deleteClip: (clipId, ripple) => {
    const state = get();
    const useRipple = ripple ?? state.autoRipple;
    let deletedClip: TimelineClip | undefined;
    for (const tr of state.tracks) {
      const f = tr.clips.find((c) => c.id === clipId);
      if (f) {
        deletedClip = f;
        break;
      }
    }
    if (!deletedClip) return;

    state.pushHistory();
    const nextTracks = state.tracks.map((tr) => {
      if (tr.id !== deletedClip!.trackId) return tr;
      const remaining = tr.clips.filter((c) => c.id !== clipId);
      if (!useRipple) return { ...tr, clips: remaining };
      return {
        ...tr,
        clips: remaining.map((c) =>
          c.startTime > deletedClip!.startTime
            ? { ...c, startTime: Number(Math.max(0, c.startTime - deletedClip!.duration).toFixed(3)) }
            : c
        ),
      };
    });

    set({
      tracks: nextTracks,
      selectedClipId: state.selectedClipId === clipId ? null : state.selectedClipId,
    });
    audioScheduler.resyncIfPlaying(nextTracks, state.mediaAssets, state.playheadTime, state.masterVolume);
  },

  duplicateClip: (clipId) => {
    const state = get();
    let target: TimelineClip | undefined;
    for (const tr of state.tracks) {
      const f = tr.clips.find((c) => c.id === clipId);
      if (f) {
        target = f;
        break;
      }
    }
    if (!target) return;
    state.pushHistory();

    const copy: TimelineClip = {
      ...target,
      id: uid('clip'),
      name: `${target.name} (Copy)`,
      startTime: Number((target.startTime + target.duration).toFixed(3)),
      keyframes: target.keyframes.map((k) => ({ ...k, id: uid('kf') })),
    };

    const nextTracks = state.tracks.map((tr) => {
      if (tr.id !== target!.trackId) return tr;
      const shifted = tr.clips.map((c) =>
        c.startTime >= target!.startTime + target!.duration - 0.01
          ? { ...c, startTime: Number((c.startTime + target!.duration).toFixed(3)) }
          : c
      );
      return { ...tr, clips: [...shifted, copy] };
    });

    set({ tracks: nextTracks, selectedClipId: copy.id });
  },

  freezeFrameClip: (clipId) => {
    const state = get();
    let target: TimelineClip | undefined;
    for (const tr of state.tracks) {
      const f = tr.clips.find((c) => c.id === clipId);
      if (f) {
        target = f;
        break;
      }
    }
    if (!target) return;
    state.pushHistory();

    const freezeOffset = Math.max(0, Math.min(target.duration, state.playheadTime - target.startTime));
    const srcTime =
      target.sourceIn +
      (freezeOffset / Math.max(0.05, target.duration)) * (target.sourceOut - target.sourceIn);

    const freezeClip: TimelineClip = {
      ...target,
      id: uid('freeze'),
      name: `${target.name} [Freeze]`,
      startTime: Number((target.startTime + target.duration).toFixed(3)),
      duration: 2.0,
      freezeFrameAt: Number(srcTime.toFixed(3)),
      keyframes: [
        { id: uid('kf'), timeOffset: 0, property: 'scale', value: 1.0, easing: 'apple-spring' },
        { id: uid('kf'), timeOffset: 1.8, property: 'scale', value: 1.08, easing: 'apple-spring' },
      ],
      muted: true,
    };

    const nextTracks = state.tracks.map((tr) => {
      if (tr.id !== target!.trackId) return tr;
      const shifted = tr.clips.map((c) =>
        c.startTime >= target!.startTime + target!.duration - 0.01
          ? { ...c, startTime: Number((c.startTime + 2.0).toFixed(3)) }
          : c
      );
      return { ...tr, clips: [...shifted, freezeClip] };
    });
    set({ tracks: nextTracks, selectedClipId: freezeClip.id });
  },

  moveClip: (clipId, newStartTime, commitHistory = false) => {
    if (commitHistory) get().pushHistory();
    const clamped = Math.max(0, Number(newStartTime.toFixed(3)));
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => (c.id === clipId ? { ...c, startTime: clamped } : c)),
      })),
    }));
  },

  trimClipEdge: (clipId, edge, newTime, commitHistory = false) => {
    if (commitHistory) get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => {
          if (c.id !== clipId) return c;
          if (edge === 'left') {
            const maxStart = c.startTime + c.duration - 0.35;
            const nextStart = Math.max(0, Math.min(maxStart, newTime));
            const delta = nextStart - c.startTime;
            return {
              ...c,
              startTime: Number(nextStart.toFixed(3)),
              duration: Number((c.duration - delta).toFixed(3)),
              sourceIn: Number(Math.max(0, c.sourceIn + delta).toFixed(3)),
            };
          } else {
            const nextDur = Math.max(0.35, newTime - c.startTime);
            const delta = nextDur - c.duration;
            return {
              ...c,
              duration: Number(nextDur.toFixed(3)),
              sourceOut: Number(Math.max(c.sourceIn + 0.35, c.sourceOut + delta).toFixed(3)),
            };
          }
        }),
      })),
    }));
  },

  updateClipProps: (clipId, patch, commitHistory = true) => {
    if (commitHistory) get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
      })),
    }));
    const s = get();
    audioScheduler.resyncIfPlaying(s.tracks, s.mediaAssets, s.playheadTime, s.masterVolume);
  },

  updateClipColorGrade: (clipId, gradePatch, commitHistory = false) => {
    if (commitHistory) get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) =>
          c.id === clipId ? { ...c, colorGrade: { ...c.colorGrade, ...gradePatch } } : c
        ),
      })),
    }));
  },

  applyLutToMainOrSelected: (lutGrade) => {
    const state = get();
    state.pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => {
          if (s.selectedClipId && c.id === s.selectedClipId) {
            return { ...c, colorGrade: { ...DEFAULT_COLOR_GRADE, ...c.colorGrade, ...lutGrade } };
          }
          if (!s.selectedClipId && tr.type === 'video-main') {
            return { ...c, colorGrade: { ...DEFAULT_COLOR_GRADE, ...c.colorGrade, ...lutGrade } };
          }
          return c;
        }),
      })),
    }));
  },

  applyTransitionToSelectedOrAll: (transition, duration) => {
    const state = get();
    state.pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => {
        if (tr.type !== 'video-main') return tr;
        return {
          ...tr,
          clips: tr.clips.map((c, idx) => {
            if (s.selectedClipId) {
              return c.id === s.selectedClipId
                ? { ...c, transitionIn: transition, transitionDuration: duration }
                : c;
            }
            return idx > 0 ? { ...c, transitionIn: transition, transitionDuration: duration } : c;
          }),
        };
      }),
    }));
  },

  addOrUpdateKeyframe: (clipId, kf) => {
    get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => {
          if (c.id !== clipId) return c;
          const existingIdx = c.keyframes.findIndex(
            (item) => item.property === kf.property && Math.abs(item.timeOffset - kf.timeOffset) < 0.08
          );
          const nextKfs = [...c.keyframes];
          if (existingIdx >= 0) {
            nextKfs[existingIdx] = { ...nextKfs[existingIdx], ...kf };
          } else {
            nextKfs.push({ ...kf, id: uid('kf') });
          }
          return { ...c, keyframes: nextKfs };
        }),
      })),
    }));
  },

  deleteKeyframe: (clipId, keyframeId) => {
    get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) =>
          c.id === clipId ? { ...c, keyframes: c.keyframes.filter((k) => k.id !== keyframeId) } : c
        ),
      })),
    }));
  },

  updateClipSpeedCurve: (clipId, curve) => {
    get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.map((c) => (c.id === clipId ? { ...c, speedCurve: curve } : c)),
      })),
    }));
  },

  updateAllCaptionStyles: (stylePatch) => {
    get().pushHistory();
    set((s) => ({
      tracks: s.tracks.map((tr) =>
        tr.type === 'captions'
          ? {
              ...tr,
              clips: tr.clips.map((c) => ({
                ...c,
                captionStyle: {
                  ...(c.captionStyle || CAPTION_STYLE_PRESETS['hormozi-pop']),
                  ...stylePatch,
                },
              })),
            }
          : tr
      ),
    }));
  },

  toggleTrackMute: (trackId) => {
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, muted: !t.muted } : t)),
    }));
    const s = get();
    audioScheduler.resyncIfPlaying(s.tracks, s.mediaAssets, s.playheadTime, s.masterVolume);
  },

  toggleTrackHidden: (trackId) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, hidden: !t.hidden } : t)),
    })),

  toggleTrackLock: (trackId) =>
    set((s) => ({
      tracks: s.tracks.map((t) => (t.id === trackId ? { ...t, locked: !t.locked } : t)),
    })),

  setReferenceAssetId: (referenceAssetId) => set({ referenceAssetId }),
  setTargetAssetId: (targetAssetId) => set({ targetAssetId }),

  loadDemoStylePair: () => {
    set({
      referenceAssetId: 'asset-viral-reference',
      targetAssetId: 'asset-keynote-raw',
      activeStyleDna: null,
    });
  },

  scanReferenceStyleDna: async () => {
    const state = get();
    const refAsset =
      state.mediaAssets.find((a) => a.id === state.referenceAssetId) ||
      state.mediaAssets.find((a) => a.id === 'asset-viral-reference') ||
      state.mediaAssets[0];
    if (!refAsset) return;

    set({
      isScanningDna: true,
      dnaScanProgress: 8,
      dnaScanStage: 'Scanning reference frame rhythm & audio...',
    });

    try {
      let blueprint: StyleDNABlueprint;
      if (state.geminiConfig.connected && state.geminiConfig.apiKey.trim()) {
        blueprint = await extractStyleDnaWithGemini(
          refAsset,
          state.geminiConfig,
          (pct, stage) => set({ dnaScanProgress: pct, dnaScanStage: stage })
        );
      } else {
        blueprint = await analyzeReferenceVideoLocally(refAsset, (pct, stage) =>
          set({ dnaScanProgress: pct, dnaScanStage: stage })
        );
      }

      set({
        activeStyleDna: blueprint,
        isScanningDna: false,
        dnaScanProgress: 100,
        dnaScanStage: 'Reference Style Blueprint Ready',
      });
    } catch {
      const blueprint = await analyzeReferenceVideoLocally(refAsset, (pct, stage) =>
        set({ dnaScanProgress: pct, dnaScanStage: stage })
      );
      set({
        activeStyleDna: blueprint,
        isScanningDna: false,
        dnaScanProgress: 100,
        dnaScanStage: 'Reference Style Ready (Local Engine)',
      });
    }
  },

  toggleDnaDomain: (domain) =>
    set((s) => {
      if (!s.activeStyleDna) return s;
      return {
        activeStyleDna: {
          ...s.activeStyleDna,
          [domain]: {
            ...s.activeStyleDna[domain],
            enabled: !s.activeStyleDna[domain].enabled,
          },
        },
      };
    }),

  setMatchIntensity: (matchIntensity) => set({ matchIntensity }),

  applyActiveStyleDna: async () => {
    const state = get();
    if (!state.activeStyleDna) return;
    state.pushHistory();

    const targetAsset =
      state.mediaAssets.find((a) => a.id === state.targetAssetId) ||
      state.mediaAssets.find((a) => a.kind === 'video');

    let baseTracks = state.tracks;
    if (targetAsset) {
      baseTracks = createInitialTracks(state.mediaAssets, targetAsset.id);
    }

    const edl = compileStyleDnaToEDL(state.activeStyleDna, state.matchIntensity, targetAsset);
    const {
      tracks: updatedTracks,
      aspectRatio: nextRatio,
      headlineBadge: nextBadge,
      markers: nextMarkers,
    } = applyCompiledEDLToTracks(
      baseTracks,
      state.mediaAssets,
      edl,
      state.aspectRatio
    );

    const firstMain = updatedTracks.find((t) => t.type === 'video-main')?.clips[0]?.id || null;
    const stats = computeAiImpactStats(targetAsset?.duration || 18, updatedTracks);

    set((s) => ({
      tracks: updatedTracks,
      aspectRatio: nextRatio,
      headlineBadge: nextBadge ?? s.headlineBadge,
      markers: nextMarkers ?? s.markers,
      selectedClipId: firstMain,
      playheadTime: 0,
      lastAppliedEdl: edl,
      aiImpactStats: stats,
      comparison: { ...s.comparison, mode: 'ai-edit', enabled: false },
      aiMessages: [
        ...s.aiMessages,
        {
          id: uid('msg'),
          role: 'assistant',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          content: `Matched "${state.activeStyleDna!.name}" (${Math.round(state.matchIntensity * 100)}% blend) onto your footage.`,
          edl,
          checklist: edl.executionSteps.map((st) => ({ ...st, status: 'done' as const })),
        },
      ],
    }));

    audioScheduler.resyncIfPlaying(
      updatedTracks,
      state.mediaAssets,
      0,
      state.masterVolume,
      false,
      { audioClarity: state.audioClarityEnabled, autoDucking: state.autoDuckingEnabled }
    );
    state.triggerAutoSave();
  },

  saveActiveStyleDnaToVault: () => {
    const state = get();
    if (!state.activeStyleDna) return;
    const exists = state.styleVault.some((v) => v.id === state.activeStyleDna!.id);
    if (exists) return;
    const nextVault = [state.activeStyleDna, ...state.styleVault];
    saveStyleVaultPersistent(nextVault).catch(() => {});
    set({ styleVault: nextVault });
  },

  loadVaultPresetAsActive: (dna) => {
    set({
      activeStyleDna: {
        ...dna,
        pacing: { ...dna.pacing },
        motion: { ...dna.motion },
        color: { ...dna.color, grade: { ...dna.color.grade } },
        captions: { ...dna.captions, style: { ...dna.captions.style } },
        audio: { ...dna.audio },
      },
      aiSubMode: 'style-dna',
      isAiSheetOpen: true,
      currentRoute: 'studio',
    });
  },

  runAiDirectorPrompt: async (prompt) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    const state = get();
    state.pushHistory();

    const userMsg: AIChatMessage = {
      id: uid('msg'),
      role: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      content: trimmed,
    };

    set((s) => ({
      aiMessages: [...s.aiMessages, userMsg],
      isAiExecuting: true,
      liveChecklist: [{ id: 'init', label: 'Analyzing video & audio rhythm...', status: 'running' }],
    }));

    const mainAsset =
      state.mediaAssets.find(
        (a) => a.id === state.tracks.find((t) => t.type === 'video-main')?.clips[0]?.assetId
      ) || state.mediaAssets.find((a) => a.kind === 'video');

    let compiled: CompiledEDL;
    let interactionId = state.geminiConfig.lastInteractionId;

    if (state.geminiConfig.connected && state.geminiConfig.apiKey.trim()) {
      try {
        const res = await directPromptToEdlWithGemini(
          trimmed,
          mainAsset,
          state.tracks,
          state.aspectRatio,
          state.geminiConfig
        );
        compiled = res.edl;
        interactionId = res.interactionId || interactionId;
      } catch {
        compiled = compilePromptLocally(trimmed, mainAsset, state.tracks, state.aspectRatio);
      }
    } else {
      compiled = compilePromptLocally(trimmed, mainAsset, state.tracks, state.aspectRatio);
    }

    const steps = compiled.executionSteps.map((st) => ({ ...st }));
    for (let i = 0; i < steps.length; i++) {
      steps[i].status = 'running';
      set({ liveChecklist: steps.map((s) => ({ ...s })) });
      await new Promise((r) => setTimeout(r, 150));
      steps[i].status = 'done';
      set({ liveChecklist: steps.map((s) => ({ ...s })) });
    }

    const latest = get();
    const {
      tracks: updatedTracks,
      aspectRatio: nextRatio,
      headlineBadge: nextBadge,
      markers: nextMarkers,
    } = applyCompiledEDLToTracks(
      latest.tracks,
      latest.mediaAssets,
      compiled,
      latest.aspectRatio
    );

    const firstMain = updatedTracks.find((t) => t.type === 'video-main')?.clips[0]?.id || null;
    const stats = computeAiImpactStats(mainAsset?.duration || 18, updatedTracks);

    const assistantMsg: AIChatMessage = {
      id: uid('msg'),
      role: 'assistant',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      content: compiled.reasoning,
      edl: compiled,
      checklist: steps.map((s) => ({ ...s, status: 'done' })),
    };

    set((s) => ({
      tracks: updatedTracks,
      aspectRatio: nextRatio,
      headlineBadge: nextBadge ?? s.headlineBadge,
      markers: nextMarkers ?? s.markers,
      selectedClipId: firstMain,
      isAiExecuting: false,
      liveChecklist: [],
      lastAppliedEdl: compiled,
      aiImpactStats: stats,
      comparison: { ...s.comparison, mode: 'ai-edit', enabled: false },
      geminiConfig: { ...s.geminiConfig, lastInteractionId: interactionId },
      aiMessages: [...s.aiMessages, assistantMsg],
    }));

    audioScheduler.resyncIfPlaying(
      updatedTracks,
      latest.mediaAssets,
      0,
      latest.masterVolume,
      false,
      { audioClarity: latest.audioClarityEnabled, autoDucking: latest.autoDuckingEnabled }
    );
    get().triggerAutoSave();
  },

  runSmartRemoveSilences: async () => {
    const state = get();
    const mainTr = state.tracks.find((t) => t.type === 'video-main');
    const firstClip = mainTr?.clips[0];
    const asset =
      state.mediaAssets.find((a) => a.id === firstClip?.assetId) ||
      state.mediaAssets.find((a) => a.kind === 'video');
    if (!asset) return;

    const gaps = detectSilenceGaps(asset, -36, 0.25);
    if (gaps.length === 0) return;

    state.pushHistory();
    const edl: CompiledEDL = {
      id: uid('edl-sil'),
      title: 'Auto-Silence Removal',
      reasoning: `Trimmed ${gaps.length} silent air gaps via Web Audio RMS analysis.`,
      engine: 'local-neural',
      executionSteps: [
        { id: 's1', label: `Detected ${gaps.length} dead-air gaps`, status: 'done' },
        { id: 's2', label: 'Ripple-trimmed main timeline', status: 'done' },
      ],
      operations: [
        {
          op: 'slice_and_remove_ranges',
          description: `Remove ${gaps.length} silence gaps`,
          removeRanges: gaps.map((g) => ({ start: g.start, end: g.end })),
        },
      ],
    };

    const { tracks: updatedTracks } = applyCompiledEDLToTracks(
      state.tracks,
      state.mediaAssets,
      edl,
      state.aspectRatio
    );
    const stats = computeAiImpactStats(asset.duration, updatedTracks);
    set({
      tracks: updatedTracks,
      playheadTime: 0,
      lastAppliedEdl: edl,
      aiImpactStats: stats,
    });
    audioScheduler.resyncIfPlaying(updatedTracks, state.mediaAssets, 0, state.masterVolume);
  },

  runSmartAutoReframe: (ratio = '9:16', fillMode = 'fit', focusX = 0, focusY = 0) => {
    const state = get();
    state.pushHistory();
    const edl: CompiledEDL = {
      id: uid('edl-reframe'),
      title: `Smart Reframe (${ratio})`,
      reasoning: `Reframed subject composition to ${ratio} canvas (${fillMode === 'fit' ? '100% full frame' : 'edge fill'}).`,
      engine: 'local-neural',
      executionSteps: [{ id: 'rf1', label: `Reframed to ${ratio}`, status: 'done' }],
      operations: [
        {
          op: 'auto_reframe',
          description: `Reframe stage to ${ratio}`,
          aspectRatio: ratio,
          focusX,
          focusY,
          scaleBoost: 1.0,
        },
      ],
    };
    const { tracks: updatedTracks, aspectRatio: nextRatio } = applyCompiledEDLToTracks(
      state.tracks,
      state.mediaAssets,
      edl,
      state.aspectRatio
    );
    set({
      tracks: updatedTracks,
      aspectRatio: nextRatio,
      reframe: { fillMode, focusX, focusY },
      lastAppliedEdl: edl,
    });
    state.triggerAutoSave();
  },

  runAutoGenerateCaptions: (presetId = 'tiktok-storyteller') => {
    const state = get();
    state.pushHistory();
    const preset = CAPTION_STYLE_PRESETS[presetId] || CAPTION_STYLE_PRESETS['tiktok-storyteller'];
    const edl: CompiledEDL = {
      id: uid('edl-cap'),
      title: `Auto-Captions (${presetId})`,
      reasoning: 'Generated word-synced dynamic subtitles aligned to active dialogue clips.',
      engine: 'local-neural',
      executionSteps: [{ id: 'c1', label: 'Synced word-level captions', status: 'done' }],
      operations: [
        {
          op: 'generate_captions',
          description: `Generate ${presetId} captions`,
          style: preset,
        },
      ],
    };
    const { tracks: updatedTracks } = applyCompiledEDLToTracks(
      state.tracks,
      state.mediaAssets,
      edl,
      state.aspectRatio
    );
    const mainAsset = state.mediaAssets.find((a) => a.kind === 'video');
    set({
      tracks: updatedTracks,
      lastAppliedEdl: edl,
      aiImpactStats: computeAiImpactStats(mainAsset?.duration || 18, updatedTracks),
    });
  },

  setHeadlineBadge: (patch) => {
    set((s) => ({ headlineBadge: { ...s.headlineBadge, ...patch } }));
    get().triggerAutoSave();
  },

  setReframe: (patch) => {
    set((s) => ({ reframe: { ...s.reframe, ...patch } }));
    get().triggerAutoSave();
  },

  addMarker: (time, label, kind = 'manual') => {
    set((s) => ({
      markers: [
        ...s.markers,
        {
          id: uid('mrk'),
          time: Number(Math.max(0, time).toFixed(2)),
          label: label?.trim() || `Highlight ${s.markers.length + 1}`,
          kind,
        },
      ].sort((a, b) => a.time - b.time),
    }));
    get().triggerAutoSave();
  },

  removeMarker: (id) => {
    set((s) => ({ markers: s.markers.filter((m) => m.id !== id) }));
    get().triggerAutoSave();
  },

  setAudioClarityEnabled: (audioClarityEnabled) => {
    set({ audioClarityEnabled });
    const s = get();
    audioScheduler.resyncIfPlaying(
      s.tracks,
      s.mediaAssets,
      s.playheadTime,
      s.masterVolume,
      s.comparison.mode === 'raw-original' || s.comparison.holdOriginal,
      { audioClarity: audioClarityEnabled, autoDucking: s.autoDuckingEnabled }
    );
    s.triggerAutoSave();
  },

  setAutoDuckingEnabled: (autoDuckingEnabled) => {
    set({ autoDuckingEnabled });
    const s = get();
    audioScheduler.resyncIfPlaying(
      s.tracks,
      s.mediaAssets,
      s.playheadTime,
      s.masterVolume,
      s.comparison.mode === 'raw-original' || s.comparison.holdOriginal,
      { audioClarity: s.audioClarityEnabled, autoDucking: autoDuckingEnabled }
    );
    s.triggerAutoSave();
  },

  setTutorialOpen: (isTutorialOpen) => set({ isTutorialOpen }),

  completeTutorial: () => {
    try {
      localStorage.setItem(TUTORIAL_SEEN_KEY, '1');
    } catch {
      // Ignore
    }
    set({ isTutorialOpen: false });
  },

  setHelpModalOpen: (isHelpModalOpen) => set({ isHelpModalOpen }),

  updateGeminiConfig: (patch) =>
    set((s) => ({
      geminiConfig: { ...s.geminiConfig, ...patch },
    })),

  setCursorLensEnabled: (cursorLensEnabled) => set({ cursorLensEnabled }),
}));
