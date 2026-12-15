import { create } from 'zustand';
import {
  canExportSpec,
  normalizeEngineModel,
  normalizePlanTier,
  PlanTier,
  StudioEngineModelId,
} from '../billing/plans';
import {
  CAPTION_STYLE_PRESETS,
  CURATED_STYLE_VAULT,
  DEFAULT_COLOR_GRADE,
  SPEED_CURVE_PRESETS,
} from '../constants/presets';
import {
  AttachmentRole,
  CutPlan,
  CutPlanStats,
  RenderJobState,
} from '../bridge/cutPlan.types';
import { computeCutPlanStats, mapSourceToOutputSnap } from '../bridge/cutPlanSchema';
import { cutPlanToTracks } from '../bridge/cutPlanToTimeline';
import {
  MissingApiKeyError,
  PipelineStageKey,
  PipelineStageState,
  PipelineStageStatus,
  planCutWithBridge,
} from '../bridge/geminiCutPlanner';
import type { AudioAnalysisMeta } from '../../lib/ai-engine';
import {
  classifiedSegmentsToCutPlan,
  summarizeCounts,
  type VelaClassificationSummary,
  type VelaCutLabel,
} from '../../lib/velaOnnxEngine';
import { computeViralScore } from '../../lib/velaChatOrchestrator';
import { useVelaSettingsStore } from './useVelaSettingsStore';
import {
  createOverlayBannerAsset,
  createSpeed2xBadgeAsset,
  fetchBrollImageAsset,
} from '../engine/velaGraphicAssets';
import { audioScheduler } from '../engine/audioScheduler';
import { evictCachedMediaElement } from '../engine/compositor';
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
import { importLocalMediaFile, revokeMediaAssetResources } from '../engine/mediaImport';
import { generateImageAsset, generateIntroCardAsset } from '../engine/imageGenerator';
import {
  cancelActiveFfmpegRender,
  renderTimelineWithFfmpeg,
} from '../render/ffmpegEngine';
import { getAuthService, updateCloudUserProfile } from '../auth/authService';
import {
  deleteCloudWorkspace,
  loadCloudWorkspace,
  resolveApiBase,
  saveCloudWorkspace,
} from '../services/cloudSyncService';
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
  UserPreferences,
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
  ChatAttachmentRef,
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

const PREFS_STORAGE_KEY = 'vela_user_prefs_v1';

const DEFAULT_USER_PREFERENCES: UserPreferences = {
  defaultAspectRatio: '16:9',
  defaultCaptionPreset: 'tiktok-storyteller',
  defaultModelId: 'vela-v5-onnx',
  autoClarity: true,
  autoDucking: true,
  cloudAutoSync: true,
};

function createInitialPipelineStages(): PipelineStageState[] {
  return [
    { key: 'extract', label: 'Audio extrahieren', detail: 'Wartet…', status: 'pending', progressPct: 0 },
    { key: 'transcribe', label: 'Transkribieren', detail: 'Wartet…', status: 'pending', progressPct: 0 },
    { key: 'model', label: 'Vela AI v5 ONNX', detail: 'Wartet…', status: 'pending', progressPct: 0 },
    { key: 'plan', label: 'Schnitte planen', detail: 'Wartet…', status: 'pending', progressPct: 0 },
    { key: 'render', label: 'Video rendern', detail: 'Bereit für FFmpeg.wasm', status: 'pending', progressPct: 0 },
  ];
}

function loadInitialUserPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PREFERENCES;
    return { ...DEFAULT_USER_PREFERENCES, ...(JSON.parse(raw) as Partial<UserPreferences>) };
  } catch {
    return DEFAULT_USER_PREFERENCES;
  }
}

export interface EditorState {
  // Multi-view app navigation & auth
  currentRoute: AppRoute;
  currentUser: UserAccount | null;
  pendingVerification: PendingVerification | null;
  authMode: 'signin' | 'signup';
  userPreferences: UserPreferences;
  cloudSyncStatus: 'synced' | 'syncing' | 'local-only' | 'error';
  lastCloudSyncAt: number | null;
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
  enableLoudnorm: boolean;
  enableSfxTransitions: boolean;
  enableAnimatedCaptions: boolean;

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

  // Schnitt-Bridge (Chat Attachments + CutPlan + Vela v5 ONNX + FFmpeg Background Render)
  chatAttachments: ChatAttachmentRef[];
  activeCutPlan: CutPlan | null;
  cutPlansById: Record<
    string,
    {
      plan: CutPlan;
      stats: CutPlanStats;
      engine: 'gemini-bridge' | 'local-neural';
    }
  >;
  velaClassificationsById: Record<
    string,
    {
      summary: VelaClassificationSummary;
      viralScore: { score: number; breakdown: string };
      mainAssetId: string;
      audioMeta: AudioAnalysisMeta;
      prompt: string;
      refs: import('../bridge/cutPlan.types').BridgeAssetRef[];
      cutPlanId: string;
      speedBadgeAssetId?: string;
      bannerAssetIdsBySegIdx: Record<number, string>;
      brollAssetIdsBySegIdx: Record<number, string>;
      isUpdating?: boolean;
    }
  >;
  modelDownloadState: {
    active: boolean;
    progressPct: number;
    file: string;
    status: string;
  } | null;
  renderJob: RenderJobState;
  pipelineStages: PipelineStageState[];
  pipelineProgressPct: number;
  mediaUploadError: string | null;
  missingKeyPrompt: {
    message: string;
    promptText: string;
    attachments: ChatAttachmentRef[];
  } | null;

  geminiConfig: GeminiConfig;
  groqServerConfigured: boolean;

  currentPlan: PlanTier;
  dailyCutCount: number;
  selectedEngineModel: StudioEngineModelId;
  isPricingModalOpen: boolean;
  isLegalModalOpen: boolean;

  setPlanTier: (tier: PlanTier) => void;
  setSelectedEngineModel: (model: StudioEngineModelId) => boolean;
  setPricingModalOpen: (open: boolean) => void;
  setLegalModalOpen: (open: boolean) => void;
  clearMediaUploadError: () => void;
  clearMissingKeyPrompt: () => void;
  retryLastWithLocalDsp: () => Promise<void>;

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
  updateUserProfile: (patch: { name?: string; avatarUrl?: string }) => Promise<void>;
  updateUserPreferences: (patch: Partial<UserPreferences>) => void;
  syncWorkspaceToCloud: () => Promise<boolean>;
  pullWorkspaceFromCloud: () => Promise<boolean>;
  clearLocalStudioData: () => Promise<void>;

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
  deleteMediaAsset: (assetId: string) => void;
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
  runCompleteReferenceCut: () => Promise<void>;
  saveActiveStyleDnaToVault: () => void;
  loadVaultPresetAsActive: (dna: StyleDNABlueprint) => void;

