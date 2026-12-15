import { create } from 'zustand';
import {
  buildSearchFollowupPrompt,
  buildVelaSystemPrompt,
  extractMemoryCommands,
  extractSearchCommand,
  type VelaMemoryItem,
  type VelaPersonalizationSettings,
  type VelaSearchResult,
} from '../../lib/velaChatOrchestrator';
import { resolveApiBase } from '../services/cloudSyncService';
import type { ChatAttachmentRef } from '../types/edl';
import {
  abortChatInWorker,
  clearWorkerModelCache,
  fetchWorkerEngineStatus,
  generateChatInWorker,
  getLatestWorkerStatus,
  reloadWorkerModels,
  subscribeWorkerEngineStatus,
} from '../workers/velaAiWorkerClient';
import type { WorkerEngineStatus } from '../workers/velaAiWorker';

export type VelaThemeMode = 'dark' | 'system' | 'light';
export type VelaSettingsTab =
  | 'general'
  | 'personalization'
  | 'memory'
  | 'privacy'
  | 'engine';

export interface VelaUserSettings extends VelaPersonalizationSettings {
  language: 'de' | 'en';
  theme: VelaThemeMode;
  enterBehavior: 'enter-send' | 'ctrl-enter-send';
  defaultExportResolution: '720p' | '1080p';
  defaultExportAspect: '16:9' | '9:16';
  captionHighlightColor: string;
  memoryEnabled: boolean;
  saveChatHistory: boolean;
  webSearchEnabled: boolean;
  sttMode: 'whisper-onnx' | 'groq-whisper';
  proDirectorRefinement: boolean;
  hfToken: string;
  groqApiKey: string;
}

export interface VelaChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  isStreaming?: boolean;
  isError?: boolean;
  searchStatus?: string;
  sources?: VelaSearchResult[];
  savedMemories?: Array<{ id: string; content: string }>;
  attachments?: ChatAttachmentRef[];
  velaClassificationId?: string;
  directorNote?: string;
}

export interface VelaChatThread {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: VelaChatMessage[];
}

export interface ModelLoadProgressUi {
  modelId: string;
  file: string;
  progress: number;
  status: string;
}

const SETTINGS_KEY = 'vela_settings_v2';
const MEMORIES_KEY = 'vela_memories_v1';
const THREADS_KEY = 'vela_chat_threads_v1';

export const DEFAULT_VELA_SETTINGS: VelaUserSettings = {
  language: 'de',
  theme: 'dark',
  enterBehavior: 'enter-send',
  defaultExportResolution: '1080p',
  defaultExportAspect: '16:9',
  aboutMe: '',
  customInstructions: '',
  responseStyle: 'concise',
  defaultCutProfile: 'tiktok-viral',
  captionHighlightColor: '#38BDF8',
  memoryEnabled: true,
  saveChatHistory: true,
  webSearchEnabled: true,
  sttMode: 'whisper-onnx',
  proDirectorRefinement: false,
  hfToken: '',
  groqApiKey: '',
};

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function nowTimeLabel(): string {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function createEmptyThread(title = 'Neuer Chat'): VelaChatThread {
  const iso = new Date().toISOString();
  return {
    id: uid('chat'),
    title,
    createdAt: iso,
    updatedAt: iso,
    messages: [],
  };
}

function safeLoad<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSave(key: string, val: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Ignore storage quota issues
  }
}

function loadInitialSettings(): VelaUserSettings {
  const saved = safeLoad<Partial<VelaUserSettings>>(SETTINGS_KEY, {});
  return { ...DEFAULT_VELA_SETTINGS, ...saved };
}

function loadInitialMemories(): VelaMemoryItem[] {
  const arr = safeLoad<VelaMemoryItem[]>(MEMORIES_KEY, []);
  return Array.isArray(arr) ? arr : [];
}

function loadInitialThreads(saveHistory: boolean): VelaChatThread[] {
  if (!saveHistory) return [createEmptyThread()];
  const arr = safeLoad<VelaChatThread[]>(THREADS_KEY, []);
  return Array.isArray(arr) && arr.length > 0 ? arr : [createEmptyThread()];
}

const initialSettings = loadInitialSettings();
const initialThreads = loadInitialThreads(initialSettings.saveChatHistory);

export interface VelaSettingsState {
  settings: VelaUserSettings;
  memories: VelaMemoryItem[];
  threads: VelaChatThread[];
  activeThreadId: string;

  isSettingsOpen: boolean;
  settingsTab: VelaSettingsTab;
  isSidebarOpen: boolean;
  workspaceMode: 'chat' | 'stage';

  isChatGenerating: boolean;
  activeChatRequestId: string | null;
  activeModelProgress: ModelLoadProgressUi | null;
  engineStatus: WorkerEngineStatus;

