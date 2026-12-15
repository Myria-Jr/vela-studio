import React, { useState } from 'react';
import {
  Captions,
  CheckCircle2,
  Film,
  Flame,
  Image as ImageIcon,
  Layers,
  Loader2,
  Maximize2,
  Scissors,
  Sparkles,
  Type,
  Volume2,
  Zap,
  ZoomIn,
} from 'lucide-react';
import { VELA_CUT_LABELS, type VelaCutLabel } from '../../../lib/velaOnnxEngine';
import { useEditorStore } from '../../store/useEditorStore';
import { useVelaSettingsStore } from '../../store/useVelaSettingsStore';
import { formatShortSec } from '../../utils/timecode';

const LABEL_META: Record<
  VelaCutLabel,
  {
    short: string;
    chipClass: string;
    desc: string;
    icon: React.FC<{ className?: string }>;
  }
> = {
  CUT: {
    short: 'CUT',
    chipClass: 'border-rose-400/35 bg-rose-500/10 text-rose-200',
    desc: 'Wegschneiden',
    icon: Scissors,
  },
  KEEP: {
    short: 'KEEP',
    chipClass: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200',
    desc: 'Behalten',
    icon: CheckCircle2,
  },
  ZOOM: {
    short: 'ZOOM',
    chipClass: 'border-amber-300/35 bg-amber-400/10 text-amber-200',
    desc: '1.15x Zoom',
    icon: ZoomIn,
  },
  OVERLAY: {
    short: 'OVERLAY',
    chipClass: 'border-white/30 bg-white/10 text-white',
    desc: 'Text-Banner',
    icon: Type,
  },
  SPEED_2X: {
    short: 'SPEED_2X',
    chipClass: 'border-orange-300/35 bg-orange-400/10 text-orange-200',
    desc: '2x Tempo + Badge',
    icon: Zap,
  },
  BROLL: {
    short: 'BROLL',
    chipClass: 'border-sky-300/35 bg-sky-500/15 text-sky-200',
    desc: 'B-Roll Overlay',
    icon: ImageIcon,
  },
};

interface VelaDecisionCardProps {
  classificationId: string;
}

