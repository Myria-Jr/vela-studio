import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BookmarkPlus,
  Crop,
  Grid3x3,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
} from 'lucide-react';
import { ASPECT_RATIO_DIMENSIONS } from '../../constants/presets';
import { renderTimelineFrame } from '../../engine/compositor';
import { getTimelineDuration } from '../../engine/exporter';
import { useEditorStore } from '../../store/useEditorStore';
import { AspectRatio } from '../../types/editor';
import { formatTimecode } from '../../utils/timecode';
import { ApertureIcon, FilmstripIcon } from '../ui/StudioIcons';

const RATIOS: AspectRatio[] = ['9:16', '16:9', '1:1', '4:5'];

export const PureAiStage: React.FC = () => {
  const tracks = useEditorStore((s) => s.tracks);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const aspectRatio = useEditorStore((s) => s.aspectRatio);
  const setAspectRatio = useEditorStore((s) => s.setAspectRatio);
  const isPlaying = useEditorStore((s) => s.isPlaying);
  const playheadTime = useEditorStore((s) => s.playheadTime);
  const ambientColors = useEditorStore((s) => s.ambientColors);
  const showSafeZones = useEditorStore((s) => s.showSafeZones);
  const comparison = useEditorStore((s) => s.comparison);
  const aiImpactStats = useEditorStore((s) => s.aiImpactStats);
  const isAiSheetOpen = useEditorStore((s) => s.isAiSheetOpen);
  const isManualTimelineOpen = useEditorStore((s) => s.isManualTimelineOpen);

  const headlineBadge = useEditorStore((s) => s.headlineBadge);
  const setHeadlineBadge = useEditorStore((s) => s.setHeadlineBadge);
  const reframe = useEditorStore((s) => s.reframe);
  const setReframe = useEditorStore((s) => s.setReframe);
  const runSmartAutoReframe = useEditorStore((s) => s.runSmartAutoReframe);
  const markers = useEditorStore((s) => s.markers);
  const addMarker = useEditorStore((s) => s.addMarker);
  const audioClarityEnabled = useEditorStore((s) => s.audioClarityEnabled);
  const setAudioClarityEnabled = useEditorStore((s) => s.setAudioClarityEnabled);
  const autoDuckingEnabled = useEditorStore((s) => s.autoDuckingEnabled);
  const setAutoDuckingEnabled = useEditorStore((s) => s.setAutoDuckingEnabled);

  const togglePlayback = useEditorStore((s) => s.togglePlayback);
  const setPlayheadTime = useEditorStore((s) => s.setPlayheadTime);
  const setAmbientColors = useEditorStore((s) => s.setAmbientColors);
  const setShowSafeZones = useEditorStore((s) => s.setShowSafeZones);
  const setComparisonMode = useEditorStore((s) => s.setComparisonMode);
  const setComparisonSplitPct = useEditorStore((s) => s.setComparisonSplitPct);
  const setAiSheetOpen = useEditorStore((s) => s.setAiSheetOpen);
  const setActiveMobileSheet = useEditorStore((s) => s.setActiveMobileSheet);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const stageBoxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastGlowUpdateRef = useRef(0);

  const [boxDims, setBoxDims] = useState<{ w: number; h: number }>({ w: 640, h: 360 });
  const [hoverScrub, setHoverScrub] = useState<{ time: number; pct: number } | null>(null);
  const [reframeOpen, setReframeOpen] = useState(false);

  const dims = ASPECT_RATIO_DIMENSIONS[aspectRatio];

  // Strict ResizeObserver container math on inner contentRect so 9:16 & 16:9 ALWAYS fit 100% uncropped
  useEffect(() => {
    const el = wrapperRef.current;
    if (!el) return;
    const computeFit = (cw?: number, ch?: number) => {
      const style = getComputedStyle(el);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(120, Math.floor((cw ?? el.clientWidth - padX) - 4));
      const availH = Math.max(120, Math.floor((ch ?? el.clientHeight - padY) - 4));
      const targetRatio = dims.width / dims.height;
      let fitW = availW;
      let fitH = fitW / targetRatio;
      if (fitH > availH) {
        fitH = availH;
        fitW = fitH * targetRatio;
      }
      setBoxDims({
        w: Math.max(110, Math.floor(fitW)),
        h: Math.max(110, Math.floor(fitH)),
      });
    };
    computeFit();
    const ro = new ResizeObserver((entries) => {
      const cr = entries[0]?.contentRect;
      computeFit(cr?.width, cr?.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [dims.width, dims.height, isAiSheetOpen, isManualTimelineOpen]);

  const previewW = aspectRatio === '16:9' ? 960 : aspectRatio === '1:1' ? 720 : 600;
  const previewH = Math.round((previewW * dims.height) / dims.width);

  // Playback RAF clock
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();

    const loopTick = (now: number) => {
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      const state = useEditorStore.getState();
      const isRaw = state.comparison.mode === 'raw-original' || state.comparison.holdOriginal;
      const mainAssetId = state.tracks.find((t) => t.type === 'video-main')?.clips[0]?.assetId;
      const rawAsset =
        state.mediaAssets.find((a) => a.id === mainAssetId) ||
        state.mediaAssets.find((a) => a.kind === 'video');
      const totalDur = isRaw ? rawAsset?.duration || 18 : getTimelineDuration(state.tracks);
      let nextTime = state.playheadTime + dt;
      if (nextTime >= totalDur) {
        if (state.loop) {
          nextTime = 0;
          useEditorStore.getState().setPlayheadTime(0);
        } else {
          useEditorStore.getState().setIsPlaying(false);
          useEditorStore.setState({ playheadTime: totalDur });
          return;
        }
      } else {
        useEditorStore.setState({ playheadTime: nextTime });
      }
      rafId = requestAnimationFrame(loopTick);
    };

    rafId = requestAnimationFrame(loopTick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying]);

  // Render compositor frame
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const colors = renderTimelineFrame(
      canvas,
      tracks,
      mediaAssets,
      playheadTime,
      aspectRatio,
      comparison,
      isPlaying,
      { headlineBadge, reframe }
    );
    const now = performance.now();
    if (now - lastGlowUpdateRef.current > 200) {
      lastGlowUpdateRef.current = now;
      setAmbientColors(colors);
    }
  }, [
    tracks,
    mediaAssets,
    playheadTime,
    aspectRatio,
    comparison,
    isPlaying,
    headlineBadge,
    reframe,
    setAmbientColors,
  ]);

  const isRawMode = comparison.mode === 'raw-original';
  const mainClips = tracks.find((t) => t.type === 'video-main')?.clips || [];
  const mainAsset =
    mediaAssets.find((a) => a.id === mainClips[0]?.assetId) ||
    mediaAssets.find((a) => a.kind === 'video');
  const totalDuration = isRawMode ? mainAsset?.duration || 18 : getTimelineDuration(tracks);

  const getScrubPreview = (time: number) => {
    const activeClip =
      (!isRawMode &&
        mainClips.find((c) => time >= c.startTime && time <= c.startTime + c.duration)) ||
      mainClips[0];
    const asset =
      (activeClip?.assetId && mediaAssets.find((a) => a.id === activeClip.assetId)) || mainAsset;
    if (!asset || asset.thumbnails.length === 0) {
      return { thumb: '', label: activeClip?.name || 'Sequence' };
    }
    const sourceTime = activeClip
      ? activeClip.sourceIn + Math.max(0, time - activeClip.startTime)
      : time;
    const progress = Math.max(0, Math.min(0.999, sourceTime / Math.max(0.1, asset.duration)));
    const idx = Math.min(
      asset.thumbnails.length - 1,
      Math.floor(progress * asset.thumbnails.length)
    );
    return {
      thumb: asset.thumbnails[idx] || asset.thumbnails[0],
      label: activeClip?.name || asset.name.replace(/\.[^.]+$/, ''),
    };
  };

  const handleSplitDrag = (clientX: number) => {
    const box = stageBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setComparisonSplitPct(pct);
  };

  const handleOpenStudioDirector = () => {
    if (window.innerWidth < 1024) {
      setActiveMobileSheet('ai');
    } else {
      setAiSheetOpen(!isAiSheetOpen);
    }
  };

  const loupePreview = hoverScrub ? getScrubPreview(hoverScrub.time) : null;

  return (
    <section className="flex-1 min-w-0 min-h-0 flex flex-col items-center justify-between gap-2 relative overflow-hidden">
      {/* Understated Warm-Stone Cinema Glow */}
      <div
        className="pointer-events-none absolute inset-6 rounded-[48px] blur-[72px] opacity-55 transition-colors duration-700 -z-0"
        style={{
          background: `radial-gradient(circle at 35% 35%, ${ambientColors[0]}, transparent 60%), radial-gradient(circle at 65% 65%, ${ambientColors[1]}, transparent 62%)`,
        }}
      />

      {/* Top Stage Utility Row: Cut Summary + Quick Pro Controls + Before/After Switch */}
      <div className="w-full flex flex-wrap items-center justify-center sm:justify-between gap-2 px-1 z-30 shrink-0">
        {aiImpactStats ? (
          <div className="m3-tonal-pill rounded-full px-3 py-1 text-[11px] font-medium flex items-center gap-1.5 max-w-full min-w-0">
            <FilmstripIcon className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {aiImpactStats.cutsCount} cuts •{' '}
              {aiImpactStats.secondsSaved > 0
                ? `-${aiImpactStats.secondsSaved}s pauses`
                : 'rhythm synced'}{' '}
              • {aiImpactStats.styleLabel}
            </span>
          </div>
        ) : (
          <div className="liquid-pill rounded-full px-3 py-1 text-[11px] text-[#A8A5A0] flex items-center gap-1.5 max-w-full min-w-0">
            <span className="truncate">Camera Original • Open Studio Director to edit</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-1.5 relative">
          {/* Voice Clarity & Auto-Duck Toggle */}
          <button
            onClick={() => {
              const next = !(audioClarityEnabled && autoDuckingEnabled);
              setAudioClarityEnabled(next);
              setAutoDuckingEnabled(next);
            }}
            title="Toggle Voice Clarity EQ + Auto-Duck music beneath speech"
            className={`hidden sm:flex rounded-full px-2.5 h-[32px] text-[11px] font-medium items-center gap-1.5 whitespace-nowrap border transition ${
              audioClarityEnabled
                ? 'm3-tonal-pill'
                : 'liquid-glass border-transparent text-[#A8A5A0] hover:text-white'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
            <span>Voice Clarity</span>
          </button>

          {/* Smart Reframe + Headline Banner Popover */}
          <div className="relative">
            <button
              onClick={() => setReframeOpen((o) => !o)}
              title="1-Click Smart Reframe, Fit/Fill & Headline Banner"
              className={`rounded-full px-2.5 h-[32px] text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap border transition ${
                reframeOpen || reframe.fillMode === 'fill' || headlineBadge.enabled
                  ? 'm3-tonal-pill'
                  : 'liquid-glass border-transparent text-[#D6D3CD] hover:text-white'
              }`}
            >
              <Crop className="w-3.5 h-3.5 shrink-0" />
              <span>Reframe</span>
            </button>

            {reframeOpen && (
              <div className="liquid-glass-elevated absolute right-0 top-10 w-64 rounded-2xl p-3.5 space-y-3 z-50">
                <div className="flex items-center justify-between text-[11.5px] font-semibold text-[#F5F5F7]">
                  <span>Smart Reframe &amp; Overlay</span>
                  <button
                    onClick={() => setReframeOpen(false)}
                    className="text-[10.5px] text-[#A8A5A0] hover:text-white"
                  >
                    Done
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1">
                  {RATIOS.map((r) => (
                    <button
                      key={r}
                      onClick={() => runSmartAutoReframe(r, reframe.fillMode, reframe.focusX, reframe.focusY)}
                      className={`py-1.5 rounded-lg text-[10.5px] font-medium tabular-timecode transition ${
                        aspectRatio === r
                          ? 'studio-btn-primary'
                          : 'bg-white/[0.06] text-[#D6D3CD] hover:text-white'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => setReframe({ fillMode: 'fit', focusX: 0, focusY: 0 })}
                    className={`py-1.5 rounded-lg text-[10.5px] font-medium transition ${
                      reframe.fillMode === 'fit'
                        ? 'studio-btn-primary'
                        : 'bg-white/[0.06] text-[#A8A5A0]'
                    }`}
                  >
                    100% Fit Frame
                  </button>
                  <button
                    onClick={() => setReframe({ fillMode: 'fill' })}
                    className={`py-1.5 rounded-lg text-[10.5px] font-medium transition ${
                      reframe.fillMode === 'fill'
                        ? 'studio-btn-primary'
                        : 'bg-white/[0.06] text-[#A8A5A0]'
                    }`}
                  >
                    Fill &amp; Pan
                  </button>
                </div>

                {reframe.fillMode === 'fill' && (
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-[10.5px] text-[#A8A5A0]">
                      <span>Subject Focus X</span>
                      <span className="font-mono">{reframe.focusX.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.1}
                      value={reframe.focusX}
                      onChange={(e) => setReframe({ focusX: Number(e.target.value) })}
                      className="vela-slider w-full"
                    />
                  </div>
                )}

                <div className="pt-2 border-t border-white/[0.08] space-y-2">
                  <label className="flex items-center justify-between text-[11px] text-[#D6D3CD] cursor-pointer">
                    <span>Top Headline Banner</span>
                    <input
                      type="checkbox"
                      checked={headlineBadge.enabled}
                      onChange={(e) => setHeadlineBadge({ enabled: e.target.checked })}
                    />
                  </label>
                  {headlineBadge.enabled && (
                    <div className="space-y-1.5">
                      <input
                        value={headlineBadge.tag}
                        onChange={(e) => setHeadlineBadge({ tag: e.target.value })}
                        placeholder="LEAK // UPDATE"
                        className="w-full rounded-lg bg-black/50 border border-white/15 px-2.5 py-1 text-[11px] text-white outline-none"
                      />
                      <input
                        value={headlineBadge.text}
                        onChange={(e) => setHeadlineBadge({ text: e.target.value })}
                        placeholder="Headline text"
                        className="w-full rounded-lg bg-black/50 border border-white/15 px-2.5 py-1 text-[11px] text-white outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Mobile Aspect Ratio Quick Toggle (Custom Centered Pill) */}
          <div className="md:hidden relative liquid-glass rounded-full h-[32px] px-3 flex items-center justify-center shrink-0">
            <span className="text-[11px] font-medium text-[#F5F5F7] tabular-timecode leading-none whitespace-nowrap pointer-events-none">
              {aspectRatio} ▾
            </span>
            <select
              aria-label="Aspect Ratio"
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as AspectRatio)}
              className="absolute inset-0 opacity-0 w-full h-full cursor-pointer"
            >
              {RATIOS.map((r) => (
                <option key={r} value={r} className="bg-[#161618] text-white">
                  {r}
                </option>
              ))}
            </select>
          </div>

          {/* Before / After Mode Switch */}
          <div
            title="Compare Master Cut vs Camera Original"
            className="liquid-glass rounded-full p-0.5 flex items-center shrink-0"
          >
            {(
              [
                { id: 'ai-edit', label: 'Master Cut' },
                { id: 'raw-original', label: 'Camera Original' },
                { id: 'split', label: 'Split Wipe' },
              ] as const
            ).map((opt) => {
              const active = comparison.mode === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setComparisonMode(opt.id)}
                  className={`px-2.5 sm:px-3 min-h-[32px] sm:min-h-[28px] rounded-full text-[11px] font-medium whitespace-nowrap transition ${
                    active
                      ? 'bg-[#F5F5F7] text-[#09090B] font-semibold shadow-sm'
                      : 'text-[#A8A5A0] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Measured Video Viewport Container (Strict Uncropped 100% Frame Visibility) */}
      <div
        ref={wrapperRef}
        className="flex-1 w-full min-h-0 min-w-0 flex items-center justify-center relative z-10 overflow-hidden p-2 sm:p-4"
      >
        <div
          ref={stageBoxRef}
          style={{ width: `${boxDims.w}px`, height: `${boxDims.h}px` }}
          className="relative max-w-full max-h-full liquid-glass-elevated rounded-[20px] sm:rounded-[24px] overflow-hidden flex items-center justify-center shadow-[0_28px_64px_rgba(0,0,0,0.85)]"
        >
          <canvas
            ref={canvasRef}
            width={previewW}
            height={previewH}
            className="w-full h-full max-w-full max-h-full object-contain block bg-[#070708]"
          />

          {/* Safe-Zone Guides */}
          {showSafeZones && (
            <div className="pointer-events-none absolute inset-0 z-20">
              <div className="absolute inset-x-[8%] top-[10%] bottom-[18%] border border-dashed border-white/40 rounded-xl">
                <span className="absolute top-1.5 left-2 text-[9px] font-semibold uppercase text-white/85 bg-black/75 px-1.5 py-0.5 rounded">
                  Safe Frame • {aspectRatio}
                </span>
              </div>
            </div>
          )}

          {/* Split-Screen Handle */}
          {comparison.mode === 'split' && (
            <div
              className="absolute inset-0 z-30 cursor-ew-resize touch-none-scrub"
              onPointerDown={(e) => {
                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                handleSplitDrag(e.clientX);
              }}
              onPointerMove={(e) => {
                if (e.buttons === 1) handleSplitDrag(e.clientX);
              }}
            >
              <div className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[10px] font-semibold text-[#D6D3CD]">
                Camera Original
              </div>
              <div className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-white/15 border border-white/30 text-[10px] font-semibold text-[#F5F5F7]">
                Master Cut
              </div>
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_16px_rgba(255,255,255,0.9)]"
                style={{ left: `${comparison.splitPct}%` }}
              >
                <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-8 h-8 rounded-full liquid-glass-elevated flex items-center justify-center text-white text-[11px] font-bold">
                  ⇄
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Airy Segment-Aware Scrubber & Studio Director Control Row */}
      <div className="w-full max-w-2xl flex flex-col gap-2 z-20 shrink-0 px-1">
        {/* Thumb-Friendly Segment Scrubber with Clean Margin & Crisp Sans Tabular Timecode */}
        <div className="liquid-glass rounded-full px-3.5 py-2 flex items-center gap-2 sm:gap-3 relative">
          <span className="text-[11px] font-sans text-[#F5F5F7] font-semibold tabular-timecode shrink-0 tracking-tight">
            {formatTimecode(playheadTime)}
          </span>

          <div
            className="relative flex-1 mx-2 h-7 flex items-center cursor-pointer touch-none-scrub"
            onPointerDown={(e) => {
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              const rect = el.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setPlayheadTime(ratio * totalDuration);
              setHoverScrub({ time: ratio * totalDuration, pct: ratio * 100 });
            }}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              const t = ratio * totalDuration;
              setHoverScrub({ time: t, pct: ratio * 100 });
              if (e.buttons === 1) {
                setPlayheadTime(t);
              }
            }}
            onPointerLeave={() => setHoverScrub(null)}
          >
            {/* Hover Scrub Loupe */}
            {hoverScrub && loupePreview && (
              <div
                style={{
                  left: `clamp(48px, ${hoverScrub.pct}%, calc(100% - 48px))`,
                }}
                className="pointer-events-none hidden sm:flex flex-col items-center absolute -top-24 -translate-x-1/2 z-40"
              >
                <div className="liquid-glass-elevated rounded-xl p-1 shadow-[0_14px_32px_rgba(0,0,0,0.85)] w-[118px]">
                  {loupePreview.thumb ? (
                    <img
                      src={loupePreview.thumb}
                      alt=""
                      className="w-full h-14 object-cover rounded-lg bg-black"
                    />
                  ) : (
                    <div className="w-full h-14 rounded-lg bg-white/[0.04]" />
                  )}
                  <div className="px-1 pt-1 flex items-center justify-between gap-1 text-[9.5px] font-mono text-white/85 tabular-timecode">
                    <span className="truncate font-sans text-[#A8A5A0] text-[9px]">
                      {loupePreview.label}
                    </span>
                    <span className="shrink-0">{formatTimecode(hoverScrub.time)}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Track Rail */}
            <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden relative flex gap-[2px]">
              {!isRawMode && mainClips.length > 0 ? (
                mainClips.map((c) => {
                  const pct = (c.duration / Math.max(0.1, totalDuration)) * 100;
                  return (
                    <div
                      key={c.id}
                      style={{ width: `${pct}%` }}
                      className="h-full bg-white/25 rounded-full"
                    />
                  );
                })
              ) : (
                <div className="w-full h-full bg-white/25 rounded-full" />
              )}
            </div>

            {/* Chapter / Highlight Markers along Scrubber */}
            {markers.map((m) => (
              <button
                key={m.id}
                type="button"
                title={`${m.label} (${m.time.toFixed(1)}s)`}
                onClick={(e) => {
                  e.stopPropagation();
                  setPlayheadTime(m.time);
                }}
                style={{
                  left: `${Math.min(99, (m.time / Math.max(0.1, totalDuration)) * 100)}%`,
                }}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2.5 h-2.5 rounded-full bg-[#D6D3CD] border border-[#09090B] z-10 hover:scale-125 transition-transform"
              />
            ))}

            {/* Active Progress Fill */}
            <div
              className="absolute left-0 h-2 rounded-full pointer-events-none"
              style={{
                width: `${Math.min(100, (playheadTime / Math.max(0.1, totalDuration)) * 100)}%`,
                background: 'var(--m3-primary)',
              }}
            />

            {/* Thumb */}
            <div
              className="absolute w-3.5 h-3.5 rounded-full bg-[#F5F5F7] shadow-[0_0_10px_rgba(255,255,255,0.75)] -translate-x-1/2 pointer-events-none z-20"
              style={{
                left: `${Math.min(100, (playheadTime / Math.max(0.1, totalDuration)) * 100)}%`,
              }}
            />
          </div>

          <span className="text-[11px] font-sans text-[#A8A5A0] tabular-timecode shrink-0 tracking-tight">
            {formatTimecode(totalDuration)}
          </span>
        </div>

        {/* Transport + Studio Director Pill Row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <button
              onClick={togglePlayback}
              title="Play / Pause (Space)"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-11 h-11 rounded-full studio-btn-primary flex items-center justify-center hover:scale-105 active:scale-95 transition shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            <button
              onClick={() => setShowSafeZones(!showSafeZones)}
              title="Toggle Social / Broadcast Safe Zones"
              aria-label="Toggle Safe Zones"
              className={`w-11 h-11 rounded-full flex items-center justify-center transition shrink-0 ${
                showSafeZones ? 'm3-tonal-pill' : 'liquid-glass text-[#A8A5A0] hover:text-white'
              }`}
            >
              <Grid3x3 className="w-4 h-4" />
            </button>

            <button
              onClick={() => addMarker(playheadTime)}
              title="Drop a Highlight / Chapter Marker at playhead"
              aria-label="Add Highlight Marker"
              className="w-11 h-11 rounded-full liquid-glass text-[#D6D3CD] hover:text-white flex items-center justify-center transition shrink-0"
            >
              <BookmarkPlus className="w-4 h-4" />
            </button>

            {isManualTimelineOpen && (
              <button
                onClick={() => setActiveMobileSheet('inspector')}
                title="Inspect Clip Color, Motion, Speed & Audio"
                aria-label="Open Clip Inspector"
                className="liquid-glass w-11 h-11 rounded-full flex items-center justify-center text-[#D6D3CD] hover:text-white shrink-0"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Primary Studio Director Pill */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            onClick={handleOpenStudioDirector}
            title="Open Creator Styles, Direct Your Edit & Match My Cut"
            className="studio-btn-primary glass-sheen rounded-full px-5 min-h-[44px] text-[13px] font-semibold flex items-center gap-2 whitespace-nowrap shrink-0"
          >
            <ApertureIcon className="w-4 h-4 shrink-0" />
            <span>Studio Director</span>
          </motion.button>
        </div>
      </div>
    </section>
  );
};