  // Navigation & UI
  openSettings: (tab?: VelaSettingsTab) => void;
  closeSettings: () => void;
  setSettingsTab: (tab: VelaSettingsTab) => void;
  setSidebarOpen: (open: boolean) => void;
  setWorkspaceMode: (mode: 'chat' | 'stage') => void;

  // Settings CRUD
  updateSettings: (patch: Partial<VelaUserSettings>) => void;

  // Memory CRUD
  addMemory: (content: string, source?: 'ai' | 'manual') => VelaMemoryItem | null;
  updateMemory: (id: string, content: string) => void;
  toggleMemory: (id: string) => void;
  deleteMemory: (id: string) => void;
  clearAllMemories: () => void;

  // Threads & Messages
  createNewThread: () => string;
  selectThread: (id: string) => void;
  renameThread: (id: string, title: string) => void;
  deleteThread: (id: string) => void;
  clearAllThreads: () => void;
  appendMessageToActive: (msg: VelaChatMessage, titleHint?: string) => void;
  patchMessageInThread: (
    threadId: string,
    msgId: string,
    patch: Partial<VelaChatMessage>
  ) => void;

  // Worker Model Control & Export
  syncWorkerStatus: () => Promise<void>;
  reloadHuggingFaceModels: () => Promise<{ ok: boolean; message: string }>;
  clearLocalModelCache: () => Promise<void>;
  exportAllDataAsJson: () => string;

  // Direct Pure-Local Chat Inference via myriaaa/vela-ai-chat-v1
  sendLocalChatMessage: (
    userText: string,
    extraUserAttachments?: ChatAttachmentRef[]
  ) => Promise<void>;
  stopActiveChatGeneration: () => void;
  setActiveModelProgress: (p: ModelLoadProgressUi | null) => void;
}

