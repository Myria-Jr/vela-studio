import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Download, FileJson, Loader2, X } from 'lucide-react';
import { ASPECT_RATIO_DIMENSIONS } from '../constants/presets';
import { ExportProgress, exportTimelineToMp4, getTimelineDuration } from '../engine/exporter';
import { useEditorStore } from '../store/useEditorStore';
import { FilmstripIcon } from './ui/StudioIcons';

export const ExportModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isExportModalOpen);
  const setOpen = useEditorStore((s) => s.setExportModalOpen);
  const projectName = useEditorStore((s) => s.projectName);
  const tracks = useEditorStore((s) => s.tracks);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const aspectRatio = useEditorStore((s) => s.aspectRatio);
  const masterVolume = useEditorStore((s) => s.masterVolume);
  const lastAppliedEdl = useEditorStore((s) => s.lastAppliedEdl);
  const headlineBadge = useEditorStore((s) => s.headlineBadge);
  const reframe = useEditorStore((s) => s.reframe);
  const audioClarityEnabled = useEditorStore((s) => s.audioClarityEnabled);
  const autoDuckingEnabled = useEditorStore((s) => s.autoDuckingEnabled);

  const [quality, setQuality] = useState<'1080p' | '720p'>('720p');
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [resultUrl, setResultUrl] = useState<{ url: string; filename: string; blob: Blob } | null>(
    null
  );
  const [savedPath, setSavedPath] = useState<string | null>(null);

  if (!isOpen) return null;

  const dims = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const duration = getTimelineDuration(tracks);

  const handleStartRender = async () => {
    setRendering(true);
    setResultUrl(null);
    setSavedPath(null);
    setProgress({
      phase: 'preparing',
      progressPct: 4,
      detail: 'Initializing WebCodecs & MP4 Muxer...',
    });
    try {
      const res = await exportTimelineToMp4(
        tracks,
        mediaAssets,
        aspectRatio,
        quality,
        masterVolume,
        (p) => setProgress(p),
        {
          headlineBadge,
          reframe,
          audioClarity: audioClarityEnabled,
          autoDucking: autoDuckingEnabled,
        }
      );
      const url = URL.createObjectURL(res.blob);
      setResultUrl({ url, filename: res.filename, blob: res.blob });
    } catch (err) {
      console.error('Export failed:', err);
      setProgress({ phase: 'done', progressPct: 0, detail: 'Export encountered an error.' });
    } finally {
      setRendering(false);
    }
  };

  const handleNativeSave = async () => {
    if (!resultUrl) return;
    if (window.velaDesktop?.isDesktop) {
      const bytes = new Uint8Array(await resultUrl.blob.arrayBuffer());
      const outPath = await window.velaDesktop.saveFileDialog(resultUrl.filename, bytes);
      if (outPath) setSavedPath(outPath);
      return;
    }
    const a = document.createElement('a');
    a.href = resultUrl.url;
    a.download = resultUrl.filename;
    a.click();
  };

  const handleDownloadEdlJson = async () => {
    const payload = {
      projectName,
      aspectRatio,
      exportedAt: new Date().toISOString(),
      lastAppliedEdl,
      tracks,
    };
    const jsonText = JSON.stringify(payload, null, 2);
    const filename = `${projectName.toLowerCase().replace(/\s+/g, '-')}.vela-edl.json`;
    if (window.velaDesktop?.isDesktop) {
      await window.velaDesktop.saveFileDialog(filename, new TextEncoder().encode(jsonText));
      return;
    }
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="liquid-glass-elevated rounded-[26px] w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/[0.15] flex items-center justify-center shrink-0">
              <FilmstripIcon className="w-4 h-4 text-[#F5F5F7]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-[#F5F5F7] truncate">
                Finish &amp; Export Master
              </h2>
              <p className="text-[11px] text-[#A8A5A0] truncate">
                Client-side WebCodecs H.264/AAC MP4 • {duration.toFixed(1)}s
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close Export Modal"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-white/[0.04] border border-white/10 p-3 flex items-center justify-between text-[11.5px]">
          <span className="text-[#A8A5A0]">Canvas Format</span>
          <span className="text-[#F5F5F7] font-semibold tabular-timecode">
            {aspectRatio} ({dims.label})
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium text-[#D6D3CD]">Output Resolution</div>
          <div className="grid grid-cols-2 gap-2">
            {(['1080p', '720p'] as const).map((q) => (
              <button
                key={q}
                onClick={() => setQuality(q)}
                className={`rounded-xl py-2 px-3 border text-left transition ${
                  quality === q
                    ? 'm3-tonal-pill text-white'
                    : 'bg-white/[0.03] border-white/10 text-[#A8A5A0] hover:bg-white/[0.07]'
                }`}
              >
                <div className="text-[12px] font-semibold">{q} Master</div>
                <div className="text-[10px] text-[#A8A5A0]">
                  30 FPS • {q === '1080p' ? '6 Mbps' : '3.2 Mbps (Fast)'}
                </div>
              </button>
            ))}
          </div>
        </div>

        {progress && (
          <div className="rounded-2xl bg-white/[0.05] border border-white/[0.14] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#F5F5F7] truncate">{progress.detail}</span>
              <span className="font-mono text-[#F5F5F7] tabular-timecode shrink-0">
                {progress.progressPct}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-black/45 overflow-hidden">
              <div
                className="h-full bg-[#F5F5F7] transition-all duration-150"
                style={{ width: `${progress.progressPct}%` }}
              />
            </div>
          </div>
        )}

        {resultUrl && (
          <button
            type="button"
            onClick={handleNativeSave}
            className="w-full rounded-full py-2.5 px-4 bg-emerald-500/20 border border-emerald-400/45 text-emerald-100 text-[12px] font-semibold flex items-center justify-center gap-2 hover:bg-emerald-500/30 transition"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span className="truncate">
              {savedPath ? `Saved to disk` : `Download ${resultUrl.filename}`}
            </span>
          </button>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            onClick={handleDownloadEdlJson}
            className="liquid-pill rounded-full px-3.5 py-2 text-[11.5px] text-[#D6D3CD] hover:text-white flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 text-[#D6D3CD] shrink-0" />
            <span>Export EDL JSON</span>
          </button>

          <button
            onClick={handleStartRender}
            disabled={rendering}
            className="rounded-full px-5 py-2 studio-btn-primary glass-sheen text-[12px] font-semibold flex items-center gap-1.5 hover:brightness-105 transition disabled:opacity-50 whitespace-nowrap"
          >
            {rendering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>{rendering ? 'Rendering Master...' : 'Render MP4'}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