export const VelaDecisionCard: React.FC<VelaDecisionCardProps> = ({ classificationId }) => {
  const entry = useEditorStore((s) => s.velaClassificationsById[classificationId]);
  const cutPlanEntry = useEditorStore((s) =>
    entry ? s.cutPlansById[entry.cutPlanId] : undefined
  );
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const aspectRatio = useEditorStore((s) => s.aspectRatio);
  const reframe = useEditorStore((s) => s.reframe);
  const enableLoudnorm = useEditorStore((s) => s.enableLoudnorm);
  const enableSfxTransitions = useEditorStore((s) => s.enableSfxTransitions);
  const enableAnimatedCaptions = useEditorStore((s) => s.enableAnimatedCaptions);

  const updateVelaSegmentLabel = useEditorStore((s) => s.updateVelaSegmentLabel);
  const seekToVelaSegment = useEditorStore((s) => s.seekToVelaSegment);
  const startFfmpegRender = useEditorStore((s) => s.startFfmpegRender);
  const renderJob = useEditorStore((s) => s.renderJob);
  const toggle916AutoReframe = useEditorStore((s) => s.toggle916AutoReframe);
  const setEnableLoudnorm = useEditorStore((s) => s.setEnableLoudnorm);
  const setEnableSfxTransitions = useEditorStore((s) => s.setEnableSfxTransitions);
  const setEnableAnimatedCaptions = useEditorStore((s) => s.setEnableAnimatedCaptions);

  const highlightColor = useVelaSettingsStore((s) => s.settings.captionHighlightColor);
  const defaultExportRes = useVelaSettingsStore((s) => s.settings.defaultExportResolution);

  const [filterLabel, setFilterLabel] = useState<VelaCutLabel | 'ALL'>('ALL');

  if (!entry) return null;

  const { summary, isUpdating, viralScore } = entry;
  const isRendering = renderJob.status === 'loading' || renderJob.status === 'rendering';
  const is916Active = aspectRatio === '9:16' && reframe.fillMode === 'fill';
  const visibleSegments =
    filterLabel === 'ALL'
      ? summary.segments
      : summary.segments.filter((s) => s.label === filterLabel);

  return (
    <div className="mt-3 rounded-[14px] liquid-glass-surface overflow-hidden">
      {/* Header with Viral Score Badge */}
      <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 bg-black/40">
        <div className="flex items-center gap-2 min-w-0">
          <Layers className="w-3.5 h-3.5 text-sky-300 shrink-0" />
          <span className="font-mono text-[11px] font-semibold text-white truncate">
            {summary.modelId}
          </span>
          <span className="font-mono text-[9.5px] px-1.5 py-0.5 rounded bg-white/[0.08] text-[#A1A1A1] uppercase shrink-0">
            ONNX {summary.dtype}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {viralScore && viralScore.score > 0 && (
            <span
              title={viralScore.breakdown}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 font-mono text-[10px] font-semibold text-emerald-200 tabular-timecode"
            >
              <Flame className="w-3 h-3 text-emerald-300" />
              <span>Viral-Score {viralScore.score}/100</span>
            </span>
          )}
          <span className="font-mono text-[10px] text-[#888888] tabular-timecode">
            {cutPlanEntry
              ? `${cutPlanEntry.stats.finalDuration.toFixed(1)}s Finale`
              : `${summary.segments.length} Clips`}
          </span>
        </div>
      </div>

      {/* 6 Label Counters */}
      <div className="px-3.5 py-2 border-b border-white/[0.07] bg-black/25 flex flex-wrap gap-1.5">
        <button
          type="button"
          onClick={() => setFilterLabel('ALL')}
          className={`px-2 py-1 rounded-[7px] border font-mono text-[10px] transition ${
            filterLabel === 'ALL'
              ? 'bg-white text-black border-white font-semibold'
              : 'bg-white/[0.03] border-white/[0.10] text-[#A1A1A1] hover:text-white'
          }`}
        >
          ALLE ({summary.segments.length})
        </button>
        {VELA_CUT_LABELS.map((lbl) => {
          const cnt = summary.counts[lbl] || 0;
          const active = filterLabel === lbl;
          const meta = LABEL_META[lbl];
          return (
            <button
              key={lbl}
              type="button"
              onClick={() => setFilterLabel(active ? 'ALL' : lbl)}
              className={`px-2 py-1 rounded-[7px] border font-mono text-[10px] transition whitespace-nowrap ${
                active
                  ? 'bg-white text-black border-white font-semibold'
                  : cnt > 0
                  ? meta.chipClass
                  : 'bg-transparent border-white/[0.06] text-[#555555]'
              }`}
            >
              {lbl}: {cnt}
            </button>
          );
        })}
      </div>

      {/* Clickable Segment Rows with Dropdown */}
      <div className="max-h-[260px] overflow-y-auto divide-y divide-white/[0.06]">
        {visibleSegments.map((seg) => {
          const meta = LABEL_META[seg.label];
          const Icon = meta.icon;
          const brollAsset = seg.brollAssetId
            ? mediaAssets.find((a) => a.id === seg.brollAssetId)
            : undefined;
          const confPct = Math.round((seg.confidence || 0) * 100);

          return (
            <div
              key={seg.index}
              className="px-3.5 py-2.5 hover:bg-white/[0.03] transition space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => seekToVelaSegment(classificationId, seg.index)}
                  title="Zu diesem Segment im Player springen"
                  className="inline-flex items-center gap-1.5 font-mono text-[10.5px] text-white hover:underline tabular-timecode min-w-0"
                >
                  <Icon className="w-3 h-3 shrink-0 text-[#D4D4D8]" />
                  <span>
                    {formatShortSec(seg.start)}–{formatShortSec(seg.end)}
                  </span>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="font-mono text-[10px] text-[#888888] tabular-timecode"
                    title="Modell-Konfidenz"
                  >
                    {seg.userOverride ? 'Manuell' : `${confPct}%`}
                  </span>
                  <select
                    aria-label={`Label für Segment ${seg.index + 1}`}
                    disabled={isUpdating || isRendering}
                    value={seg.label}
                    onChange={(e) =>
                      updateVelaSegmentLabel(
                        classificationId,
                        seg.index,
                        e.target.value as VelaCutLabel
                      )
                    }
                    className={`h-7 rounded-[7px] px-2 font-mono text-[10px] font-semibold border outline-none bg-[#0A0A0C] cursor-pointer ${meta.chipClass}`}
                  >
                    {VELA_CUT_LABELS.map((opt) => (
                      <option key={opt} value={opt} className="bg-[#09090B] text-white">
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <p
                onClick={() => seekToVelaSegment(classificationId, seg.index)}
                className={`text-[12px] leading-snug cursor-pointer ${
                  seg.label === 'CUT' ? 'line-through text-[#666666]' : 'text-[#E4E4E7]'
                }`}
              >
                {seg.text}
              </p>

              <div className="flex flex-wrap items-center gap-1.5 font-mono text-[9.5px] text-[#71717A]">
                <span>PAUSE {seg.pauseSec.toFixed(1)}s</span>
                <span>·</span>
                <span>DAUER {seg.durationSec.toFixed(1)}s</span>
                <span>·</span>
                <span>WPS {seg.wps.toFixed(1)}</span>
                {seg.isRetake && (
                  <span className="px-1.5 py-0.2 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25">
                    RETAKE
                  </span>
                )}
              </div>

              {seg.label === 'BROLL' && (
                <div className="pt-1 flex items-center gap-2">
                  {brollAsset?.objectUrl && (
                    <img
                      src={brollAsset.objectUrl}
                      alt="B-Roll"
                      className="w-12 h-8 rounded-[4px] object-cover border border-white/15 shrink-0"
                    />
                  )}
                  <span className="font-mono text-[9.5px] text-[#A1A1AA] truncate">
                    {seg.brollError
                      ? `B-Roll Fehler: ${seg.brollError}`
                      : seg.brollSource === 'flux-schnell'
                      ? 'B-Roll generiert (Flux-Schnell)'
                      : seg.brollNotice || 'B-Roll geladen (Wikimedia Stock)'}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pro FFmpeg Refinement Toggles */}
      <div className="px-3.5 py-2.5 border-t border-white/[0.08] bg-black/30 flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={toggle916AutoReframe}
          className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full border font-mono text-[10px] transition ${
            is916Active
              ? 'border-sky-400/50 bg-sky-500/15 text-sky-200 font-semibold'
              : 'border-white/[0.12] bg-white/[0.03] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Maximize2 className="w-3 h-3" />
          <span>9:16 Auto-Reframe</span>
        </button>

        <button
          type="button"
          onClick={() => setEnableLoudnorm(!enableLoudnorm)}
          className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full border font-mono text-[10px] transition ${
            enableLoudnorm
              ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200 font-semibold'
              : 'border-white/[0.12] bg-white/[0.03] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Volume2 className="w-3 h-3" />
          <span>Audio loudnorm</span>
        </button>

        <button
          type="button"
          onClick={() => setEnableAnimatedCaptions(!enableAnimatedCaptions)}
          className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full border font-mono text-[10px] transition ${
            enableAnimatedCaptions
              ? 'border-white/40 bg-white/10 text-white font-semibold'
              : 'border-white/[0.12] bg-white/[0.03] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Captions className="w-3 h-3" />
          <span>.ass-Untertitel</span>
          <span
            className="w-2 h-2 rounded-full border border-white/30"
            style={{ backgroundColor: highlightColor }}
          />
        </button>

        <button
          type="button"
          onClick={() => setEnableSfxTransitions(!enableSfxTransitions)}
          className={`inline-flex items-center gap-1.5 px-2.5 h-7 rounded-full border font-mono text-[10px] transition ${
            enableSfxTransitions
              ? 'border-amber-300/40 bg-amber-400/15 text-amber-200 font-semibold'
              : 'border-white/[0.12] bg-white/[0.03] text-[#A1A1AA] hover:text-white'
          }`}
        >
          <Sparkles className="w-3 h-3" />
          <span>SFX-Übergänge</span>
        </button>
      </div>

      {/* Footer Render CTA */}
      <div className="px-3.5 py-2.5 border-t border-white/[0.08] bg-black/50 flex items-center justify-between gap-2">
        <div className="text-[10.5px] text-[#A1A1A1] min-w-0 truncate">
          {isUpdating
            ? 'Aktualisiere Timeline & Assets…'
            : cutPlanEntry
            ? `−${cutPlanEntry.stats.removedSeconds}s gekürzt · ${cutPlanEntry.stats.captionLines} ASS-Untertitel`
            : 'Bereit für Export'}
        </div>
        <button
          type="button"
          disabled={isRendering || isUpdating}
          onClick={() =>
            startFfmpegRender({
              resolution: defaultExportRes,
              fps: 30,
              autoDownload: true,
            })
          }
          className="studio-btn-primary rounded-[9px] px-3.5 h-8 text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50"
        >
          {isRendering ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Film className="w-3.5 h-3.5" />
          )}
          <span>{isRendering ? 'Rendert…' : 'Mit FFmpeg rendern'}</span>
        </button>
      </div>
    </div>
  );
};
