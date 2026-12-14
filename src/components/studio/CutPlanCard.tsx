import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Code2,
  Download,
  Image as ImageIcon,
  Play,
  Sliders,
  Volume2,
} from 'lucide-react';
import type { CutPlan, CutPlanStats } from '../../bridge/cutPlan.types';
import { useEditorStore } from '../../store/useEditorStore';

interface CutPlanCardProps {
  plan: CutPlan;
  stats: CutPlanStats;
  engine: 'gemini-bridge' | 'local-neural';
}

export const CutPlanCard: React.FC<CutPlanCardProps> = ({ plan, stats, engine }) => {
  const setPlayheadTime = useEditorStore((s) => s.setPlayheadTime);
  const setIsPlaying = useEditorStore((s) => s.setIsPlaying);
  const setManualTimelineOpen = useEditorStore((s) => s.setManualTimelineOpen);
  const startFfmpegRender = useEditorStore((s) => s.startFfmpegRender);
  const renderJob = useEditorStore((s) => s.renderJob);

  const [openSection, setOpenSection] = useState<'overlays' | 'captions' | 'audio' | 'json' | null>(
    plan.overlays.length > 0 ? 'overlays' : null
  );

  const isRendering = renderJob.status === 'loading' || renderJob.status === 'rendering';

  const handlePlayPreview = () => {
    setPlayheadTime(0);
    setIsPlaying(true);
  };

  const toggle = (sec: 'overlays' | 'captions' | 'audio' | 'json') => {
    setOpenSection((cur) => (cur === sec ? null : sec));
  };

  return (
    <div className="mt-2.5 rounded-[12px] bg-[#080808] border border-white/[0.12] overflow-hidden">
      {/* Header bar */}
      <div className="px-3 py-2 border-b border-white/[0.08] flex items-center justify-between gap-2">
        <span className="text-[11.5px] font-semibold text-[#EDEDED] truncate">{plan.title}</span>
        <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded bg-white/[0.07] text-[#A1A1A1] shrink-0">
          {engine === 'gemini-bridge' ? 'VELA CLOUD' : 'VELA DRIFT 1.0'}
        </span>
      </div>

      {/* Metrics grid (Vercel hairline cells) */}
      <div className="grid grid-cols-4 divide-x divide-white/[0.08] border-b border-white/[0.08] text-center">
        <div className="py-2 px-1.5">
          <div className="font-mono text-[12px] font-semibold text-white tabular-timecode">
            {stats.removedSeconds > 0 ? `−${stats.removedSeconds.toFixed(1)}s` : `${plan.keepSegments.length}`}
          </div>
          <div className="text-[9.5px] text-[#888888] truncate">
            {stats.removedSeconds > 0 ? 'Pausen raus' : 'Segmente'}
          </div>
        </div>
        <div className="py-2 px-1.5">
          <div className="font-mono text-[12px] font-semibold text-white tabular-timecode">
            {stats.overlayCount}
          </div>
          <div className="text-[9.5px] text-[#888888] truncate">Overlays</div>
        </div>
        <div className="py-2 px-1.5">
          <div className="font-mono text-[12px] font-semibold text-white tabular-timecode">
            {stats.captionLines}
          </div>
          <div className="text-[9.5px] text-[#888888] truncate">Untertitel</div>
        </div>
        <div className="py-2 px-1.5">
          <div className="font-mono text-[12px] font-semibold text-white tabular-timecode">
            {stats.finalDuration.toFixed(1)}s
          </div>
          <div className="text-[9.5px] text-[#888888] truncate">Master</div>
        </div>
      </div>

      {/* Collapsible Detail Sections */}
      <div className="divide-y divide-white/[0.06] text-[11px]">
        {plan.overlays.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => toggle('overlays')}
              className="w-full px-3 py-2 flex items-center justify-between text-[#A1A1A1] hover:text-white transition"
            >
              <span className="flex items-center gap-1.5 font-medium">
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Animierte Bildeinblendungen ({plan.overlays.length})</span>
              </span>
              {openSection === 'overlays' ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" />
              )}
            </button>
            {openSection === 'overlays' && (
              <div className="px-3 pb-2.5 space-y-1.5">
                {plan.overlays.map((ov, i) => (
                  <div
                    key={`${ov.assetRef}-${i}`}
                    className="rounded-[8px] bg-white/[0.03] border border-white/[0.07] px-2.5 py-1.5 space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-[#EDEDED]">
                      <span>
                        {ov.assetRef} · {ov.layout} · {ov.animationIn}
                      </span>
                      <span className="text-[#888888] tabular-timecode">
                        {ov.start.toFixed(1)}s–{ov.end.toFixed(1)}s
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[#888888] leading-snug">{ov.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div>
          <button
            type="button"
            onClick={() => toggle('audio')}
            className="w-full px-3 py-2 flex items-center justify-between text-[#A1A1A1] hover:text-white transition"
          >
            <span className="flex items-center gap-1.5 font-medium">
              <Volume2 className="w-3.5 h-3.5" />
              <span>Stimme &amp; Musik-Mix</span>
            </span>
            {openSection === 'audio' ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>
          {openSection === 'audio' && (
            <div className="px-3 pb-2.5 font-mono text-[10.5px] text-[#A1A1A1] space-y-1">
              <div>
                Stimme: {plan.audio.voiceGainDb >= 0 ? '+' : ''}
                {plan.audio.voiceGainDb} dB · Clarity EQ {plan.audio.voiceClarity ? 'Aktiv' : 'Aus'}
              </div>
              <div>
                Musik: {plan.audio.musicRef ? `${plan.audio.musicGainDb} dB` : 'Keine Musikspur'} ·{' '}
                {plan.audio.duckUnderSpeech ? `Auto-Ducking (${plan.audio.duckDb} dB)` : 'Linear'} ·{' '}
                {plan.audio.targetLufs} LUFS
              </div>
            </div>
          )}
        </div>

        <div>
          <button
            type="button"
            onClick={() => toggle('json')}
            className="w-full px-3 py-2 flex items-center justify-between text-[#888888] hover:text-white transition"
          >
            <span className="flex items-center gap-1.5 font-mono text-[10.5px]">
              <Code2 className="w-3.5 h-3.5" />
              <span>Schnittplan JSON</span>
            </span>
            {openSection === 'json' ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronRight className="w-3.5 h-3.5" />
            )}
          </button>
          {openSection === 'json' && (
            <pre className="mx-3 mb-2.5 p-2 rounded-[8px] bg-black border border-white/[0.08] text-[9.5px] font-mono text-[#A1A1A1] overflow-x-auto max-h-40">
              {JSON.stringify(plan, null, 2)}
            </pre>
          )}
        </div>
      </div>

      {/* Primary Action Strip */}
      <div className="p-2.5 bg-[#050505] border-t border-white/[0.08] flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={handlePlayPreview}
          className="vercel-btn-secondary rounded-[8px] px-2.5 h-8 text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Play className="w-3 h-3 fill-current shrink-0" />
          <span>Vorschau</span>
        </button>

        <button
          type="button"
          onClick={() => setManualTimelineOpen(true)}
          className="vercel-btn-secondary rounded-[8px] px-2.5 h-8 text-[11.5px] font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
        >
          <Sliders className="w-3 h-3 shrink-0" />
          <span>Timeline</span>
        </button>

        <button
          type="button"
          disabled={isRendering}
          onClick={() => startFfmpegRender({ resolution: '1080p', fps: 30, autoDownload: true })}
          className="studio-btn-primary rounded-[8px] px-3 h-8 text-[11.5px] font-semibold inline-flex items-center gap-1.5 ml-auto disabled:opacity-50 whitespace-nowrap"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isRendering ? 'FFmpeg läuft…' : 'Mit FFmpeg rendern'}</span>
        </button>
      </div>
    </div>
  );
};
