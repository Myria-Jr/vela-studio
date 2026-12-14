import React from 'react';
import { AlertCircle, CheckCircle2, Download, Loader2, Square } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';

export const RenderJobPanel: React.FC = () => {
  const renderJob = useEditorStore((s) => s.renderJob);
  const cancelFfmpegRender = useEditorStore((s) => s.cancelFfmpegRender);

  if (renderJob.status === 'idle') return null;

  const isRunning = renderJob.status === 'loading' || renderJob.status === 'rendering';
  const pct = Math.round(Math.max(0, Math.min(1, renderJob.progress)) * 100);

  return (
    <div className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.14] p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-2 min-w-0">
          {isRunning ? (
            <Loader2 className="w-3.5 h-3.5 text-white animate-spin shrink-0" />
          ) : renderJob.status === 'done' ? (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
          )}
          <span className="text-[12px] font-medium text-[#EDEDED] truncate">
            {renderJob.message || 'FFmpeg Render'}
          </span>
        </div>

        <span className="font-mono text-[10.5px] text-[#888888] tabular-timecode shrink-0">
          {renderJob.engine === 'ffmpeg-native' ? 'FFMPEG • NATIVE' : 'FFMPEG • WASM'}
          {isRunning ? ` · ${pct}%` : ''}
        </span>
      </div>

      {isRunning && (
        <div className="space-y-2">
          <div className="w-full h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full bg-white transition-all duration-200"
              style={{ width: `${Math.max(4, pct)}%` }}
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-[#888888]">
              Läuft im Hintergrund — du kannst weiter im Studio arbeiten
            </span>
            <button
              type="button"
              onClick={cancelFfmpegRender}
              className="vercel-btn-secondary rounded-[8px] px-2.5 h-7 text-[11px] font-medium flex items-center gap-1 shrink-0"
            >
              <Square className="w-2.5 h-2.5 fill-current" />
              <span>Abbrechen</span>
            </button>
          </div>
        </div>
      )}

      {renderJob.status === 'done' && renderJob.outputUrl && (
        <div className="flex items-center justify-between gap-2 pt-0.5">
          <span className="font-mono text-[10.5px] text-[#888888] truncate">
            {renderJob.outputName}
          </span>
          <a
            href={renderJob.outputUrl}
            download={renderJob.outputName || 'vela-master.mp4'}
            className="studio-btn-primary rounded-[8px] px-3 h-8 text-[11.5px] font-semibold inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>MP4 laden</span>
          </a>
        </div>
      )}

      {renderJob.status === 'error' && renderJob.error && (
        <p className="text-[11px] text-[#A1A1A1] font-mono break-words leading-relaxed">
          {renderJob.error}
        </p>
      )}
    </div>
  );
};
