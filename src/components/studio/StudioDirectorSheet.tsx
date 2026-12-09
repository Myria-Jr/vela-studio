import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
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
  Send,
  Upload,
  X,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { formatShortSec } from '../../utils/timecode';
import { ApertureIcon, FrameMatchIcon } from '../ui/StudioIcons';

const CREATOR_RECIPES = [
  {
    label: 'TikTok Viral Commentary',
    badge: 'EntenKönig Style',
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
    badge: 'Warm Stone',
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
  const aiSubMode = useEditorStore((s) => s.aiSubMode);
  const setAiSubMode = useEditorStore((s) => s.setAiSubMode);
  const aiMessages = useEditorStore((s) => s.aiMessages);
  const isAiExecuting = useEditorStore((s) => s.isAiExecuting);
  const liveChecklist = useEditorStore((s) => s.liveChecklist);
  const runAiDirectorPrompt = useEditorStore((s) => s.runAiDirectorPrompt);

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
  const setPrimaryRawVideo = useEditorStore((s) => s.setPrimaryRawVideo);

  const [promptInput, setPromptInput] = useState('');
  const [expandedEdl, setExpandedEdl] = useState<Record<string, boolean>>({});
  const [savedToast, setSavedToast] = useState(false);

  const rawUploadRef = useRef<HTMLInputElement>(null);
  const refUploadRef = useRef<HTMLInputElement>(null);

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

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!promptInput.trim() || isAiExecuting) return;
    const cmd = promptInput;
    setPromptInput('');
    await runAiDirectorPrompt(cmd);
  };

  // Fixed mobile sheet stays cleanly anchored to bottom viewport (since :where() keeps Tailwind fixed precedence)
  const containerClass =
    variant === 'desktop-side'
      ? 'liquid-glass-elevated w-[372px] xl:w-[404px] h-full rounded-[26px] flex flex-col overflow-hidden shrink-0'
      : 'liquid-glass-elevated fixed inset-x-0 bottom-0 top-auto z-50 h-[82dvh] rounded-t-[28px] flex flex-col overflow-hidden';

  const motionProps =
    variant === 'desktop-side'
      ? {
          initial: { x: 24, opacity: 0 },
          animate: { x: 0, opacity: 1 },
          exit: { x: 24, opacity: 0 },
          transition: { type: 'spring' as const, stiffness: 360, damping: 32 },
        }
      : {
          initial: { y: '100%' },
          animate: { y: 0 },
          exit: { y: '100%' },
          transition: { type: 'spring' as const, stiffness: 340, damping: 32 },
          drag: 'y' as const,
          dragConstraints: { top: 0, bottom: 320 },
          dragElastic: 0.16,
          onDragEnd: (_: unknown, info: { offset: { y: number } }) => {
            if (info.offset.y > 110) onClose();
          },
        };

  return (
    <motion.aside {...motionProps} className={containerClass}>
      {variant === 'mobile-sheet' && (
        <div className="pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25" />
        </div>
      )}

      {/* Header */}
      <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-white/[0.08] border border-white/[0.14] flex items-center justify-center shrink-0">
            <ApertureIcon className="w-4 h-4 text-[#F5F5F7]" />
          </div>
          <div className="min-w-0">
            <div className="text-[14px] font-semibold text-[#F5F5F7] tracking-tight truncate">
              Studio Director
            </div>
            <div className="text-[10.5px] text-[#A8A5A0] truncate">
              Creator Styles &amp; Reference Matching
            </div>
          </div>
        </div>

        <button
          onClick={onClose}
          aria-label="Close Studio Director"
          className="w-11 h-11 rounded-full bg-white/[0.08] hover:bg-white/[0.16] flex items-center justify-center text-white/80 hover:text-white transition shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Mode Switch Tabs */}
      <div className="px-4 pt-3 shrink-0">
        <div className="liquid-glass rounded-full p-1 grid grid-cols-2 gap-1">
          <button
            onClick={() => setAiSubMode('prompt')}
            className={`min-h-[38px] rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              aiSubMode === 'prompt'
                ? 'studio-btn-primary shadow-sm'
                : 'text-[#A8A5A0] hover:text-white'
            }`}
          >
            <ApertureIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Direct Your Edit</span>
          </button>
          <button
            onClick={() => setAiSubMode('style-dna')}
            className={`min-h-[38px] rounded-full text-[12px] font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition ${
              aiSubMode === 'style-dna'
                ? 'studio-btn-primary shadow-sm'
                : 'text-[#A8A5A0] hover:text-white'
            }`}
          >
            <FrameMatchIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Match My Cut</span>
          </button>
        </div>
      </div>

      {/* Body */}
      {aiSubMode === 'prompt' ? (
        <div className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
            {/* One-Tap Creator Editing Styles */}
            <div className="space-y-1.5">
              <div className="text-[10px] uppercase tracking-[0.14em] text-[#A8A5A0] font-semibold">
                One-Tap Creator Editing Styles
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CREATOR_RECIPES.map((chip) => (
                  <button
                    key={chip.label}
                    onClick={() => runAiDirectorPrompt(chip.prompt)}
                    disabled={isAiExecuting}
                    title={`Apply ${chip.label}`}
                    className="liquid-pill rounded-2xl px-3 py-2 text-left hover:bg-white/[0.12] transition disabled:opacity-45 min-w-0"
                  >
                    <div className="text-[11.5px] font-semibold text-[#F5F5F7] truncate">
                      {chip.label}
                    </div>
                    <div className="text-[10px] text-[#A8A5A0] truncate">{chip.badge}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Conversation History */}
            <div className="space-y-2.5 pt-1">
              {aiMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-2xl p-3 text-[12.5px] leading-relaxed ${
                    msg.role === 'user'
                      ? 'm3-tonal-pill ml-6 text-white'
                      : 'bg-white/[0.04] border border-white/[0.08] mr-2 text-[#F5F5F7]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 text-[10px] text-[#A8A5A0]">
                    <span className="font-medium text-[#D6D3CD]">
                      {msg.role === 'user' ? 'Director Note' : 'Studio Director'}
                    </span>
                    <span className="tabular-timecode">{msg.timestamp}</span>
                  </div>
                  <p>{msg.content}</p>

                  {msg.checklist && msg.checklist.length > 0 && (
                    <div className="mt-2 pt-2 border-t border-white/[0.07] space-y-1">
                      {msg.checklist.map((step) => (
                        <div
                          key={step.id}
                          className="flex items-center gap-1.5 text-[11px] text-[#D6D3CD]"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#D6D3CD] shrink-0" />
                          <span>{step.label}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {msg.edl && (
                    <div className="mt-2 pt-2 border-t border-white/[0.07]">
                      <button
                        onClick={() =>
                          setExpandedEdl((prev) => ({ ...prev, [msg.id]: !prev[msg.id] }))
                        }
                        className="flex items-center gap-1 text-[10.5px] text-[#A8A5A0] hover:text-white transition"
                      >
                        <Code2 className="w-3 h-3" />
                        <span>Inspect Edit Decision List</span>
                        {expandedEdl[msg.id] ? (
                          <ChevronDown className="w-3 h-3" />
                        ) : (
                          <ChevronRight className="w-3 h-3" />
                        )}
                      </button>
                      {expandedEdl[msg.id] && (
                        <pre className="mt-2 p-2.5 rounded-xl bg-black/55 border border-white/[0.07] text-[10px] font-mono text-[#D6D3CD] overflow-x-auto max-h-44">
                          {JSON.stringify(msg.edl, null, 2)}
                        </pre>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {isAiExecuting && liveChecklist.length > 0 && (
                <div className="rounded-2xl bg-white/[0.05] border border-white/[0.12] p-3 space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#F5F5F7] flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F5F5F7]" />
                    <span>Assembling sequence...</span>
                  </div>
                  {liveChecklist.map((step) => (
                    <div
                      key={step.id}
                      className="flex items-center gap-2 text-[11px] text-[#D6D3CD]"
                    >
                      {step.status === 'done' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#D6D3CD] shrink-0" />
                      ) : step.status === 'running' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-white shrink-0" />
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full border border-white/25 inline-block shrink-0" />
                      )}
                      <span>{step.label}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Prompt Bar */}
          <form
            onSubmit={handleSubmit}
            className="p-3 border-t border-white/[0.08] bg-black/25 shrink-0"
          >
            <div className="flex items-center gap-2">
              <input
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder="Direct timing, zooms, contrast, or captions..."
                className="flex-1 min-w-0 min-h-[44px] rounded-full bg-white/[0.06] border border-white/[0.12] px-4 text-[12.5px] text-white placeholder:text-[#A8A5A0] outline-none focus:border-white/40"
              />
              <button
                type="submit"
                disabled={!promptInput.trim() || isAiExecuting}
                aria-label="Apply Direction"
                className="w-11 h-11 rounded-full studio-btn-primary glass-sheen flex items-center justify-center disabled:opacity-40 shrink-0"
              >
                <Send className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      ) : (
        /* Match My Cut Tab */
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3.5">
          {/* Dual Media Slots */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.09] p-2.5 space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#A8A5A0]">
                <span className="font-semibold text-[#F5F5F7] truncate">Reference Cut</span>
                <button
                  onClick={() => refUploadRef.current?.click()}
                  className="text-[#D6D3CD] hover:text-white underline text-[10px] shrink-0"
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
              <div className="h-20 rounded-xl overflow-hidden bg-black/50 relative">
                {refAsset?.thumbnails[0] ? (
                  <img
                    src={refAsset.thumbnails[0]}
                    alt={refAsset.name}
                    className="w-full h-full object-contain bg-[#070708]"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/35">
                    <Film className="w-5 h-5" />
                  </div>
                )}
                {refAsset && (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white tabular-timecode">
                    {formatShortSec(refAsset.duration)}
                  </span>
                )}
              </div>
              <select
                aria-label="Select Reference Video"
                value={refAsset?.id || ''}
                onChange={(e) => setReferenceAssetId(e.target.value)}
                className="w-full rounded-lg bg-white/[0.06] border border-white/[0.1] px-2 py-1.5 text-[11px] text-white outline-none"
              >
                {videoAssets.map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#161618]">
                    {v.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.09] p-2.5 space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-1 text-[10.5px] text-[#A8A5A0]">
                <span className="font-semibold text-[#F5F5F7] truncate">Target Dailies</span>
                <button
                  onClick={() => rawUploadRef.current?.click()}
                  className="text-[#D6D3CD] hover:text-white underline text-[10px] shrink-0"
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
              <div className="h-20 rounded-xl overflow-hidden bg-black/50 relative">
                {targetAsset?.thumbnails[0] ? (
                  <img
                    src={targetAsset.thumbnails[0]}
                    alt={targetAsset.name}
                    className="w-full h-full object-contain bg-[#070708]"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/35">
                    <Upload className="w-5 h-5" />
                  </div>
                )}
                {targetAsset && (
                  <span className="absolute bottom-1 right-1 px-1.5 py-0.5 rounded bg-black/80 text-[9px] font-mono text-white tabular-timecode">
                    {formatShortSec(targetAsset.duration)}
                  </span>
                )}
              </div>
              <select
                aria-label="Select Target Raw Video"
                value={targetAsset?.id || ''}
                onChange={(e) => setPrimaryRawVideo(e.target.value)}
                className="w-full rounded-lg bg-white/[0.06] border border-white/[0.1] px-2 py-1.5 text-[11px] text-white outline-none"
              >
                {videoAssets.map((v) => (
                  <option key={v.id} value={v.id} className="bg-[#161618]">
                    {v.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Analyze Trigger */}
          <button
            onClick={() => scanReferenceStyleDna()}
            disabled={isScanningDna}
            className="w-full min-h-[44px] rounded-full m3-tonal-pill glass-sheen text-[12.5px] font-semibold flex items-center justify-center gap-2 transition hover:brightness-110"
          >
            <ScanLine className={`w-4 h-4 text-[#F5F5F7] ${isScanningDna ? 'animate-pulse' : ''}`} />
            <span>
              {isScanningDna
                ? `Inspecting Reference (${dnaScanProgress}%)`
                : activeStyleDna
                  ? 'Re-Analyze Reference Cut'
                  : 'Analyze Reference Cut'}
            </span>
          </button>

          {isScanningDna && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10.5px] text-[#D6D3CD]">
                <span className="truncate">{dnaScanStage}</span>
                <span className="font-mono tabular-timecode">{dnaScanProgress}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-[#F5F5F7] transition-all duration-200"
                  style={{ width: `${dnaScanProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Extracted Reference Profile */}
          {activeStyleDna && (
            <div className="rounded-2xl bg-white/[0.04] border border-white/[0.1] p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold text-[#F5F5F7] truncate">
                    {activeStyleDna.name}
                  </div>
                  <div className="text-[11px] text-[#A8A5A0]">{activeStyleDna.summary}</div>
                </div>
                <button
                  onClick={() => {
                    saveActiveStyleDnaToVault();
                    setSavedToast(true);
                    setTimeout(() => setSavedToast(false), 1800);
                  }}
                  className="liquid-pill rounded-full px-2.5 py-1 text-[10px] font-medium text-[#F5F5F7] shrink-0 whitespace-nowrap"
                >
                  {savedToast ? 'Saved ✓' : 'Save Style'}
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
                      label: 'Creator Contrast & Look',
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
                      className={`w-full rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left border transition ${
                        item.on
                          ? 'bg-white/[0.06] border-white/[0.16] text-white'
                          : 'bg-white/[0.02] border-transparent text-white/40'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Icon className="w-3.5 h-3.5 shrink-0 text-[#D6D3CD]" />
                        <div className="min-w-0">
                          <div className="text-[11.5px] font-medium truncate">{item.label}</div>
                          <div className="text-[10px] text-[#A8A5A0] truncate">{item.detail}</div>
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 ${
                          item.on ? 'bg-[#F5F5F7] text-[#09090B]' : 'bg-white/10 text-transparent'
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
                <div className="flex justify-between text-[11px] text-[#D6D3CD]">
                  <span>Blend: Subtle</span>
                  <span className="font-mono font-semibold text-[#F5F5F7] tabular-timecode">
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
                className="w-full min-h-[46px] rounded-full studio-btn-primary glass-sheen text-[13px] font-semibold flex items-center justify-center gap-2"
              >
                <FrameMatchIcon className="w-4 h-4 shrink-0" />
                <span>Apply Reference Style</span>
              </button>
            </div>
          )}
        </div>
      )}
    </motion.aside>
  );
};
