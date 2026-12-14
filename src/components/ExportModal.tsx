import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Cpu, Download, FileJson, Loader2, X, Zap } from 'lucide-react';
import { canExportSpec } from '../billing/plans';
import { ASPECT_RATIO_DIMENSIONS } from '../constants/presets';
import { ExportProgress, exportTimelineToMp4, getTimelineDuration } from '../engine/exporter';
import { useI18n } from '../i18n/useI18n';
import { useEditorStore } from '../store/useEditorStore';
import { RenderJobPanel } from './studio/RenderJobPanel';
import { FilmstripIcon } from './ui/StudioIcons';

export const ExportModal: React.FC = () => {
  const { lang, t } = useI18n();
  const isOpen = useEditorStore((s) => s.isExportModalOpen);
  const setOpen = useEditorStore((s) => s.setExportModalOpen);
  const currentPlan = useEditorStore((s) => s.currentPlan);
  const setPricingModalOpen = useEditorStore((s) => s.setPricingModalOpen);
  const projectName = useEditorStore((s) => s.projectName);
  const tracks = useEditorStore((s) => s.tracks);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const aspectRatio = useEditorStore((s) => s.aspectRatio);
  const masterVolume = useEditorStore((s) => s.masterVolume);
  const lastAppliedEdl = useEditorStore((s) => s.lastAppliedEdl);
  const activeCutPlan = useEditorStore((s) => s.activeCutPlan);
  const headlineBadge = useEditorStore((s) => s.headlineBadge);
  const reframe = useEditorStore((s) => s.reframe);
  const audioClarityEnabled = useEditorStore((s) => s.audioClarityEnabled);
  const autoDuckingEnabled = useEditorStore((s) => s.autoDuckingEnabled);
  const renderJob = useEditorStore((s) => s.renderJob);
  const startFfmpegRender = useEditorStore((s) => s.startFfmpegRender);

  const [engineMode, setEngineMode] = useState<'ffmpeg' | 'webcodecs'>('ffmpeg');
  const [quality, setQuality] = useState<'720p' | '1080p' | '4k'>('1080p');
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [resultUrl, setResultUrl] = useState<{ url: string; filename: string; blob: Blob } | null>(
    null
  );
  const [savedPath, setSavedPath] = useState<string | null>(null);

  if (!isOpen) return null;

  const dims = ASPECT_RATIO_DIMENSIONS[aspectRatio];
  const duration = getTimelineDuration(tracks);
  const isFfmpegBusy = renderJob.status === 'loading' || renderJob.status === 'rendering';

  const handleStartRender = async () => {
    const exportGate = canExportSpec(currentPlan, quality, fps);
    if (!exportGate.allowed) {
      setPricingModalOpen(true);
      return;
    }
    if (engineMode === 'ffmpeg') {
      await startFfmpegRender({ resolution: quality, fps, autoDownload: true });
      return;
    }

    const webQuality: '720p' | '1080p' = quality === '720p' ? '720p' : '1080p';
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
        webQuality,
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
      activeCutPlan,
      lastAppliedEdl,
      tracks,
    };
    const jsonText = JSON.stringify(payload, null, 2);
    const filename = `${projectName.toLowerCase().replace(/\s+/g, '-')}.vela-plan.json`;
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
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="liquid-glass-elevated rounded-[14px] w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-white/[0.06] border border-white/[0.14] flex items-center justify-center shrink-0">
              <FilmstripIcon className="w-4 h-4 text-[#EDEDED]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-[#EDEDED] truncate">
                Export Master MP4
              </h2>
              <p className="font-mono text-[10.5px] text-[#888888] truncate tabular-timecode">
                {aspectRatio} ({dims.label}) · {duration.toFixed(1)}s
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close Export Modal"
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Engine Selection */}
        <div className="space-y-1.5">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
            Render Engine
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setEngineMode('ffmpeg')}
              className={`rounded-[10px] p-2.5 border text-left transition ${
                engineMode === 'ffmpeg'
                  ? 'bg-white/[0.09] border-white text-white'
                  : 'bg-[#0A0A0A] border-white/[0.10] text-[#888888] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#EDEDED]">
                <Cpu className="w-3.5 h-3.5 shrink-0" />
                <span>FFmpeg Engine</span>
              </div>
              <div className="text-[10px] text-[#888888] mt-0.5 leading-snug">
                H.264 + libass Subs + Sidechain-Ducking (-14 LUFS)
              </div>
            </button>

            <button
              type="button"
              onClick={() => setEngineMode('webcodecs')}
              className={`rounded-[10px] p-2.5 border text-left transition ${
                engineMode === 'webcodecs'
                  ? 'bg-white/[0.09] border-white text-white'
                  : 'bg-[#0A0A0A] border-white/[0.10] text-[#888888] hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-1.5 text-[12px] font-semibold text-[#EDEDED]">
                <Zap className="w-3.5 h-3.5 shrink-0" />
                <span>WebCodecs Fast</span>
              </div>
              <div className="text-[10px] text-[#888888] mt-0.5 leading-snug">
                Schneller Browser-Canvas-Direktexport
              </div>
            </button>
          </div>
        </div>

        {/* Resolution & FPS */}
        <div className="space-y-2.5">
          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
              {lang === 'de' ? 'Auflösung' : 'Resolution'}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(['720p', '1080p', '4k'] as const).map((q) => {
                const gate = canExportSpec(currentPlan, q, 30);
                return (
                  <button
                    key={q}
                    type="button"
                    onClick={() => {
                      if (!gate.allowed) {
                        setPricingModalOpen(true);
                        return;
                      }
                      setQuality(q);
                    }}
                    className={`rounded-[8px] h-9 text-[11.5px] font-mono border transition ${
                      quality === q
                        ? 'studio-btn-primary font-semibold'
                        : 'vercel-btn-secondary text-[#A1A1A1]'
                    }`}
                  >
                    {q === '4k' ? `4K${!gate.allowed ? ' (Pro)' : ''}` : q}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1">
            <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
              Framerate
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {([24, 30, 60] as const).map((f) => {
                const gate = canExportSpec(currentPlan, quality, f);
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => {
                      if (!gate.allowed) {
                        setPricingModalOpen(true);
                        return;
                      }
                      setFps(f);
                    }}
                    className={`rounded-[8px] h-9 text-[11.5px] font-mono border transition tabular-timecode ${
                      fps === f
                        ? 'studio-btn-primary font-semibold'
                        : 'vercel-btn-secondary text-[#A1A1A1]'
                    }`}
                  >
                    {f} fps{!gate.allowed ? ` (${gate.requiredTier.toUpperCase()})` : ''}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {engineMode === 'ffmpeg' && duration > 420 && !window.velaDesktop?.isDesktop && (
          <div className="rounded-[10px] bg-white/[0.04] border border-white/[0.12] px-3 py-2 text-[11px] text-[#A1A1A1]">
            Hinweis: Lange Videos (&gt;7 Min.) rendern in der Vela Windows-App (.exe) mit nativem FFmpeg deutlich schneller als im Browser-WASM.
          </div>
        )}

        {engineMode === 'ffmpeg' && <RenderJobPanel />}

        {engineMode === 'webcodecs' && progress && (
          <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.12] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#EDEDED] truncate">{progress.detail}</span>
              <span className="font-mono text-white tabular-timecode shrink-0">
                {progress.progressPct}%
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className="h-full bg-white transition-all duration-150"
                style={{ width: `${progress.progressPct}%` }}
              />
            </div>
          </div>
        )}

        {engineMode === 'webcodecs' && resultUrl && (
          <button
            type="button"
            onClick={handleNativeSave}
            className="w-full rounded-[10px] py-2.5 px-4 bg-white/[0.08] border border-white/25 text-white text-[12px] font-semibold flex items-center justify-center gap-2 hover:bg-white/[0.14] transition"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">
              {savedPath ? 'Gespeichert' : `${resultUrl.filename} herunterladen`}
            </span>
          </button>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            onClick={handleDownloadEdlJson}
            className="vercel-btn-secondary rounded-[8px] px-3 h-9 text-[11.5px] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5 shrink-0" />
            <span>Schnittplan JSON</span>
          </button>

          <button
            onClick={handleStartRender}
            disabled={rendering || isFfmpegBusy}
            className="rounded-[8px] px-4 h-9 studio-btn-primary text-[12px] font-semibold flex items-center gap-1.5 transition disabled:opacity-50 whitespace-nowrap"
          >
            {rendering || isFfmpegBusy ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            ) : (
              <Download className="w-3.5 h-3.5 shrink-0" />
            )}
            <span>
              {engineMode === 'ffmpeg'
                ? isFfmpegBusy
                  ? 'FFmpeg rendert…'
                  : 'Mit FFmpeg rendern'
                : rendering
                ? 'Rendert…'
                : 'MP4 exportieren'}
            </span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
