import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  AudioLines,
  Captions,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  Film,
  Loader2,
  Move,
  Palette,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { formatShortSec } from '../../utils/timecode';
import { FrameMatchIcon, VelaLogo } from '../ui/StudioIcons';
import { AttachmentChip } from './AttachmentChip';
import { ChatComposer } from './ChatComposer';
import { CutPlanCard } from './CutPlanCard';
import { RenderJobPanel } from './RenderJobPanel';
import { VelaDecisionCard } from './VelaDecisionCard';

const CREATOR_RECIPES = [
  {
    label: 'TikTok Viral Commentary',
    badge: '0.08s Breath · Pop Subs',
    prompt:
      'Apply TikTok viral commentary style (EntenKonig): aggressive 0.08s silence removal, snappy 1.35s cuts, 112% alternating emphasis zoom pushes, center-bottom pop captions, and pop SFX topic switches',
  },
  {
    label: 'Gaming & Leaker News',
    badge: 'LEAK // UPDATE',
    prompt:
      'Apply Gaming & Fortnite Leaker news style: rapid-fire 1.4s cuts, 114% punch micro-zooms, Gaming Clarity Boost contrast, bold uppercase outlined captions, and a top LEAK // UPDATE headline badge',
  },
  {
    label: 'Fast-Cut Viral Shorts',
    badge: 'Hook Burst',
    prompt:
      'Apply Fast-Cut Viral Shorts style: hook-heavy speed-ramp burst opening, 1.5s rhythmic whip-pan cuts, crisp grade, and slide-up captions',
  },
  {
    label: 'Clean Creator Vlog',
    badge: 'Editorial · Ducked Score',
    prompt:
      'Apply Clean Creator Vlog style: natural human 2.4s pacing, Warm Stone film grade, minimal lowercase subtitles, and ducked ambient score',
  },
];

interface StudioDirectorSheetProps {
  variant: 'desktop-side' | 'mobile-sheet';
  onClose: () => void;
}

