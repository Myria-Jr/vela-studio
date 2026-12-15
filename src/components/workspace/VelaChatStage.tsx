import React, { useEffect, useRef } from 'react';
import {
  AlertCircle,
  Brain,
  CheckCircle2,
  ExternalLink,
  Film,
  Globe,
  Loader2,
  Scissors,
  Settings,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useVelaSettingsStore } from '../../store/useVelaSettingsStore';
import { AttachmentChip } from '../studio/AttachmentChip';
import { RenderJobPanel } from '../studio/RenderJobPanel';
import { VelaDecisionCard } from '../studio/VelaDecisionCard';
import { VelaLogo } from '../ui/VelaLogo';

const STARTER_CARDS = [
  {
    icon: Scissors,
    title: 'Video automatisch schneiden',
    desc: 'Nutzt myriaaa/vela-ai-v5 + Whisper ONNX + FFmpeg.wasm',
    action: 'cut',
    prompt: 'Schneide alle Sprechpausen raus, setze dynamische Zooms und brenne animierte Untertitel ein.',
  },
  {
    icon: Globe,
    title: 'Mit Web-Suche recherchieren',
    desc: 'myriaaa/vela-ai-chat-v1 sucht via /api/search nach Fakten',
    action: 'chat',
    prompt: 'Recherchiere aktuelle TikTok Video Retention Tipps 2026 und merke dir die 3 wichtigsten.',
  },
  {
    icon: Brain,
    title: 'Stil im Gedächtnis speichern',
    desc: 'Speichert deinen Creator-Stil dauerhaft via [SAVE_MEMORY]',
    action: 'chat',
    prompt: 'Merke dir für alle zukünftigen Edits: Ich mache schnelle Gaming-Clips im 9:16 Hochformat.',
  },
  {
    icon: Film,
    title: 'Video-Stage & Timeline öffnen',
    desc: 'Vorschau-Player, Reframe und Live-Export ansehen',
    action: 'stage',
    prompt: '',
  },
];