export const useVelaSettingsStore = create<VelaSettingsState>((set, get) => {
  if (typeof window !== 'undefined') {
    subscribeWorkerEngineStatus((engineStatus) => {
      set({ engineStatus });
    });
  }

  return {
    settings: initialSettings,
    memories: loadInitialMemories(),
    threads: initialThreads,
    activeThreadId: initialThreads[0].id,

    isSettingsOpen: false,
    settingsTab: 'general',
    isSidebarOpen: true,
    workspaceMode: 'chat',

    isChatGenerating: false,
    activeChatRequestId: null,
    activeModelProgress: null,
    engineStatus: getLatestWorkerStatus(),

    openSettings: (tab) =>
      set((s) => ({
        isSettingsOpen: true,
        settingsTab: tab || s.settingsTab,
      })),
    closeSettings: () => set({ isSettingsOpen: false }),
    setSettingsTab: (settingsTab) => set({ settingsTab }),
    setSidebarOpen: (isSidebarOpen) => set({ isSidebarOpen }),
    setWorkspaceMode: (workspaceMode) => set({ workspaceMode }),

    updateSettings: (patch) => {
      set((s) => {
        const next = { ...s.settings, ...patch };
        safeSave(SETTINGS_KEY, next);
        if (patch.saveChatHistory === false && typeof window !== 'undefined') {
          localStorage.removeItem(THREADS_KEY);
        } else if (next.saveChatHistory) {
          safeSave(THREADS_KEY, s.threads);
        }
        return { settings: next };
      });
    },

    addMemory: (rawContent, source = 'manual') => {
      const clean = rawContent.trim();
      if (!clean) return null;
      const existing = get().memories.find(
        (m) => m.content.toLowerCase() === clean.toLowerCase()
      );
      if (existing) return existing;

      const iso = new Date().toISOString();
      const item: VelaMemoryItem = {
        id: uid('mem'),
        content: clean,
        createdAt: iso,
        updatedAt: iso,
        source,
        enabled: true,
      };
      set((s) => {
        const next = [item, ...s.memories];
        safeSave(MEMORIES_KEY, next);
        return { memories: next };
      });
      return item;
    },

    updateMemory: (id, content) => {
      const clean = content.trim();
      if (!clean) return;
      const iso = new Date().toISOString();
      set((s) => {
        const next = s.memories.map((m) =>
          m.id === id ? { ...m, content: clean, updatedAt: iso } : m
        );
        safeSave(MEMORIES_KEY, next);
        return { memories: next };
      });
    },

    toggleMemory: (id) => {
      set((s) => {
        const next = s.memories.map((m) =>
          m.id === id ? { ...m, enabled: !m.enabled } : m
        );
        safeSave(MEMORIES_KEY, next);
        return { memories: next };
      });
    },

    deleteMemory: (id) => {
      set((s) => {
        const next = s.memories.filter((m) => m.id !== id);
        safeSave(MEMORIES_KEY, next);
        return { memories: next };
      });
    },

    clearAllMemories: () => {
      safeSave(MEMORIES_KEY, []);
      set({ memories: [] });
    },

    createNewThread: () => {
      const t = createEmptyThread();
      set((s) => {
        const next = [t, ...s.threads].slice(0, 40);
        if (s.settings.saveChatHistory) safeSave(THREADS_KEY, next);
        return { threads: next, activeThreadId: t.id, workspaceMode: 'chat' };
      });
      return t.id;
    },

    selectThread: (id) => set({ activeThreadId: id, workspaceMode: 'chat' }),

    renameThread: (id, title) => {
      const clean = title.trim();
      if (!clean) return;
      set((s) => {
        const next = s.threads.map((t) =>
          t.id === id ? { ...t, title: clean, updatedAt: new Date().toISOString() } : t
        );
        if (s.settings.saveChatHistory) safeSave(THREADS_KEY, next);
        return { threads: next };
      });
    },

    deleteThread: (id) => {
      set((s) => {
        const remaining = s.threads.filter((t) => t.id !== id);
        const next = remaining.length > 0 ? remaining : [createEmptyThread()];
        if (s.settings.saveChatHistory) safeSave(THREADS_KEY, next);
        const nextActive =
          s.activeThreadId === id ? next[0].id : s.activeThreadId;
        return { threads: next, activeThreadId: nextActive };
      });
    },

    clearAllThreads: () => {
      const fresh = createEmptyThread();
      if (get().settings.saveChatHistory) safeSave(THREADS_KEY, [fresh]);
      else if (typeof window !== 'undefined') localStorage.removeItem(THREADS_KEY);
      set({ threads: [fresh], activeThreadId: fresh.id });
    },

    appendMessageToActive: (msg, titleHint) => {
      set((s) => {
        const next = s.threads.map((t) => {
          if (t.id !== s.activeThreadId) return t;
          const shouldTitle =
            t.messages.length === 0 &&
            (t.title === 'Neuer Chat' || t.title === 'New Chat') &&
            titleHint;
          return {
            ...t,
            title: shouldTitle ? titleHint!.slice(0, 44) : t.title,
            updatedAt: new Date().toISOString(),
            messages: [...t.messages, msg],
          };
        });
        if (s.settings.saveChatHistory) safeSave(THREADS_KEY, next);
        return { threads: next };
      });
    },

    patchMessageInThread: (threadId, msgId, patch) => {
      set((s) => {
        const next = s.threads.map((t) =>
          t.id !== threadId
            ? t
            : {
                ...t,
                updatedAt: new Date().toISOString(),
                messages: t.messages.map((m) => (m.id === msgId ? { ...m, ...patch } : m)),
              }
        );
        if (s.settings.saveChatHistory) safeSave(THREADS_KEY, next);
        return { threads: next };
      });
    },

    syncWorkerStatus: async () => {
      try {
        const st = await fetchWorkerEngineStatus();
        set({ engineStatus: st });
      } catch {
        // Worker lazy-inits on demand
      }
    },

    reloadHuggingFaceModels: async () => {
      const token = get().settings.hfToken.trim() || undefined;
      try {
        const st = await reloadWorkerModels(token, (p) => {
          set({
            activeModelProgress: {
              modelId: p.modelId || 'Hugging Face',
              file: p.file || '',
              progress: p.progress,
              status: p.status,
            },
          });
        });
        set({ engineStatus: st, activeModelProgress: null });
        return { ok: true, message: 'Modelle erfolgreich von Hugging Face neu geladen.' };
      } catch (err) {
        set({ activeModelProgress: null });
        return {
          ok: false,
          message: err instanceof Error ? err.message : String(err),
        };
      }
    },

    clearLocalModelCache: async () => {
      const st = await clearWorkerModelCache();
      set({ engineStatus: st, activeModelProgress: null });
    },

    exportAllDataAsJson: () => {
      const s = get();
      return JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          app: 'Vela Studio',
          settings: { ...s.settings, hfToken: '', groqApiKey: '' },
          memories: s.memories,
          threads: s.threads,
        },
        null,
        2
      );
    },

    setActiveModelProgress: (activeModelProgress) => set({ activeModelProgress }),

    stopActiveChatGeneration: () => {
      const reqId = get().activeChatRequestId;
      if (reqId) {
        abortChatInWorker(reqId);
      }
      set({ isChatGenerating: false, activeChatRequestId: null });
    },

    sendLocalChatMessage: async (rawUserText, extraAttachments) => {
      const text = rawUserText.trim();
      if (!text || get().isChatGenerating) return;

      const state = get();
      const threadId = state.activeThreadId;
      const userMsgId = uid('u');
      const assistantMsgId = uid('a');

      const userMsg: VelaChatMessage = {
        id: userMsgId,
        role: 'user',
        content: text,
        timestamp: nowTimeLabel(),
        attachments: extraAttachments,
      };
      const assistantPlaceholder: VelaChatMessage = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        timestamp: nowTimeLabel(),
        isStreaming: true,
      };

      state.appendMessageToActive(userMsg, text);
      get().appendMessageToActive(assistantPlaceholder);

      const historyThread = get().threads.find((t) => t.id === threadId);
      const priorMsgs = (historyThread?.messages || [])
        .filter((m) => m.id !== assistantMsgId && !m.isError && m.content.trim().length > 0)
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const systemPrompt = buildVelaSystemPrompt({
        memories: get().memories,
        personalization: get().settings,
        memoryEnabled: get().settings.memoryEnabled,
        webSearchEnabled: get().settings.webSearchEnabled,
        lang: get().settings.language,
      });

      const messagesPayload = [
        { role: 'system' as const, content: systemPrompt },
        ...priorMsgs,
      ];

      set({ isChatGenerating: true });

      try {
        const call = generateChatInWorker({
          messages: messagesPayload,
          hfToken: get().settings.hfToken.trim() || undefined,
          maxNewTokens: 512,
          temperature: 0.45,
          onProgress: (p) => {
            set({
              activeModelProgress: {
                modelId: p.modelId || 'myriaaa/vela-ai-chat-v1',
                file: p.file || 'ONNX',
                progress: p.progress,
                status: p.status,
              },
            });
          },
          onToken: (_tok, full) => {
            const { cleanedText } = extractMemoryCommands(full);
            get().patchMessageInThread(threadId, assistantMsgId, {
              content: cleanedText,
              isStreaming: true,
            });
          },
        });

        set({ activeChatRequestId: call.requestId });
        const firstPass = await call.promise;
        set({ activeModelProgress: null });

        let rawAnswer = firstPass.text;
        let searchSources: VelaSearchResult[] | undefined;

        // Check whether myriaaa/vela-ai-chat-v1 invoked [SEARCH: ...]
        const searchCmd = get().settings.webSearchEnabled
          ? extractSearchCommand(rawAnswer)
          : { query: null, cleanedText: rawAnswer };

        if (searchCmd.query) {
          get().patchMessageInThread(threadId, assistantMsgId, {
            searchStatus: `Suche im Web nach „${searchCmd.query}“…`,
            content: searchCmd.cleanedText,
          });

          const searchResp = await fetch(`${resolveApiBase()}/api/search`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              query: searchCmd.query,
              lang: get().settings.language,
              limit: 5,
            }),
          });
          const searchJson = (await searchResp.json().catch(() => ({}))) as {
            results?: VelaSearchResult[];
          };
          searchSources = Array.isArray(searchJson.results) ? searchJson.results : [];

          const followupPrompt = buildSearchFollowupPrompt(
            text,
            searchCmd.query,
            searchSources
          );

          const call2 = generateChatInWorker({
            messages: [
              ...messagesPayload,
              { role: 'assistant', content: `[SEARCH: ${searchCmd.query}]` },
              { role: 'user', content: followupPrompt },
            ],
            hfToken: get().settings.hfToken.trim() || undefined,
            maxNewTokens: 512,
            temperature: 0.35,
            onToken: (_tok, full) => {
              const { cleanedText } = extractMemoryCommands(full);
              get().patchMessageInThread(threadId, assistantMsgId, {
                content: cleanedText,
                searchStatus: undefined,
                sources: searchSources,
                isStreaming: true,
              });
            },
          });
          set({ activeChatRequestId: call2.requestId });
          const secondPass = await call2.promise;
          rawAnswer = secondPass.text;
        }

        // Parse & persist any [SAVE_MEMORY: ...] tags
        const { cleanedText, savedFacts } = extractMemoryCommands(rawAnswer);
        const savedMemories: Array<{ id: string; content: string }> = [];
        if (get().settings.memoryEnabled && savedFacts.length > 0) {
          for (const fact of savedFacts) {
            const added = get().addMemory(fact, 'ai');
            if (added) savedMemories.push({ id: added.id, content: added.content });
          }
        }

        get().patchMessageInThread(threadId, assistantMsgId, {
          content: cleanedText || rawAnswer,
          isStreaming: false,
          searchStatus: undefined,
          sources: searchSources,
          savedMemories: savedMemories.length > 0 ? savedMemories : undefined,
        });
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Antwort über myriaaa/vela-ai-chat-v1 fehlgeschlagen.';
        get().patchMessageInThread(threadId, assistantMsgId, {
          content: msg,
          isStreaming: false,
          isError: true,
          searchStatus: undefined,
        });
      } finally {
        set({
          isChatGenerating: false,
          activeChatRequestId: null,
          activeModelProgress: null,
        });
      }
    },
  };
});