export const StudioDirectorSheet: React.FC<StudioDirectorSheetProps> = ({
  variant,
  onClose,
}) => {
  const { t } = useI18n();
  const aiSubMode = useEditorStore((s) => s.aiSubMode);
  const setAiSubMode = useEditorStore((s) => s.setAiSubMode);
  const aiMessages = useEditorStore((s) => s.aiMessages);
  const isAiExecuting = useEditorStore((s) => s.isAiExecuting);
  const runAiDirectorPrompt = useEditorStore((s) => s.runAiDirectorPrompt);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const cutPlansById = useEditorStore((s) => s.cutPlansById);
  const modelDownloadState = useEditorStore((s) => s.modelDownloadState);
  const geminiConfig = useEditorStore((s) => s.geminiConfig);
  const selectedEngineModel = useEditorStore((s) => s.selectedEngineModel);
  const pipelineStages = useEditorStore((s) => s.pipelineStages);
  const pipelineProgressPct = useEditorStore((s) => s.pipelineProgressPct);
  const mediaUploadError = useEditorStore((s) => s.mediaUploadError);
  const clearMediaUploadError = useEditorStore((s) => s.clearMediaUploadError);
  const missingKeyPrompt = useEditorStore((s) => s.missingKeyPrompt);
  const retryLastWithLocalDsp = useEditorStore((s) => s.retryLastWithLocalDsp);
  const clearMissingKeyPrompt = useEditorStore((s) => s.clearMissingKeyPrompt);
  const setApiModalOpen = useEditorStore((s) => s.setApiModalOpen);

  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const referenceAssetId = useEditorStore((s) => s.referenceAssetId);
  const targetAssetId = useEditorStore((s) => s.targetAssetId);
  const activeStyleDna = useEditorStore((s) => s.activeStyleDna);
  const matchIntensity = useEditorStore((s) => s.matchIntensity);
  const isScanningDna = useEditorStore((s) => s.isScanningDna);
  const dnaScanProgress = useEditorStore((s) => s.dnaScanProgress);
  const dnaScanStage = useEditorStore((s) => s.dnaScanStage);

  const uploadFiles = useEditorStore((s) => s.uploadFiles);
  const setReferenceAssetId = useEditorStore((s) => s.setReferenceAssetId);
  const scanReferenceStyleDna = useEditorStore((s) => s.scanReferenceStyleDna);
  const toggleDnaDomain = useEditorStore((s) => s.toggleDnaDomain);
  const setMatchIntensity = useEditorStore((s) => s.setMatchIntensity);
  const applyActiveStyleDna = useEditorStore((s) => s.applyActiveStyleDna);
  const saveActiveStyleDnaToVault = useEditorStore((s) => s.saveActiveStyleDnaToVault);
  const runCompleteReferenceCut = useEditorStore((s) => s.runCompleteReferenceCut);
  const setPrimaryRawVideo = useEditorStore((s) => s.setPrimaryRawVideo);

  const [expandedEdl, setExpandedEdl] = useState<Record<string, boolean>>({});
  const [savedToast, setSavedToast] = useState(false);
  const [refMode, setRefMode] = useState<'complete' | 'modular'>('complete');

  const rawUploadRef = useRef<HTMLInputElement>(null);
  const refUploadRef = useRef<HTMLInputElement>(null);
  const scrollEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [aiMessages.length, isAiExecuting]);

  const videoAssets = mediaAssets.filter((a) => a.kind === 'video');
  const refAsset = videoAssets.find((a) => a.id === referenceAssetId) || videoAssets[1];
  const targetAsset = videoAssets.find((a) => a.id === targetAssetId) || videoAssets[0];

  const handleUploadSlot = async (files: FileList | null, slot: 'reference' | 'target') => {
    if (!files?.length) return;
    const imported = await uploadFiles(files);
    const firstVid = imported.find((a) => a.kind === 'video');
    if (firstVid) {
      if (slot === 'reference') setReferenceAssetId(firstVid.id);
      else setPrimaryRawVideo(firstVid.id);
    }
  };

  const handleSheetDrop = async (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer.files?.length) {
      setAiSubMode('prompt');
      await addChatAttachments(e.dataTransfer.files);
    }
  };

  const containerClass =
    variant === 'desktop-side'
      ? 'liquid-glass-elevated w-[388px] xl:w-[418px] h-full rounded-[14px] flex flex-col overflow-hidden shrink-0'
      : 'liquid-glass-elevated fixed inset-x-0 bottom-0 top-auto z-50 h-[84dvh] rounded-t-[18px] flex flex-col overflow-hidden';

  const motionProps =
    variant === 'desktop-side'
      ? {
          initial: { x: 20, opacity: 0 },
          animate: { x: 0, opacity: 1 },
          exit: { x: 20, opacity: 0 },
          transition: { type: 'spring' as const, stiffness: 380, damping: 34 },
        }
      : {
          initial: { y: '100%' },
          animate: { y: 0 },
          exit: { y: '100%' },
          transition: { type: 'spring' as const, stiffness: 360, damping: 34 },
          drag: 'y' as const,
          dragConstraints: { top: 0, bottom: 320 },
          dragElastic: 0.16,
          onDragEnd: (_: unknown, info: { offset: { y: number } }) => {
            if (info.offset.y > 110) onClose();
          },
        };

  return (
    <motion.aside
      {...motionProps}
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onDrop={handleSheetDrop}
      className={containerClass}
    >
      {variant === 'mobile-sheet' && (
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25" />
        </div>
      )}

      {/* Header */}
      <div className="px-3.5 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0 bg-[#050505]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-[8px] bg-black border border-white/[0.14] flex items-center justify-center shrink-0">
            <VelaLogo className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-semibold text-[#EDEDED] tracking-tight truncate">
              {t('consoleTitle')}
            </div>
            <button
              type="button"
              onClick={() => setApiModalOpen(true)}
              className="font-mono text-[10px] text-[#888888] hover:text-white flex items-center gap-1.5 truncate transition"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  selectedEngineModel !== 'local-dsp' || geminiConfig.connected
                    ? 'bg-emerald-400'
                    : 'bg-white/60'
                }`}
              />
              <span className="truncate">
                {selectedEngineModel === 'vela-v5-onnx'
                  ? 'myriaaa/vela-ai-v5 (ONNX) · FFmpeg.wasm'
                  : selectedEngineModel === 'groq-cloud'
                  ? 'Groq Whisper+Llama · FFmpeg.wasm'
                  : selectedEngineModel === 'gemini-byok'
                  ? 'Gemini API · FFmpeg.wasm'
                  : 'Lokale Audio-DSP · FFmpeg.wasm'}
              </span>
            </button>
          </div>
        </div>

        <button
          onClick={onClose}
          aria-label="Close Studio Console"
          className="w-9 h-9 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="px-3.5 pt-2.5 shrink-0">
        <div className="rounded-[10px] bg-[#050505] border border-white/[0.10] p-1 grid grid-cols-2 gap-1">
          <button
            onClick={() => setAiSubMode('prompt')}
            className={`min-h-[34px] rounded-[7px] text-[12px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              aiSubMode === 'prompt'
                ? 'studio-btn-primary font-semibold'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            <VelaLogo className="w-3.5 h-3.5 shrink-0" inverted={aiSubMode === 'prompt'} />
            <span>{t('tabCommand')}</span>
          </button>
          <button
            onClick={() => setAiSubMode('style-dna')}
            className={`min-h-[34px] rounded-[7px] text-[12px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              aiSubMode === 'style-dna'
                ? 'studio-btn-primary font-semibold'
                : 'text-[#888888] hover:text-white'
            }`}
          >
            <FrameMatchIcon className="w-3.5 h-3.5 shrink-0" />
            <span>{t('tabMatch')}</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {aiSubMode === 'prompt' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3">
            {/* One-Tap Creator Editing Styles */}
            <div className="space-y-1.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.10em] text-[#888888]">
                Creator Presets
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CREATOR_RECIPES.map((chip) => (
                  <button
                    key={chip.label}
                    onClick={() => runAiDirectorPrompt(chip.prompt)}
                    disabled={isAiExecuting}
                    title={`Apply ${chip.label}`}
                    className="liquid-pill rounded-[10px] px-2.5 py-2 text-left transition disabled:opacity-45 min-w-0"
                  >
                    <div className="text-[11.5px] font-medium text-[#EDEDED] truncate">
                      {chip.label}
                    </div>
                    <div className="font-mono text-[9.5px] text-[#888888] truncate">
                      {chip.badge}
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation History */}
            <div className="space-y-2.5 pt-1">
              {aiMessages.map((msg) => {
                const planEntry = msg.cutPlanId ? cutPlansById[msg.cutPlanId] : undefined;
                return (
                  <div
                    key={msg.id}
                    className={`rounded-[12px] p-3 text-[12.5px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-white/[0.07] border border-white/[0.15] ml-4 text-[#EDEDED]'
                        : msg.isError
                        ? 'bg-white/[0.04] border border-white/[0.22] mr-1 text-[#EDEDED]'
                        : 'bg-[#0A0A0A] border border-white/[0.10] mr-1 text-[#EDEDED]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1 font-mono text-[10px] text-[#888888]">
                      <span>{msg.role === 'user' ? 'COMMAND' : 'VELA ENGINE'}</span>
                      <span className="tabular-timecode">{msg.timestamp}</span>
                    </div>

                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-2">
                        {msg.attachments.map((att) => (
                          <AttachmentChip key={att.assetId} item={att} compact />
                        ))}
                      </div>
                    )}

                    <div className="flex items-start gap-2">
                      {msg.isError && (
                        <AlertCircle className="w-4 h-4 text-white shrink-0 mt-0.5" />
                      )}
                      <p className="text-[#EDEDED] break-words">{msg.content}</p>
                    </div>

                    {msg.checklist && msg.checklist.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-white/[0.07] space-y-1">
                        {msg.checklist.map((step) => (
                          <div
                            key={step.id}
                            className="flex items-center gap-1.5 text-[11px] text-[#A1A1A1]"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#EDEDED] shrink-0" />
                            <span>{step.label}</span>
                          </div>
                        ))}
                      </div>
                    )}

                    {msg.velaClassificationId && (
                      <VelaDecisionCard classificationId={msg.velaClassificationId} />
                    )}

                    {planEntry && (
                      <CutPlanCard
                        plan={planEntry.plan}
                        stats={planEntry.stats}
                        engine={planEntry.engine}
                      />
                    )}

                    {msg.edl && !planEntry && (
                      <div className="mt-2 pt-2 border-t border-white/[0.07]">
                        <button
                          onClick={() =>
                            setExpandedEdl((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                          }
                          className="flex items-center gap-1 font-mono text-[10.5px] text-[#888888] hover:text-white transition"
                        >
                          <Code2 className="w-3 h-3" />
                          <span>Edit Decision List</span>
                          {expandedEdl[msg.id] ? (
                            <ChevronDown className="w-3 h-3" />
                          ) : (
                            <ChevronRight className="w-3 h-3" />
                          )}
                        </button>
                        {expandedEdl[msg.id] && (
                          <pre className="mt-2 p-2.5 rounded-[8px] bg-black border border-white/[0.08] text-[10px] font-mono text-[#A1A1A1] overflow-x-auto max-h-44">
                            {JSON.stringify(msg.edl, null, 2)}
                          </pre>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {isAiExecuting && (
                <div className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.16] p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-[11.5px] font-semibold text-white">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                      <span>Verarbeitungspipeline</span>
                    </span>
                    <span className="font-mono text-[10.5px] tabular-timecode">
                      {Math.round(pipelineProgressPct)}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                    <div
                      className="h-full bg-white transition-all duration-200"
                      style={{ width: `${Math.max(5, pipelineProgressPct)}%` }}
                    />
                  </div>
                  {modelDownloadState && (
                    <div className="rounded-[8px] bg-black border border-white/[0.10] px-2.5 py-2 space-y-1">
                      <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                        <span className="text-[#D4D4D8] truncate">
                          ONNX Download: {modelDownloadState.file.split('/').pop()}
                        </span>
                        <span className="text-white tabular-timecode shrink-0">
                          {Math.round(modelDownloadState.progressPct)}%
                        </span>
                      </div>
                      <div className="h-1 rounded-full bg-white/[0.08] overflow-hidden">
                        <div
                          className="h-full bg-emerald-400 transition-all duration-150"
                          style={{
                            width: `${Math.max(3, Math.round(modelDownloadState.progressPct))}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                  <div className="space-y-1.5">
                    {pipelineStages.map((st, idx) => (
                      <div key={st.key} className="flex items-start gap-2 text-[11px]">
                        {st.status === 'done' || st.status === 'skipped' ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : st.status === 'running' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-white shrink-0 mt-0.5" />
                        ) : st.status === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                        ) : (
                          <span className="w-3.5 h-3.5 rounded-full border border-white/25 inline-block shrink-0 mt-0.5" />
                        )}
                        <div className="min-w-0">
                          <span className="text-[#EDEDED] font-medium">
                            {idx + 1}. {st.label}
                          </span>
                          <span className="text-[#888888] ml-1.5">— {st.detail}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {!isAiExecuting &&
                pipelineStages.some((st) => st.status === 'done' || st.status === 'error') && (
                  <div className="rounded-[12px] bg-[#080809] border border-white/[0.10] p-3 space-y-1.5">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
                      Pipeline-Status (Audio → Transkript → Schnitt → Render)
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
                      {pipelineStages.map((st, idx) => (
                        <div
                          key={st.key}
                          className="rounded-[8px] bg-black border border-white/[0.08] px-2 py-1.5 flex items-center gap-1.5 min-w-0"
                        >
                          {st.status === 'done' ? (
                            <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                          ) : st.status === 'running' ? (
                            <Loader2 className="w-3 h-3 animate-spin text-white shrink-0" />
                          ) : st.status === 'error' ? (
                            <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                          ) : (
                            <span className="w-2.5 h-2.5 rounded-full border border-white/25 shrink-0" />
                          )}
                          <span className="text-[#D4D4D8] truncate">
                            {idx + 1}. {st.label}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

              {mediaUploadError && (
                <div className="rounded-[12px] bg-rose-500/15 border border-rose-400/35 p-3 text-[11.5px] text-rose-200 flex items-start justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{mediaUploadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={clearMediaUploadError}
                    aria-label="Hinweis schließen"
                    className="text-rose-200 hover:text-white shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {missingKeyPrompt && (
                <div className="rounded-[12px] bg-[#111114] border border-white/25 p-3.5 space-y-2.5">
                  <div className="text-[12px] font-semibold text-white">
                    Kein Server- oder Browser-API-Schlüssel hinterlegt
                  </div>
                  <p className="text-[11.5px] text-[#A1A1A1] leading-relaxed">
                    {missingKeyPrompt.message}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        clearMissingKeyPrompt();
                        setApiModalOpen(true);
                      }}
                      className="studio-btn-primary rounded-[8px] px-3 h-8 text-[11.5px] font-semibold"
                    >
                      API-Key eingeben
                    </button>
                    <button
                      type="button"
                      onClick={() => retryLastWithLocalDsp()}
                      className="vercel-btn-secondary rounded-[8px] px-3 h-8 text-[11.5px] font-medium text-white"
                    >
                      Mit lokaler Audio-DSP fortfahren
                    </button>
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>
          </div>

          {/* Live FFmpeg Background Render Progress Card */}
          <div className="px-3.5 pb-2 shrink-0 bg-[#050505]">
            <RenderJobPanel />
          </div>

          {/* Multimodal File + Text Composer */}
          <ChatComposer />
        </div>
      ) : (
        /* Match My Cut / Reference Cut Tab — Complete 1-Click vs Modular */
        <div className="flex-1 overflow-y-auto px-3.5 py-3 space-y-3.5">
          {/* Complete vs Modular Selector */}
          <div className="rounded-[9px] bg-[#050505] border border-white/[0.10] p-1 grid grid-cols-2 gap-1">
            <button
              type="button"
              onClick={() => setRefMode('complete')}
              className={`min-h-[30px] rounded-[6px] text-[11px] font-medium transition ${
                refMode === 'complete' ? 'bg-white text-black font-semibold' : 'text-[#888888] hover:text-white'
              }`}
            >
              Kompletter Cut
            </button>
            <button
              type="button"
              onClick={() => setRefMode('modular')}
              className={`min-h-[30px] rounded-[6px] text-[11px] font-medium transition ${
                refMode === 'modular' ? 'bg-white text-black font-semibold' : 'text-[#888888] hover:text-white'
              }`}
            >
              Einzelne Teile
            </button>
          </div>

          {/* Dual Media Slots */}
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.10] p-2.5 space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#888888]">
                <span className="font-semibold text-[#EDEDED] truncate">Reference Cut</span>
                <button
                  onClick={() => refUploadRef.current?.click()}
                  className="text-[#A1A1A1] hover:text-white underline text-[10px] shrink-0"
                >
                  Upload
                </button>
                <input
                  ref={refUploadRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleUploadSlot(e.target.files, 'reference')}
                />
              </div>
              <div className="h-20 rounded-[8px] overflow-hidden bg-black border border-white/[0.08] relative">
                {refAsset?.thumbnails[0] ? (
                  <img
                    src={refAsset.thumbnails[0]}
                    alt={refAsset.name}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/35">
                    <Film className="w-5 h-5" />
                  </div>
                )}
                {refAsset && (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-mono text-white tabular-timecode">
                    {formatShortSec(refAsset.duration)}
                  </span>
                )}
              </div>
              <select
                aria-label="Select Reference Video"
                value={refAsset?.id || ''}
                onChange={(e) => setReferenceAssetId(e.target.value)}
                className="w-full rounded-[8px] bg-black border border-white/[0.12] px-2 py-1.5 text-[11px] text-white outline-none"
              >
                {videoAssets.map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#0A0A0A]">
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.10] p-2.5 space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#888888]">
                <span className="font-semibold text-[#EDEDED] truncate">Target Video</span>
                <button
                  onClick={() => rawUploadRef.current?.click()}
                  className="text-[#A1A1A1] hover:text-white underline text-[10px] shrink-0"
                >
                  Upload
                </button>
                <input
                  ref={rawUploadRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  onChange={(e) => handleUploadSlot(e.target.files, 'target')}
                />
              </div>
              <div className="h-20 rounded-[8px] overflow-hidden bg-black border border-white/[0.08] relative">
                {targetAsset?.thumbnails[0] ? (
                  <img
                    src={targetAsset.thumbnails[0]}
                    alt={targetAsset.name}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/35">
                    <Upload className="w-5 h-5" />
                  </div>
                )}
                {targetAsset && (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/85 text-[9px] font-mono text-white tabular-timecode">
                    {formatShortSec(targetAsset.duration)}
                  </span>
                )}
              </div>
              <select
                aria-label="Select Target Raw Video"
                value={targetAsset?.id || ''}
                onChange={(e) => setPrimaryRawVideo(e.target.value)}
                className="w-full rounded-[8px] bg-black border border-white/[0.12] px-2 py-1.5 text-[11px] text-white outline-none"
              >
                {videoAssets.map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#0A0A0A]">
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Analyze / 1-Click Complete Trigger */}
          {refMode === 'complete' ? (
            <button
              type="button"
              onClick={() => runCompleteReferenceCut()}
              disabled={isScanningDna}
              className="w-full min-h-[44px] rounded-[10px] studio-btn-primary text-[12.5px] font-semibold flex items-center justify-center gap-2 transition"
            >
              <FrameMatchIcon className={`w-4 h-4 shrink-0 ${isScanningDna ? 'animate-pulse' : ''}`} />
              <span>
                {isScanningDna
                  ? `Übernehme Referenz-Cut (${dnaScanProgress}%)`
                  : 'Kompletten Referenz-Cut übernehmen'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => scanReferenceStyleDna()}
              disabled={isScanningDna}
              className="w-full min-h-[42px] rounded-[10px] vercel-btn-secondary text-[12.5px] font-medium flex items-center justify-center gap-2 transition"
            >
              <ScanLine className={`w-4 h-4 text-white ${isScanningDna ? 'animate-pulse' : ''}`} />
              <span>
                {isScanningDna
                  ? `Analysiere Referenz (${dnaScanProgress}%)`
                  : activeStyleDna
                  ? 'Referenz erneut analysieren'
                  : 'Einzelne Bausteine auslesen'}
              </span>
            </button>
          )}

          {isScanningDna && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10.5px] text-[#A1A1A1]">
                <span className="truncate">{dnaScanStage}</span>
                <span className="font-mono tabular-timecode">{dnaScanProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-200"
                  style={{ width: `${dnaScanProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Extracted Reference Profile */}
          {activeStyleDna && (
            <div className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.12] p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#EDEDED] truncate">
                    {activeStyleDna.name}
                  </div>
                  <div className="text-[11px] text-[#888888]">{activeStyleDna.summary}</div>
                </div>
                <button
                  onClick={() => {
                    saveActiveStyleDnaToVault();
                    setSavedToast(true);
                    setTimeout(() => setSavedToast(false), 1800);
                  }}
                  className="vercel-btn-secondary rounded-[8px] px-2.5 py-1 text-[10.5px] font-medium text-[#EDEDED] shrink-0 whitespace-nowrap"
                >
                  {savedToast ? 'Gespeichert ✓' : 'Speichern'}
                </button>
              </div>

              <div className="space-y-1.5">
                {(
                  [
                    {
                      key: 'pacing',
                      label: 'Pacing & Cut Rhythm',
                      detail: `${activeStyleDna.pacing.avgClipDurationSec}s avg cut • ${activeStyleDna.pacing.jumpCutCadence}`,
                      icon: Film,
                      on: activeStyleDna.pacing.enabled,
                    },
                    {
                      key: 'motion',
                      label: 'Camera Framing & Transitions',
                      detail: `100%→${Math.round(activeStyleDna.motion.punchInScale * 100)}% • ${activeStyleDna.motion.dominantTransition}`,
                      icon: Move,
                      on: activeStyleDna.motion.enabled,
                    },
                    {
                      key: 'color',
                      label: 'Contrast & Look',
                      detail: activeStyleDna.color.lutId,
                      icon: Palette,
                      on: activeStyleDna.color.enabled,
                    },
                    {
                      key: 'captions',
                      label: 'Subtitles & Typography',
                      detail: `${activeStyleDna.captions.style.animation} • ${activeStyleDna.captions.style.presetId}`,
                      icon: Captions,
                      on: activeStyleDna.captions.enabled,
                    },
                    {
                      key: 'audio',
                      label: 'Score Bed & Ducking',
                      detail: `Ducking ${Math.round(activeStyleDna.audio.musicDuckDb)} dB`,
                      icon: AudioLines,
                      on: activeStyleDna.audio.enabled,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      onClick={() => toggleDnaDomain(item.key)}
                      className={`w-full rounded-[9px] px-3 py-2 flex items-center justify-between gap-2 text-left border transition ${
                        item.on
                          ? 'bg-white/[0.06] border-white/[0.16] text-white'
                          : 'bg-transparent border-white/[0.05] text-white/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0 text-[#EDEDED]" />
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-medium truncate">{item.label}</div>
                          <div className="font-mono text-[10px] text-[#888888] truncate">
                            {item.detail}
                          </div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          item.on ? 'bg-white text-black' : 'bg-white/10 text-transparent'
                        }`}
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Blend Intensity */}
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between text-[11px] text-[#A1A1A1]">
                  <span>Subtle</span>
                  <span className="font-mono font-semibold text-white tabular-timecode">
                    {Math.round(matchIntensity * 100)}%
                  </span>
                  <span>1:1 Match</span>
                </div>
                <input
                  type="range"
                  min={0.25}
                  max={1}
                  step={0.05}
                  value={matchIntensity}
                  onChange={(e) => setMatchIntensity(Number(e.target.value))}
                  className="vela-slider w-full"
                />
              </div>

              <button
                onClick={applyActiveStyleDna}
                className="w-full min-h-[42px] rounded-[10px] studio-btn-primary text-[12.5px] font-semibold flex items-center justify-center gap-2"
              >
                <FrameMatchIcon className="w-4 h-4 shrink-0" />
                <span>Stil auf Video anwenden</span>
              </button>
            </div>
          )}
        </div>
      )}
    </motion.aside>
  );
};