  runAiDirectorPrompt: (prompt: string) => Promise<void>;
  addChatAttachments: (files: FileList | File[]) => Promise<ChatAttachmentRef[]>;
  attachExistingAssetToChat: (assetId: string, role?: AttachmentRole) => void;
  removeChatAttachment: (assetId: string) => void;
  cycleChatAttachmentRole: (assetId: string) => void;
  clearChatAttachments: () => void;
  runCutBridge: (prompt?: string) => Promise<void>;
  updateVelaSegmentLabel: (
    classificationId: string,
    segmentIndex: number,
    newLabel: VelaCutLabel
  ) => Promise<void>;
  seekToVelaSegment: (classificationId: string, segmentIndex: number) => void;
  startFfmpegRender: (opts?: {
    resolution?: '720p' | '1080p' | '4k';
    fps?: 24 | 30 | 60;
    autoDownload?: boolean;
  }) => Promise<void>;
  cancelFfmpegRender: () => void;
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
  setEnableLoudnorm: (enabled: boolean) => void;
  setEnableSfxTransitions: (enabled: boolean) => void;
  setEnableAnimatedCaptions: (enabled: boolean) => void;
  toggle916AutoReframe: () => void;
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
  userPreferences: loadInitialUserPreferences(),
  cloudSyncStatus: initialSession && !initialSession.isGuest ? 'synced' : 'local-only',
  lastCloudSyncAt: null,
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
  cursorLensEnabled: false,
  isTutorialOpen:
    typeof window !== 'undefined' ? !localStorage.getItem(TUTORIAL_SEEN_KEY) : false,
  isHelpModalOpen: false,