export const VelaChatStage: React.FC = () => {
  const activeThread = useVelaSettingsStore((s) =>
    s.threads.find((t) => t.id === s.activeThreadId)
  );
  const sendLocalChatMessage = useVelaSettingsStore((s) => s.sendLocalChatMessage);
  const activeModelProgress = useVelaSettingsStore((s) => s.activeModelProgress);
  const openSettings = useVelaSettingsStore((s) => s.openSettings);
  const setWorkspaceMode = useVelaSettingsStore((s) => s.setWorkspaceMode);

  const runCutBridge = useEditorStore((s) => s.runCutBridge);
  const isAiExecuting = useEditorStore((s) => s.isAiExecuting);
  const pipelineStages = useEditorStore((s) => s.pipelineStages);
  const pipelineProgressPct = useEditorStore((s) => s.pipelineProgressPct);
  const mediaUploadError = useEditorStore((s) => s.mediaUploadError);
  const clearMediaUploadError = useEditorStore((s) => s.clearMediaUploadError);

  const endRef = useRef<HTMLDivElement>(null);
  const messages = activeThread?.messages || [];

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isAiExecuting, activeModelProgress?.progress]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-4">
      <div className="max-w-3xl mx-auto space-y-4">
        {/* Welcome Screen */}
        {messages.length === 0 && !isAiExecuting && (
          <div className="py-8 sm:py-12 text-center space-y-6">
            <div className="flex justify-center">
              <VelaLogo className="w-16 h-16" showAura animated />
            </div>
            <div className="space-y-2 max-w-xl mx-auto">
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                Vela Studio · Lokale ONNX-KI
              </h1>
              <p className="text-[13.5px] text-[#A1A1AA] leading-relaxed">
                Chat, Gedächtnis &amp; Regie laufen über{' '}
                <code className="text-sky-300">myriaaa/vela-ai-chat-v1</code> und{' '}
                <code className="text-sky-300">myriaaa/vela-ai-v5</code> direkt in deinem Browser
                (Web Worker + WebGPU/WASM). Keine fremden Chat-APIs.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left pt-2">
              {STARTER_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => {
                      if (card.action === 'stage') {
                        setWorkspaceMode('stage');
                      } else if (card.action === 'cut') {
                        runCutBridge(card.prompt);
                      } else {
                        sendLocalChatMessage(card.prompt);
                      }
                    }}
                    className="liquid-glass-surface rounded-[14px] p-3.5 text-left hover:border-white/25 transition space-y-1"
                  >
                    <div className="flex items-center gap-2 text-[13px] font-semibold text-white">
                      <Icon className="w-4 h-4 text-sky-300 shrink-0" />
                      <span>{card.title}</span>
                    </div>
                    <p className="text-[11.5px] text-[#888888] leading-snug">{card.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Chat Messages */}
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${
              msg.role === 'user' ? 'items-end' : 'items-start'
            }`}
          >
            <div
              className={`max-w-[92%] sm:max-w-[85%] rounded-[16px] px-4 py-3 space-y-2 ${
                msg.role === 'user'
                  ? 'bg-white/[0.09] border border-white/[0.16] text-white'
                  : msg.isError
                  ? 'liquid-glass-surface border-rose-400/35 text-rose-100'
                  : 'liquid-glass-surface text-[#EDEDED]'
              }`}
            >
              <div className="flex items-center justify-between gap-4 font-mono text-[9.5px] text-[#888888]">
                <span>
                  {msg.role === 'user' ? 'DU' : 'VELA (ONNX BROWSER)'}
                </span>
                <span className="tabular-timecode">{msg.timestamp}</span>
              </div>

              {msg.attachments && msg.attachments.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {msg.attachments.map((att) => (
                    <AttachmentChip key={att.assetId} item={att} compact />
                  ))}
                </div>
              )}

              {msg.searchStatus && (
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-500/15 border border-sky-400/30 text-[11.5px] text-sky-200">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>{msg.searchStatus}</span>
                </div>
              )}

              {(msg.content || msg.isStreaming) && (
                <div className="flex items-start gap-2">
                  {msg.isError && <AlertCircle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />}
                  <div className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
                    {msg.content || (msg.isStreaming ? 'Denkt im Browser…' : '')}
                    {msg.isStreaming && (
                      <span className="inline-block w-1.5 h-3.5 ml-1 bg-sky-300 animate-pulse align-middle" />
                    )}
                  </div>
                </div>
              )}

              {/* Saved Memory Chips */}
              {msg.savedMemories && msg.savedMemories.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {msg.savedMemories.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => openSettings('memory')}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/15 border border-emerald-400/35 text-[11px] text-emerald-200 hover:bg-emerald-500/25 transition"
                    >
                      <Brain className="w-3 h-3 shrink-0" />
                      <span>Im Gedächtnis gespeichert: {m.content}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Clickable Web Search Source Chips */}
              {msg.sources && msg.sources.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {msg.sources.map((src) => (
                    <a
                      key={src.url}
                      href={src.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/[0.12] text-[10.5px] text-sky-200 hover:border-sky-400/45 transition max-w-[240px]"
                    >
                      <Globe className="w-3 h-3 shrink-0" />
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                    </a>
                  ))}
                </div>
              )}

              {/* Quick Settings Button if Error */}
              {msg.isError && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => openSettings('engine')}
                    className="vercel-btn-secondary rounded-[8px] px-3 h-7 text-[11px] inline-flex items-center gap-1.5"
                  >
                    <Settings className="w-3 h-3" />
                    <span>Eigene KI-Engine prüfen</span>
                  </button>
                </div>
              )}

              {/* Interactive Video Cut Overview */}
              {msg.velaClassificationId && (
                <VelaDecisionCard classificationId={msg.velaClassificationId} />
              )}
            </div>
          </div>
        ))}

        {/* Active Model Download Progress */}
        {activeModelProgress && (
          <div className="liquid-glass-surface rounded-[14px] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2 font-mono text-[11px]">
              <span className="flex items-center gap-2 text-sky-200 truncate">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span className="truncate">
                  Lade {activeModelProgress.modelId}: {activeModelProgress.file.split('/').pop()}
                </span>
              </span>
              <span className="text-white tabular-timecode shrink-0">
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

        {/* Active Video Cut Pipeline Card */}
        {isAiExecuting && (
          <div className="liquid-glass-surface rounded-[14px] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-[12px] font-semibold text-white">
              <span className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-sky-300" />
                <span>Schnitt-Pipeline (Audio → Whisper → myriaaa/vela-ai-v5 → Plan)</span>
              </span>
              <span className="font-mono text-[11px] tabular-timecode">
                {Math.round(pipelineProgressPct)}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-200"
                style={{ width: `${Math.max(5, pipelineProgressPct)}%` }}
              />
            </div>
            <div className="space-y-1">
              {pipelineStages.map((st, idx) => (
                <div key={st.key} className="flex items-start gap-2 text-[11px]">
                  {st.status === 'done' || st.status === 'skipped' ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                  ) : st.status === 'running' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300 shrink-0 mt-0.5" />
                  ) : st.status === 'error' ? (
                    <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                  ) : (
                    <span className="w-3.5 h-3.5 rounded-full border border-white/25 inline-block shrink-0 mt-0.5" />
                  )}
                  <span className="text-[#E4E4E7]">
                    {idx + 1}. {st.label}:{' '}
                    <span className="text-[#888888]">{st.detail}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {mediaUploadError && (
          <div className="rounded-[12px] bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-[12px] text-rose-200 flex items-center justify-between gap-2">
            <span>{mediaUploadError}</span>
            <button type="button" onClick={clearMediaUploadError} className="underline text-[11px]">
              OK
            </button>
          </div>
        )}

        <RenderJobPanel />
        <div ref={endRef} />
      </div>
    </div>
  );
};