  saveStatus: 'saved',
  headlineBadge: { enabled: false, tag: 'LEAK // UPDATE', text: 'BREAKING PATCH NOTES' },
  reframe: { fillMode: 'fit', focusX: 0, focusY: 0 },
  markers: [],
  audioClarityEnabled: true,
  autoDuckingEnabled: true,
  enableLoudnorm: true,
  enableSfxTransitions: true,
  enableAnimatedCaptions: true,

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
        'Lade dein Video (ideal bis ca. 5 Min. / 1080p), Bilder oder Musik in die Studio Konsole. Vela extrahiert die Audiospur, plant Schnitte über lib/ai-engine.ts und exportiert lokal via FFmpeg.wasm.',
    },
  ],
  isAiExecuting: false,
  liveChecklist: [],
  lastAppliedEdl: null,
  aiImpactStats: null,

  chatAttachments: [],
  activeCutPlan: null,
  cutPlansById: {},
  velaClassificationsById: {},
  modelDownloadState: null,
  renderJob: {
    status: 'idle',
    progress: 0,
    engine: null,
    message: '',
  },
  pipelineStages: createInitialPipelineStages(),
  pipelineProgressPct: 0,
  mediaUploadError: null,
  missingKeyPrompt: null,

  geminiConfig: {
    apiKey: '',
    groqApiKey: '',
    hfToken: '',
    model: 'gemini-4-hydrogen',
    connected: false,
  },
  groqServerConfigured: false,

  currentPlan: 'free',
  dailyCutCount: 0,
  selectedEngineModel: 'vela-v5-onnx',
  isPricingModalOpen: false,
  isLegalModalOpen: false,

  setPlanTier: (currentPlan) => {
    set({ currentPlan: normalizePlanTier(currentPlan) });
  },

  clearMediaUploadError: () => set({ mediaUploadError: null }),
  clearMissingKeyPrompt: () => set({ missingKeyPrompt: null }),
  retryLastWithLocalDsp: async () => {
    const info = get().missingKeyPrompt;
    set({
      selectedEngineModel: 'local-dsp',
      missingKeyPrompt: null,
    });
    if (info) {
      set((s) => ({
        chatAttachments: info.attachments.length > 0 ? info.attachments : s.chatAttachments,
      }));
      await get().runCutBridge(info.promptText);
    }
  },

  setSelectedEngineModel: (model) => {
    const normalized = normalizeEngineModel(model);
    set({ selectedEngineModel: normalized, missingKeyPrompt: null });
    return true;
  },

  setPricingModalOpen: (isPricingModalOpen) => set({ isPricingModalOpen }),
  setLegalModalOpen: (isLegalModalOpen) => set({ isLegalModalOpen }),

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
      cloudSyncStatus: 'syncing',
      currentRoute: 'hub',
    });
    await get().pullWorkspaceFromCloud();
    await get().syncWorkspaceToCloud();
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
      cloudSyncStatus: 'syncing',
      currentRoute: 'hub',
    });
    await get().pullWorkspaceFromCloud();
  },

  signInWithGoogle: async (profileOverride) => {
    const user = await getAuthService().signInWithGoogle(profileOverride);
    set({
      currentUser: user,
      pendingVerification: null,
      cloudSyncStatus: 'syncing',
      currentRoute: 'hub',
    });
    const pulled = await get().pullWorkspaceFromCloud();
    if (!pulled) {
      await get().syncWorkspaceToCloud();
    }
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
    const stateAfter = get();
    if (
      stateAfter.currentUser &&
      !stateAfter.currentUser.isGuest &&
      stateAfter.currentUser.emailVerified &&
      stateAfter.userPreferences.cloudAutoSync
    ) {
      void stateAfter.syncWorkspaceToCloud();
    }
  },

  triggerAutoSave: () => {
    set({ saveStatus: 'saving' });
    if (autoSaveTimer) clearTimeout(autoSaveTimer);
    autoSaveTimer = setTimeout(() => {
      get().saveCurrentProjectToHub();
    }, 650);
  },

  updateUserProfile: async (patch) => {
    const user = get().currentUser;
    if (!user) return;
    const updatedCloud = await updateCloudUserProfile(user.email, patch);
    set((s) => ({
      currentUser: updatedCloud || (s.currentUser ? { ...s.currentUser, ...patch } : null),
    }));
  },

  updateUserPreferences: (patch) => {
    const next = { ...get().userPreferences, ...patch };
    try {
      localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage error
    }
    set((s) => ({
      userPreferences: next,
      selectedEngineModel: patch.defaultModelId ?? s.selectedEngineModel,
      audioClarityEnabled: patch.autoClarity ?? s.audioClarityEnabled,
      autoDuckingEnabled: patch.autoDucking ?? s.autoDuckingEnabled,
    }));
    if (get().currentUser && !get().currentUser?.isGuest) {
      void get().syncWorkspaceToCloud();
    }
  },

  syncWorkspaceToCloud: async () => {
    const s = get();
    if (!s.currentUser || s.currentUser.isGuest || !s.currentUser.emailVerified) {
      set({ cloudSyncStatus: 'local-only' });
      return false;
    }
    set({ cloudSyncStatus: 'syncing' });
    const res = await saveCloudWorkspace(s.currentUser.email, {
      projects: s.savedProjects,
      styleVault: s.styleVault,
      preferences: s.userPreferences,
      currentPlan: s.currentPlan,
    });
    if (res.ok) {
      set({ cloudSyncStatus: 'synced', lastCloudSyncAt: res.syncedAtMs || Date.now() });
      return true;
    }
    set({ cloudSyncStatus: 'error' });
    return false;
  },

  pullWorkspaceFromCloud: async () => {
    const s = get();
    if (!s.currentUser || s.currentUser.isGuest || !s.currentUser.emailVerified) return false;
    set({ cloudSyncStatus: 'syncing' });
    const cloud = await loadCloudWorkspace(s.currentUser.email);
    if (!cloud) {
      set({ cloudSyncStatus: 'local-only' });
      return false;
    }
    set((prev) => {
      const mergedProjects = new Map<string, SavedProjectSummary>();
      for (const lp of prev.savedProjects) mergedProjects.set(lp.id, lp);
      for (const cp of cloud.projects || []) {
        const existing = mergedProjects.get(cp.id);
        if (!existing || (cp.updatedAtMs || 0) >= (existing.updatedAtMs || 0)) {
          mergedProjects.set(cp.id, cp);
        }
      }
      const nextProjects = Array.from(mergedProjects.values()).sort(
        (a, b) => (b.updatedAtMs || 0) - (a.updatedAtMs || 0)
      );
      const nextVault =
        cloud.styleVault && cloud.styleVault.length > 0 ? cloud.styleVault : prev.styleVault;
      const nextPrefs = cloud.preferences
        ? { ...prev.userPreferences, ...cloud.preferences }
        : prev.userPreferences;
      saveProjectsPersistent(nextProjects).catch(() => {});
      saveStyleVaultPersistent(nextVault).catch(() => {});
      return {
        savedProjects: nextProjects,
        styleVault: nextVault,
        userPreferences: {
          ...nextPrefs,
          defaultModelId: normalizeEngineModel(nextPrefs.defaultModelId),
        },
        currentPlan: normalizePlanTier(cloud.currentPlan),
        cloudSyncStatus: 'synced',
        lastCloudSyncAt: cloud.syncedAtMs || Date.now(),
      };
    });
    return true;
  },

  clearLocalStudioData: async () => {
    const s = get();
    if (s.currentUser && !s.currentUser.isGuest) {
      await deleteCloudWorkspace(s.currentUser.email);
    }
    try {
      localStorage.removeItem(PROJECTS_STORAGE_KEY);
      localStorage.removeItem(PREFS_STORAGE_KEY);
      localStorage.removeItem('vela_daily_cuts_v1');
    } catch {
      // Ignore storage error
    }
    set({
      savedProjects: loadInitialSavedProjects(initialAssets),
      userPreferences: DEFAULT_USER_PREFERENCES,
      cloudSyncStatus: 'local-only',
      lastCloudSyncAt: null,
    });
  },

  hydrateFromPersistentStorage: async () => {
    try {
      if (typeof window !== 'undefined') {
        set({
          currentPlan: 'free',
          selectedEngineModel: normalizeEngineModel(get().userPreferences.defaultModelId),
        });
        fetch(`${resolveApiBase()}/api/ai-edit`)
          .then((r) => (r.ok ? r.json() : null))
          .then((d: { configured?: boolean } | null) => {
            const configured = Boolean(d?.configured);
            set((s) => ({
              groqServerConfigured: configured,
              selectedEngineModel:
                s.selectedEngineModel === 'vela-v5-onnx'
                  ? 'vela-v5-onnx'
                  : configured || s.geminiConfig.groqApiKey
                  ? 'groq-cloud'
                  : s.geminiConfig.connected
                  ? 'gemini-byok'
                  : 'local-dsp',
            }));
          })
          .catch(() => {
            set({ groqServerConfigured: false });
          });
      }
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
      await get().pullWorkspaceFromCloud();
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
  setApiModalOpen: (isApiModalOpen) => {
    set({ isApiModalOpen });
    if (isApiModalOpen) {
      useVelaSettingsStore.getState().openSettings('engine');
    } else {
      useVelaSettingsStore.getState().closeSettings();
    }
  },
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
    set({ mediaUploadError: null });
    const arr = Array.from(files);
    const imported: MediaAsset[] = [];
    const errors: string[] = [];
    for (const f of arr) {
      try {
        const asset = await importLocalMediaFile(f);
        imported.push(asset);
        saveMediaAssetBlob(asset).catch(() => {});
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Datei "${f.name}" konnte nicht geladen werden.`
        );
      }
    }
    if (imported.length > 0) {
      set((s) => ({ mediaAssets: [...imported, ...s.mediaAssets] }));
    }
    if (errors.length > 0) {
      set({ mediaUploadError: errors.join(' ') });
    }
    return imported;
  },

  deleteMediaAsset: (assetId) => {
    const state = get();
    const target = state.mediaAssets.find((a) => a.id === assetId);
    if (!target || target.sourceType === 'procedural-demo') return;
    evictCachedMediaElement(assetId);
    revokeMediaAssetResources(target);
    set((s) => ({
      mediaAssets: s.mediaAssets.filter((a) => a.id !== assetId),
      chatAttachments: s.chatAttachments.filter((c) => c.assetId !== assetId),
      tracks: s.tracks.map((tr) => ({
        ...tr,
        clips: tr.clips.filter((cl) => cl.assetId !== assetId),
      })),
    }));
    get().triggerAutoSave();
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
      targetTrackType ||
      (asset.kind === 'audio'
        ? 'audio-sfx'
        : asset.kind === 'image'
        ? 'video-overlay'
        : 'video-main');

    const nextTracks = state.tracks.map((tr) => {
      if (tr.type !== resolvedTrackType) return tr;
      const trackEnd = tr.clips.reduce((m, c) => Math.max(m, c.startTime + c.duration), 0);
      const insertAt =
        typeof startTime === 'number'
          ? startTime
          : resolvedTrackType === 'video-overlay'
          ? state.playheadTime
          : trackEnd;
      const clipDur = asset.kind === 'image' ? 3.0 : asset.duration;
      const newClip: TimelineClip = {
        id: uid('clip'),
        trackId: tr.id,
        type: tr.type,
        name: asset.name.replace(/\.[^.]+$/, ''),
        assetId: asset.id,
        startTime: Number(insertAt.toFixed(3)),
        duration: Number(clipDur.toFixed(3)),
        sourceIn: 0,
        sourceOut: Number(clipDur.toFixed(3)),
        transform:
          resolvedTrackType === 'video-overlay' && asset.kind !== 'image'
            ? { scale: 0.38, x: 220, y: -150, rotation: 0, opacity: 1, borderRadius: 16 }
            : { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1, borderRadius: asset.kind === 'image' ? 16 : 0 },
        keyframes: [],
        speedCurve: { ...SPEED_CURVE_PRESETS.normal },
        freezeFrameAt: null,
        colorGrade: { ...DEFAULT_COLOR_GRADE },
        transitionIn: 'none',
        transitionDuration: 0,
        volume: asset.sfxKind === 'music-bed' ? 0.5 : asset.kind === 'image' ? 0 : 0.85,
        muted: asset.kind === 'image',
        fadeIn: 0.05,
        fadeOut: 0.1,
        duckUnderSpeech: asset.sfxKind === 'music-bed',
        overlayLayout:
          resolvedTrackType === 'video-overlay' && asset.kind === 'image'
            ? 'pip-top-right'
            : undefined,
        animationIn:
          resolvedTrackType === 'video-overlay' && asset.kind === 'image' ? 'pop' : undefined,
        animationOut:
          resolvedTrackType === 'video-overlay' && asset.kind === 'image' ? 'fade' : undefined,
        kenBurns: resolvedTrackType === 'video-overlay' && asset.kind === 'image',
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

  runCompleteReferenceCut: async () => {
    await get().scanReferenceStyleDna();
    if (get().activeStyleDna) {
      await get().applyActiveStyleDna();
    }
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

  addChatAttachments: async (files) => {
    const imported = await get().uploadFiles(files);
    if (imported.length === 0) return [];

    const existing = get().chatAttachments;
    let hasMain = existing.some((a) => a.role === 'main');

    // Pick longest newly uploaded video as main if none attached yet
    const uploadedVideos = imported
      .filter((a) => a.kind === 'video')
      .slice()
      .sort((a, b) => b.duration - a.duration);
    const primaryNewVideoId = !hasMain && uploadedVideos[0] ? uploadedVideos[0].id : null;

    const addedRefs: ChatAttachmentRef[] = imported.map((asset) => {
      let role: AttachmentRole = 'overlay';
      if (asset.kind === 'audio') {
        role = 'music';
      } else if (asset.kind === 'video') {
        if (asset.id === primaryNewVideoId) {
          role = 'main';
          hasMain = true;
        } else {
          role = 'overlay';
        }
      } else {
        role = 'overlay';
      }
      return {
        assetId: asset.id,
        name: asset.name,
        kind: asset.kind,
        role,
        thumbnail: asset.thumbnails[0] || asset.objectUrl,
        duration: asset.duration,
      };
    });

    if (primaryNewVideoId) {
      get().setPrimaryRawVideo(primaryNewVideoId);
    }

    set((s) => ({
      chatAttachments: [...s.chatAttachments, ...addedRefs],
    }));
    return addedRefs;
  },

  attachExistingAssetToChat: (assetId, explicitRole) => {
    const state = get();
    if (state.chatAttachments.some((c) => c.assetId === assetId)) return;
    const asset = state.mediaAssets.find((a) => a.id === assetId);
    if (!asset) return;
    const hasMain = state.chatAttachments.some((c) => c.role === 'main');
    const role: AttachmentRole =
      explicitRole ||
      (asset.kind === 'audio' ? 'music' : asset.kind === 'video' && !hasMain ? 'main' : 'overlay');
    set((s) => ({
      chatAttachments: [
        ...s.chatAttachments,
        {
          assetId: asset.id,
          name: asset.name,
          kind: asset.kind,
          role,
          thumbnail: asset.thumbnails[0] || asset.objectUrl,
          duration: asset.duration,
        },
      ],
    }));
  },

  removeChatAttachment: (assetId) =>
    set((s) => ({
      chatAttachments: s.chatAttachments.filter((c) => c.assetId !== assetId),
    })),

  cycleChatAttachmentRole: (assetId) =>
    set((s) => ({
      chatAttachments: s.chatAttachments.map((item) => {
        if (item.assetId !== assetId) return item;
        if (item.kind === 'audio') return { ...item, role: 'music' };
        if (item.kind === 'image') return { ...item, role: 'overlay' };
        const nextRole: AttachmentRole = item.role === 'main' ? 'overlay' : 'main';
        return { ...item, role: nextRole };
      }),
    })),

  clearChatAttachments: () => set({ chatAttachments: [] }),

  runCutBridge: async (rawPrompt) => {
    const state = get();
    if (state.isAiExecuting) return;

    const attached = state.chatAttachments.map((c) => ({ ...c }));
    const prompt =
      (rawPrompt || '').trim() ||
      'Schneide Sprechpausen sauber heraus, blende hochgeladene Bilder an passenden Stellen animiert ein und mische Musik dezent darunter.';

    const mainRef = attached.find((a) => a.role === 'main');
    const activeMainClipAssetId = state.tracks.find((t) => t.type === 'video-main')?.clips[0]?.assetId;
    const mainAsset =
      (mainRef && state.mediaAssets.find((a) => a.id === mainRef.assetId && a.kind === 'video')) ||
      (activeMainClipAssetId && state.mediaAssets.find((a) => a.id === activeMainClipAssetId)) ||
      state.mediaAssets.find((a) => a.kind === 'video');

    if (!mainAsset) return;

    const overlayIdsFromChat = attached.filter((a) => a.role === 'overlay').map((a) => a.assetId);
    const existingTimelineOverlayIds = (
      state.tracks.find((t) => t.type === 'video-overlay')?.clips || []
    )
      .map((c) => c.assetId)
      .filter((id): id is string => Boolean(id));
    const uploadedImageIds =
      overlayIdsFromChat.length === 0 && existingTimelineOverlayIds.length === 0
        ? state.mediaAssets.filter((a) => a.kind === 'image').map((a) => a.id)
        : [];

    const uniqueOverlayIds = Array.from(
      new Set([...overlayIdsFromChat, ...existingTimelineOverlayIds, ...uploadedImageIds])
    ).filter((id) => id !== mainAsset.id);

    const overlayAssets = uniqueOverlayIds
      .map((id) => state.mediaAssets.find((a) => a.id === id))
      .filter((a): a is MediaAsset => Boolean(a && (a.kind === 'image' || a.kind === 'video')));

    const musicRefFromChat = attached.find((a) => a.role === 'music');
    const existingMusicId = (state.tracks.find((t) => t.type === 'audio-sfx')?.clips || []).find(
      (c) => c.role === 'music' || c.duckUnderSpeech
    )?.assetId;
    const musicAsset =
      (musicRefFromChat && state.mediaAssets.find((a) => a.id === musicRefFromChat.assetId)) ||
      (existingMusicId && state.mediaAssets.find((a) => a.id === existingMusicId)) ||
      (prompt.toLowerCase().includes('musik') || prompt.toLowerCase().includes('music')
        ? state.mediaAssets.find((a) => a.kind === 'audio' && (a.sourceType === 'uploaded' || a.sfxKind === 'music-bed'))
        : undefined);

    const userMsg: AIChatMessage = {
      id: uid('msg'),
      role: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      content: prompt,
      attachments: attached.length > 0 ? attached : undefined,
    };

    const initStages = createInitialPipelineStages();
    initStages[0].status = 'running';
    initStages[0].detail = 'Extrahiere Audiospur & Sprachpegel…';

    set((s) => ({
      aiMessages: [...s.aiMessages, userMsg],
      chatAttachments: [],
      isAiExecuting: true,
      missingKeyPrompt: null,
      pipelineStages: initStages,
      pipelineProgressPct: 8,
      liveChecklist: initStages.slice(0, 3).map((st) => ({
        id: st.key,
        label: st.label,
        status: st.status === 'running' ? 'running' : 'pending',
      })),
    }));

    const updateStage = (
      key: PipelineStageKey,
      status: PipelineStageStatus,
      detail: string,
      pct: number
    ) => {
      set((s) => {
        const nextStages = s.pipelineStages.map((st) =>
          st.key === key ? { ...st, status, detail, progressPct: pct } : st
        );
        return {
          pipelineStages: nextStages,
          pipelineProgressPct: Math.max(s.pipelineProgressPct, pct),
          liveChecklist: nextStages.slice(0, 3).map((st) => ({
            id: st.key,
            label: `${st.label}: ${st.detail}`,
            status: st.status === 'done' || st.status === 'skipped' ? 'done' : st.status === 'running' ? 'running' : 'pending',
          })),
        };
      });
    };

    try {
      const velaSettings = useVelaSettingsStore.getState().settings;
      const effectiveGroqKey =
        velaSettings.groqApiKey.trim() || state.geminiConfig.groqApiKey || '';
      const effectiveHfToken =
        velaSettings.hfToken.trim() || state.geminiConfig.hfToken || '';

      const res = await planCutWithBridge({
        prompt,
        mainAsset,
        overlayAssets,
        musicAsset,
        previousPlan: state.activeCutPlan,
        geminiConfig: {
          ...state.geminiConfig,
          groqApiKey: effectiveGroqKey,
          hfToken: effectiveHfToken,
        },
        selectedModel: state.selectedEngineModel,
        sttMode: velaSettings.sttMode,
        hfToken: effectiveHfToken,
        language: velaSettings.language,
        captionHighlightColor: velaSettings.captionHighlightColor,
        allowHook: true,
        onModelProgress: (p) => {
          set({
            modelDownloadState: {
              active: p.progress < 100 && p.status !== 'ready',
              progressPct: p.progress,
              file: p.file || 'myriaaa/vela-ai-v5',
              status: p.status,
            },
          });
          useVelaSettingsStore.getState().setActiveModelProgress(
            p.progress < 100 && p.status !== 'ready'
              ? {
                  modelId: 'myriaaa/vela-ai-v5',
                  file: p.file || 'ONNX',
                  progress: p.progress,
                  status: p.status,
                }
              : null
          );
        },
        onStageEvent: updateStage,
      });

      const latest = get();
      latest.pushHistory();

      let nextRatio = latest.aspectRatio;
      if (mainRef && mainAsset.width > 0 && mainAsset.height > 0) {
        const r = mainAsset.width / mainAsset.height;
        nextRatio = r < 0.68 ? '9:16' : r < 0.9 ? '4:5' : r <= 1.15 ? '1:1' : '16:9';
      }

      const createdAssets: MediaAsset[] = [];
      const augmentedRefs = [...res.refs];
      let finalPlan = res.plan;
      let velaClassificationId: string | undefined;

      // Materialize real graphic/B-Roll assets for all 6 myriaaa/vela-ai-v5 commands
      let speedBadgeAssetId: string | undefined;
      const bannerAssetIdsBySegIdx: Record<number, string> = {};
      const brollAssetIdsBySegIdx: Record<number, string> = {};
      let updatedSummary = res.velaClassification;

      if (updatedSummary && res.audioMeta) {
        updateStage('plan', 'running', 'Erzeuge OVERLAY-Banner, 2x-Badge & B-Roll (/api/broll)…', 90);
        const overlayBannerRefByIndex = new Map<number, string>();
        const brollRefByIndex = new Map<number, string>();
        let speedBadgeRef: string | undefined;

        const hasSpeed2x = updatedSummary.segments.some((s) => s.label === 'SPEED_2X');
        if (hasSpeed2x) {
          const badgeAsset = await createSpeed2xBadgeAsset();
          createdAssets.push(badgeAsset);
          speedBadgeAssetId = badgeAsset.id;
          speedBadgeRef = 'vela_badge_2x';
          augmentedRefs.push({
            ref: speedBadgeRef,
            assetId: badgeAsset.id,
            role: 'overlay',
            kind: 'image',
            name: badgeAsset.name,
            duration: mainAsset.duration,
          });
        }

        const nextSegs = await Promise.all(
          updatedSummary.segments.map(async (seg) => {
            if (seg.label === 'OVERLAY') {
              const bannerAsset = await createOverlayBannerAsset(
                seg.overlayBannerText || seg.text,
                nextRatio
              );
              createdAssets.push(bannerAsset);
              bannerAssetIdsBySegIdx[seg.index] = bannerAsset.id;
              const refKey = `vela_banner_${seg.index}`;
              overlayBannerRefByIndex.set(seg.index, refKey);
              augmentedRefs.push({
                ref: refKey,
                assetId: bannerAsset.id,
                role: 'overlay',
                kind: 'image',
                name: bannerAsset.name,
                duration: seg.durationSec,
              });
              return seg;
            }
            if (seg.label === 'BROLL') {
              try {
                const brollRes = await fetchBrollImageAsset(
                  seg.brollPrompt || seg.text,
                  seg.text,
                  nextRatio,
                  latest.geminiConfig.hfToken
                );
                createdAssets.push(brollRes.asset);
                brollAssetIdsBySegIdx[seg.index] = brollRes.asset.id;
                const refKey = `vela_broll_${seg.index}`;
                brollRefByIndex.set(seg.index, refKey);
                augmentedRefs.push({
                  ref: refKey,
                  assetId: brollRes.asset.id,
                  role: 'overlay',
                  kind: 'image',
                  name: brollRes.asset.name,
                  duration: seg.durationSec,
                });
                return {
                  ...seg,
                  brollAssetId: brollRes.asset.id,
                  brollSource: brollRes.source,
                  brollNotice: brollRes.notice,
                  brollError: undefined,
                };
              } catch (err) {
                return {
                  ...seg,
                  brollSource: 'error' as const,
                  brollError: err instanceof Error ? err.message : String(err),
                };
              }
            }
            return seg;
          })
        );

        updatedSummary = {
          ...updatedSummary,
          counts: summarizeCounts(nextSegs),
          segments: nextSegs,
        };
        finalPlan = classifiedSegmentsToCutPlan(updatedSummary.segments, res.audioMeta, prompt, {
          speedBadgeRef,
          overlayBannerRefByIndex,
          brollRefByIndex,
          captionHighlightColor: velaSettings.captionHighlightColor,
          enableAnimatedCaptions: latest.enableAnimatedCaptions,
        });
        updateStage('plan', 'done', `${finalPlan.keepSegments.length} Segmente bereit`, 98);
      }

      if (finalPlan.generatedImages && finalPlan.generatedImages.length > 0) {
        for (let idx = 0; idx < finalPlan.generatedImages.length; idx++) {
          const g = finalPlan.generatedImages[idx];
          const genAsset = await generateImageAsset(g, latest.geminiConfig, idx);
          createdAssets.push(genAsset);
          const existingRefIdx = augmentedRefs.findIndex((r) => r.ref === g.ref);
          const refObj = {
            ref: g.ref,
            assetId: genAsset.id,
            role: 'overlay' as const,
            kind: 'image' as const,
            name: genAsset.name,
            duration: g.end - g.start,
          };
          if (existingRefIdx >= 0) augmentedRefs[existingRefIdx] = refObj;
          else augmentedRefs.push(refObj);
        }
      }

      let introAssetId: string | undefined;
      if (finalPlan.intro) {
        const introAsset = await generateIntroCardAsset(finalPlan.intro);
        createdAssets.push(introAsset);
        introAssetId = introAsset.id;
      }

      const nextMediaAssets =
        createdAssets.length > 0 ? [...latest.mediaAssets, ...createdAssets] : latest.mediaAssets;

      const { tracks: nextTracks } = cutPlanToTracks({
        plan: finalPlan,
        prevTracks: latest.tracks,
        assets: nextMediaAssets,
        mainAssetId: mainAsset.id,
        refs: augmentedRefs,
        introAssetId,
      });

      const planId = uid('cutplan');
      if (updatedSummary && res.audioMeta) {
        velaClassificationId = uid('velacls');
      }
      const planStats = computeCutPlanStats(finalPlan, mainAsset.duration);
      const impact = computeAiImpactStats(mainAsset.duration, nextTracks);
      const firstMain = nextTracks.find((t) => t.type === 'video-main')?.clips[0]?.id || null;

      const doneStages = get().pipelineStages;
      const assistantMsg: AIChatMessage = {
        id: uid('msg'),
        role: 'assistant',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        content: finalPlan.summary,
        cutPlanId: velaClassificationId ? undefined : planId,
        velaClassificationId,
        checklist: doneStages.slice(0, 4).map((st) => ({
          id: st.key,
          label: `${st.label}: ${st.detail}`,
          status: 'done',
        })),
      };

      const viralScore = updatedSummary
        ? computeViralScore(updatedSummary.segments, mainAsset.duration)
        : { score: 0, breakdown: '' };

      const settingsStore = useVelaSettingsStore.getState();
      settingsStore.appendMessageToActive(
        {
          id: userMsg.id,
          role: 'user',
          content: userMsg.content,
          timestamp: userMsg.timestamp,
          attachments: attached.length > 0 ? attached : undefined,
        },
        prompt
      );
      settingsStore.appendMessageToActive({
        id: assistantMsg.id,
        role: 'assistant',
        content: finalPlan.summary,
        timestamp: assistantMsg.timestamp,
        velaClassificationId,
      });
      settingsStore.setActiveModelProgress(null);

      set((s) => ({
        mediaAssets: nextMediaAssets,
        tracks: nextTracks,
        aspectRatio: nextRatio,
        reframe: res.subjectFocus
          ? { ...s.reframe, focusX: res.subjectFocus.x, focusY: res.subjectFocus.y }
          : s.reframe,
        selectedClipId: firstMain,
        playheadTime: 0,
        activeCutPlan: finalPlan,
        modelDownloadState: null,
        cutPlansById: {
          ...s.cutPlansById,
          [planId]: { plan: finalPlan, stats: planStats, engine: res.engine },
        },
        velaClassificationsById:
          velaClassificationId && updatedSummary && res.audioMeta
            ? {
                ...s.velaClassificationsById,
                [velaClassificationId]: {
                  summary: updatedSummary,
                  viralScore,
                  mainAssetId: mainAsset.id,
                  audioMeta: res.audioMeta,
                  prompt,
                  refs: augmentedRefs,
                  cutPlanId: planId,
                  speedBadgeAssetId,
                  bannerAssetIdsBySegIdx,
                  brollAssetIdsBySegIdx,
                },
              }
            : s.velaClassificationsById,
        audioClarityEnabled: finalPlan.audio.voiceClarity,
        autoDuckingEnabled: finalPlan.audio.duckUnderSpeech,
        aiImpactStats: impact,
        isAiExecuting: false,
        liveChecklist: [],
        pipelineProgressPct: 100,
        comparison: { ...s.comparison, mode: 'ai-edit', enabled: false },
        aiMessages: [...s.aiMessages, assistantMsg],
      }));

      audioScheduler.resyncIfPlaying(
        nextTracks,
        nextMediaAssets,
        0,
        latest.masterVolume,
        false,
        {
          audioClarity: finalPlan.audio.voiceClarity,
          autoDucking: finalPlan.audio.duckUnderSpeech,
        }
      );
      get().triggerAutoSave();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Schnittplan konnte nicht erstellt werden.';
      const isMissingKey = err instanceof MissingApiKeyError || /GROQ_API_KEY|API-Schlüssel/i.test(message);

      const errMsg: AIChatMessage = {
        id: uid('msg-err'),
        role: 'assistant',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        content: message,
        isError: true,
      };
      useVelaSettingsStore.getState().appendMessageToActive({
        id: errMsg.id,
        role: 'assistant',
        content: message,
        timestamp: errMsg.timestamp,
        isError: true,
      });
      useVelaSettingsStore.getState().setActiveModelProgress(null);

      set((s) => ({
        isAiExecuting: false,
        liveChecklist: [],
        modelDownloadState: null,
        chatAttachments: attached,
        missingKeyPrompt: isMissingKey
          ? { message, promptText: prompt, attachments: attached }
          : null,
        pipelineStages: s.pipelineStages.map((st) =>
          st.status === 'running' ? { ...st, status: 'error', detail: message } : st
        ),
        aiMessages: [...s.aiMessages, errMsg],
      }));
    }
  },

  updateVelaSegmentLabel: async (classificationId, segmentIndex, newLabel) => {
    const state = get();
    const record = state.velaClassificationsById[classificationId];
    if (!record) return;

    set((s) => ({
      velaClassificationsById: {
        ...s.velaClassificationsById,
        [classificationId]: { ...record, isUpdating: true },
      },
    }));

    const createdAssets: MediaAsset[] = [];
    const nextRefs = [...record.refs];
    let nextBadgeId = record.speedBadgeAssetId;
    const nextBanners = { ...record.bannerAssetIdsBySegIdx };
    const nextBrolls = { ...record.brollAssetIdsBySegIdx };

    let speedBadgeRef = nextBadgeId
      ? nextRefs.find((r) => r.assetId === nextBadgeId)?.ref
      : undefined;
    if (newLabel === 'SPEED_2X' && !nextBadgeId) {
      const badgeAsset = await createSpeed2xBadgeAsset();
      createdAssets.push(badgeAsset);
      nextBadgeId = badgeAsset.id;
      speedBadgeRef = 'vela_badge_2x';
      nextRefs.push({
        ref: speedBadgeRef,
        assetId: badgeAsset.id,
        role: 'overlay',
        kind: 'image',
        name: badgeAsset.name,
        duration: record.audioMeta.duration,
      });
    }

    const updatedSegments = await Promise.all(
      record.summary.segments.map(async (seg) => {
        if (seg.index !== segmentIndex) return seg;
        const patched = { ...seg, label: newLabel, userOverride: true };
        if (newLabel === 'OVERLAY' && !nextBanners[seg.index]) {
          const banner = await createOverlayBannerAsset(
            patched.overlayBannerText || patched.text,
            get().aspectRatio
          );
          createdAssets.push(banner);
          nextBanners[seg.index] = banner.id;
          nextRefs.push({
            ref: `vela_banner_${seg.index}`,
            assetId: banner.id,
            role: 'overlay',
            kind: 'image',
            name: banner.name,
            duration: patched.durationSec,
          });
        }
        if (newLabel === 'BROLL' && !nextBrolls[seg.index]) {
          try {
            const brollRes = await fetchBrollImageAsset(
              patched.brollPrompt || patched.text,
              patched.text,
              get().aspectRatio,
              get().geminiConfig.hfToken
            );
            createdAssets.push(brollRes.asset);
            nextBrolls[seg.index] = brollRes.asset.id;
            nextRefs.push({
              ref: `vela_broll_${seg.index}`,
              assetId: brollRes.asset.id,
              role: 'overlay',
              kind: 'image',
              name: brollRes.asset.name,
              duration: patched.durationSec,
            });
            return {
              ...patched,
              brollAssetId: brollRes.asset.id,
              brollSource: brollRes.source,
              brollNotice: brollRes.notice,
              brollError: undefined,
            };
          } catch (err) {
            return {
              ...patched,
              brollSource: 'error' as const,
              brollError: err instanceof Error ? err.message : String(err),
            };
          }
        }
        return patched;
      })
    );

    const overlayBannerRefByIndex = new Map<number, string>();
    const brollRefByIndex = new Map<number, string>();
    for (const seg of updatedSegments) {
      if (seg.label === 'OVERLAY' && nextBanners[seg.index]) {
        const refObj = nextRefs.find((r) => r.assetId === nextBanners[seg.index]);
        if (refObj) overlayBannerRefByIndex.set(seg.index, refObj.ref);
      }
      if (seg.label === 'BROLL' && nextBrolls[seg.index]) {
        const refObj = nextRefs.find((r) => r.assetId === nextBrolls[seg.index]);
        if (refObj) brollRefByIndex.set(seg.index, refObj.ref);
      }
    }

    const updatedPlan = classifiedSegmentsToCutPlan(
      updatedSegments,
      record.audioMeta,
      record.prompt,
      {
        speedBadgeRef,
        overlayBannerRefByIndex,
        brollRefByIndex,
        captionHighlightColor: useVelaSettingsStore.getState().settings.captionHighlightColor,
        enableAnimatedCaptions: get().enableAnimatedCaptions,
      }
    );

    const latest = get();
    latest.pushHistory();
    const nextMediaAssets =
      createdAssets.length > 0 ? [...latest.mediaAssets, ...createdAssets] : latest.mediaAssets;

    const { tracks: nextTracks } = cutPlanToTracks({
      plan: updatedPlan,
      prevTracks: latest.tracks,
      assets: nextMediaAssets,
      mainAssetId: record.mainAssetId,
      refs: nextRefs,
    });

    const nextSummary: VelaClassificationSummary = {
      ...record.summary,
      counts: summarizeCounts(updatedSegments),
      segments: updatedSegments,
    };
    const nextStats = computeCutPlanStats(updatedPlan, record.audioMeta.duration);
    const impact = computeAiImpactStats(record.audioMeta.duration, nextTracks);

    const nextViralScore = computeViralScore(updatedSegments, record.audioMeta.duration);

    set((s) => ({
      mediaAssets: nextMediaAssets,
      tracks: nextTracks,
      activeCutPlan: updatedPlan,
      aiImpactStats: impact,
      cutPlansById: {
        ...s.cutPlansById,
        [record.cutPlanId]: { plan: updatedPlan, stats: nextStats, engine: 'local-neural' },
      },
      velaClassificationsById: {
        ...s.velaClassificationsById,
        [classificationId]: {
          ...record,
          summary: nextSummary,
          viralScore: nextViralScore,
          refs: nextRefs,
          speedBadgeAssetId: nextBadgeId,
          bannerAssetIdsBySegIdx: nextBanners,
          brollAssetIdsBySegIdx: nextBrolls,
          isUpdating: false,
        },
      },
    }));

    audioScheduler.resyncIfPlaying(
      nextTracks,
      nextMediaAssets,
      get().playheadTime,
      get().masterVolume,
      false,
      {
        audioClarity: updatedPlan.audio.voiceClarity,
        autoDucking: updatedPlan.audio.duckUnderSpeech,
      }
    );
    get().triggerAutoSave();
  },

  seekToVelaSegment: (classificationId, segmentIndex) => {
    const state = get();
    const record = state.velaClassificationsById[classificationId];
    const seg = record?.summary.segments.find((s) => s.index === segmentIndex);
    if (!seg) return;
    const activePlan = state.activeCutPlan || state.cutPlansById[record.cutPlanId]?.plan;
    const timelineSec = activePlan
      ? mapSourceToOutputSnap(seg.start + 0.02, activePlan.keepSegments)
      : seg.start;
    state.setPlayheadTime(timelineSec);
  },

  startFfmpegRender: async (opts) => {
    const state = get();
    if (state.renderJob.status === 'loading' || state.renderJob.status === 'rendering') return;

    if (state.isPlaying) {
      state.setIsPlaying(false);
    }

    if (state.renderJob.outputUrl) {
      try {
        URL.revokeObjectURL(state.renderJob.outputUrl);
      } catch {
        // Ignore
      }
    }

    const resolution = opts?.resolution || '1080p';
    const fps = opts?.fps || 30;
    const exportCheck = canExportSpec(state.currentPlan, resolution, fps);
    if (!exportCheck.allowed) {
      set({ isPricingModalOpen: true });
      return;
    }
    const autoDownload = opts?.autoDownload ?? true;
    const safeProject =
      (state.projectName || 'vela-master')
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .replace(/^-|-$/g, '') || 'vela-master';
    const outputFileName = `${safeProject}-${resolution}.mp4`;

    set((s) => ({
      pipelineStages: s.pipelineStages.map((st) =>
        st.key === 'render'
          ? { ...st, status: 'running', detail: 'Initialisiere FFmpeg.wasm…', progressPct: 2 }
          : st
      ),
      renderJob: {
        status: 'loading',
        progress: 0.02,
        engine: window.velaDesktop?.isDesktop ? 'ffmpeg-native' : 'ffmpeg-wasm',
        message: 'Initialisiere FFmpeg.wasm Render-Pipeline…',
        startedAt: Date.now(),
      },
    }));

    try {
      const renderTracks = state.enableAnimatedCaptions
        ? state.tracks
        : state.tracks.map((tr) => (tr.type === 'captions' ? { ...tr, hidden: true } : tr));

      const result = await renderTimelineWithFfmpeg(
        renderTracks,
        state.mediaAssets,
        {
          aspectRatio: state.aspectRatio,
          resolution,
          fps,
          voiceClarity: state.audioClarityEnabled,
          autoDucking: state.autoDuckingEnabled,
          enableLoudnorm: state.enableLoudnorm,
          enableSfxTransitions: state.enableSfxTransitions,
          reframe: state.reframe,
        },
        {
          onStatus: (engine, message, progress) => {
            const pct = Math.round(progress * 100);
            set((s) => ({
              pipelineStages: s.pipelineStages.map((st) =>
                st.key === 'render'
                  ? { ...st, status: 'running', detail: message, progressPct: pct }
                  : st
              ),
              renderJob: {
                ...s.renderJob,
                status: progress < 0.15 ? 'loading' : 'rendering',
                engine,
                message,
                progress,
              },
            }));
          },
        }
      );

      const url = URL.createObjectURL(result.blob);
      set((s) => ({
        pipelineStages: s.pipelineStages.map((st) =>
          st.key === 'render'
            ? {
                ...st,
                status: 'done',
                detail: `MP4 fertig (${(result.bytes.byteLength / (1024 * 1024)).toFixed(1)} MB)`,
                progressPct: 100,
              }
            : st
        ),
        renderJob: {
          status: 'done',
          progress: 1,
          engine: result.engine,
          message: `MP4 fertig (${(result.bytes.byteLength / (1024 * 1024)).toFixed(1)} MB)`,
          outputUrl: url,
          outputName: outputFileName,
          outputBytes: result.bytes.byteLength,
        },
      }));

      if (autoDownload) {
        if (window.velaDesktop?.isDesktop) {
          await window.velaDesktop.saveFileDialog(outputFileName, result.bytes);
        } else {
          const a = document.createElement('a');
          a.href = url;
          a.download = outputFileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        set((s) => ({
          pipelineStages: s.pipelineStages.map((st) =>
            st.key === 'render' ? { ...st, status: 'skipped', detail: 'Abgebrochen', progressPct: 0 } : st
          ),
          renderJob: {
            status: 'cancelled',
            progress: 0,
            engine: null,
            message: 'FFmpeg-Render abgebrochen.',
          },
        }));
        return;
      }
      const msg = err instanceof Error ? err.message : String(err);
      set((s) => ({
        pipelineStages: s.pipelineStages.map((st) =>
          st.key === 'render' ? { ...st, status: 'error', detail: msg, progressPct: 0 } : st
        ),
        renderJob: {
          status: 'error',
          progress: 0,
          engine: null,
          message: 'FFmpeg-Render fehlgeschlagen',
          error: msg,
        },
      }));
    }
  },

  cancelFfmpegRender: () => {
    cancelActiveFfmpegRender();
    set({
      renderJob: {
        status: 'cancelled',
        progress: 0,
        engine: null,
        message: 'FFmpeg-Render abgebrochen.',
      },
    });
  },

  runAiDirectorPrompt: async (prompt) => {
    const trimmed = prompt.trim();
    const state = get();

    // Route through the multimodal Schnitt-Bridge whenever attachments are present,
    // images exist, a CutPlan is active, or the user asks for overlays / Schnittplan / music mix
    const isPresetRecipe =
      trimmed.startsWith('Apply TikTok viral commentary') ||
      trimmed.startsWith('Apply Gaming & Fortnite Leaker') ||
      trimmed.startsWith('Apply Fast-Cut Viral Shorts') ||
      trimmed.startsWith('Apply Clean Creator Vlog');

    if (
      !isPresetRecipe &&
      (state.selectedEngineModel === 'vela-v5-onnx' ||
        state.selectedEngineModel === 'groq-cloud' ||
        state.chatAttachments.length > 0 ||
        state.activeCutPlan !== null ||
        state.geminiConfig.connected ||
        /bild|image|einblend|musik|music|schnittplan|ffmpeg|pausen|untertitel/i.test(trimmed))
    ) {
      await state.runCutBridge(trimmed);
      return;
    }

    if (!trimmed) return;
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

  setEnableLoudnorm: (enableLoudnorm) => {
    set({ enableLoudnorm });
    get().triggerAutoSave();
  },

  setEnableSfxTransitions: (enableSfxTransitions) => {
    set({ enableSfxTransitions });
    get().triggerAutoSave();
  },

  setEnableAnimatedCaptions: (enableAnimatedCaptions) => {
    set((s) => ({
      enableAnimatedCaptions,
      tracks: s.tracks.map((tr) =>
        tr.type === 'captions' ? { ...tr, hidden: !enableAnimatedCaptions } : tr
      ),
    }));
    get().triggerAutoSave();
  },

  toggle916AutoReframe: () => {
    const s = get();
    const is916Fill = s.aspectRatio === '9:16' && s.reframe.fillMode === 'fill';
    if (is916Fill) {
      set({
        aspectRatio: '16:9',
        reframe: { fillMode: 'fit', focusX: 0, focusY: 0 },
      });
    } else {
      set({
        aspectRatio: '9:16',
        reframe: { fillMode: 'fill', focusX: 0, focusY: 0 },
      });
    }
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
