import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  MousePointer,
  Scissors,
  SlidersHorizontal,
  Snowflake,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { getTimelineDuration } from '../engine/exporter';
import { useEditorStore } from '../store/useEditorStore';
import { TimelineClip } from '../types/editor';
import { formatTimecode } from '../utils/timecode';
import { TimelineClipItem } from './TimelineClipItem';

export const MultiTrackTimeline: React.FC = () => {
  const tracks = useEditorStore((s) => s.tracks);
  const playheadTime = useEditorStore((s) => s.playheadTime);
  const activeTool = useEditorStore((s) => s.activeTool);
  const zoomPxPerSec = useEditorStore((s) => s.zoomPxPerSec);
  const magneticSnap = useEditorStore((s) => s.magneticSnap);
  const autoRipple = useEditorStore((s) => s.autoRipple);
  const selectedClipId = useEditorStore((s) => s.selectedClipId);
  const snapGuideTime = useEditorStore((s) => s.snapGuideTime);
  const markers = useEditorStore((s) => s.markers);
  const addMarker = useEditorStore((s) => s.addMarker);
  const removeMarker = useEditorStore((s) => s.removeMarker);

  const setPlayheadTime = useEditorStore((s) => s.setPlayheadTime);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const setZoomPxPerSec = useEditorStore((s) => s.setZoomPxPerSec);
  const setMagneticSnap = useEditorStore((s) => s.setMagneticSnap);
  const setAutoRipple = useEditorStore((s) => s.setAutoRipple);
  const selectClip = useEditorStore((s) => s.selectClip);
  const setSnapGuideTime = useEditorStore((s) => s.setSnapGuideTime);
  const splitSelectedAtPlayhead = useEditorStore((s) => s.splitSelectedAtPlayhead);
  const deleteClip = useEditorStore((s) => s.deleteClip);
  const duplicateClip = useEditorStore((s) => s.duplicateClip);
  const freezeFrameClip = useEditorStore((s) => s.freezeFrameClip);
  const moveClip = useEditorStore((s) => s.moveClip);
  const trimClipEdge = useEditorStore((s) => s.trimClipEdge);
  const pushHistory = useEditorStore((s) => s.pushHistory);
  const toggleTrackMute = useEditorStore((s) => s.toggleTrackMute);
  const toggleTrackHidden = useEditorStore((s) => s.toggleTrackHidden);
  const toggleTrackLock = useEditorStore((s) => s.toggleTrackLock);
  const setManualTimelineOpen = useEditorStore((s) => s.setManualTimelineOpen);
  const setActiveMobileSheet = useEditorStore((s) => s.setActiveMobileSheet);

  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const [rulerHover, setRulerHover] = useState<{ x: number; time: number } | null>(null);
  const [dragState, setDragState] = useState<{
    clip: TimelineClip;
    mode: 'move' | 'trim-left' | 'trim-right';
    startX: number;
  } | null>(null);

  const totalDuration = Math.max(22, getTimelineDuration(tracks) + 4);
  const timelineWidthPx = Math.max(760, Math.ceil(totalDuration * zoomPxPerSec));

  const collectSnapTargets = (excludeClipId: string): number[] => {
    const pts = [0, playheadTime];
    for (const tr of tracks) {
      for (const c of tr.clips) {
        if (c.id === excludeClipId) continue;
        pts.push(c.startTime, c.startTime + c.duration);
      }
    }
    return pts;
  };

  const applySnap = (rawTime: number, excludeClipId: string): number => {
    if (!magneticSnap) {
      setSnapGuideTime(null);
      return rawTime;
    }
    const thresholdSec = 10 / zoomPxPerSec;
    const targets = collectSnapTargets(excludeClipId);
    for (const target of targets) {
      if (Math.abs(rawTime - target) <= thresholdSec) {
        setSnapGuideTime(target);
        return target;
      }
    }
    setSnapGuideTime(null);
    return rawTime;
  };

  const handleRulerPointer = (clientX: number) => {
    const el = scrollAreaRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = clientX - rect.left + el.scrollLeft;
    setPlayheadTime(Math.max(0, x / zoomPxPerSec));
  };

  const handleClipDragStart = (
    clip: TimelineClip,
    e: React.PointerEvent,
    mode: 'move' | 'trim-left' | 'trim-right'
  ) => {
    const track = tracks.find((t) => t.id === clip.trackId);
    if (track?.locked) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    pushHistory();
    setDragState({ clip, mode, startX: e.clientX });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    const dx = e.clientX - dragState.startX;
    const dt = dx / zoomPxPerSec;
    const { clip, mode } = dragState;

    if (mode === 'move') {
      const snapped = applySnap(Math.max(0, clip.startTime + dt), clip.id);
      moveClip(clip.id, snapped, false);
    } else if (mode === 'trim-left') {
      const snapped = applySnap(Math.max(0, clip.startTime + dt), clip.id);
      trimClipEdge(clip.id, 'left', snapped, false);
    } else {
      const snapped = applySnap(clip.startTime + clip.duration + dt, clip.id);
      trimClipEdge(clip.id, 'right', snapped, false);
    }
  };

  const handlePointerUp = () => {
    if (dragState) {
      setDragState(null);
      setSnapGuideTime(null);
    }
  };

  const tickIntervalSec = zoomPxPerSec >= 90 ? 1 : zoomPxPerSec >= 45 ? 2 : 5;
  const rulerTicks: number[] = [];
  for (let t = 0; t <= totalDuration; t += tickIntervalSec) {
    rulerTicks.push(t);
  }

  return (
    <section
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="liquid-glass rounded-[22px] w-full max-w-full min-w-0 h-[226px] sm:h-[246px] shrink-0 flex flex-col overflow-hidden"
    >
      {/* Collision-Free Responsive Toolbar (Left scrolls safely if tight; Close pinned on right) */}
      <div className="min-h-[46px] px-2.5 py-1 border-b border-white/[0.07] flex items-center justify-between gap-2 min-w-0 shrink-0">
        <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            onClick={() => setActiveTool('select')}
            className={`min-h-[36px] px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
              activeTool === 'select'
                ? 'bg-white text-black font-semibold'
                : 'text-white/65 hover:text-white hover:bg-white/10'
            }`}
          >
            <MousePointer className="w-3.5 h-3.5" />
            <span>Select</span>
          </button>

          <button
            onClick={() => setActiveTool(activeTool === 'razor' ? 'select' : 'razor')}
            className={`min-h-[36px] px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 transition ${
              activeTool === 'razor'
                ? 'bg-rose-500/25 text-rose-200 border border-rose-400/45'
                : 'text-white/65 hover:text-white hover:bg-white/10'
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Razor</span>
          </button>

          <button
            onClick={splitSelectedAtPlayhead}
            className="liquid-pill min-h-[36px] rounded-full px-2.5 text-[11px] text-white/90 flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Scissors className="w-3.5 h-3.5 text-white/80" />
            <span>Split</span>
          </button>

          <button
            onClick={() => selectedClipId && duplicateClip(selectedClipId)}
            disabled={!selectedClipId}
            title="Duplicate selected clip (Ctrl+D)"
            className="liquid-pill min-h-[36px] rounded-full px-2.5 text-[11px] text-white/90 flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-30"
          >
            <Copy className="w-3.5 h-3.5 text-white/75" />
            <span className="hidden xl:inline">Duplicate</span>
          </button>

          <button
            onClick={() => selectedClipId && freezeFrameClip(selectedClipId)}
            disabled={!selectedClipId}
            title="Insert 2.0s freeze frame"
            className="liquid-pill min-h-[36px] rounded-full px-2.5 text-[11px] text-white/90 flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-30"
          >
            <Snowflake className="w-3.5 h-3.5 text-white/75" />
            <span className="hidden xl:inline">Freeze</span>
          </button>

          <button
            onClick={() => selectedClipId && deleteClip(selectedClipId)}
            disabled={!selectedClipId}
            title="Delete or Ripple Delete selected clip"
            className="liquid-pill min-h-[36px] rounded-full px-2.5 text-[11px] text-rose-200 flex items-center gap-1 whitespace-nowrap shrink-0 disabled:opacity-30"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            <span className="hidden lg:inline">{autoRipple ? 'Ripple Delete' : 'Delete'}</span>
          </button>

          <button
            onClick={() => addMarker(playheadTime)}
            title="Place highlight chapter marker at playhead"
            className="liquid-pill min-h-[36px] rounded-full px-2.5 text-[11px] text-[#D6D3CD] hover:text-white flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Marker</span>
          </button>

          <button
            onClick={() => setActiveMobileSheet('inspector')}
            className="m3-tonal-pill min-h-[36px] rounded-full px-3 text-[11px] font-semibold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Inspect</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => setMagneticSnap(!magneticSnap)}
            title="Toggle Magnetic Snap"
            className={`min-h-[36px] px-2.5 rounded-full text-[11px] font-medium flex items-center gap-1 whitespace-nowrap shrink-0 border transition ${
              magneticSnap
                ? 'm3-tonal-pill'
                : 'bg-white/[0.04] border-transparent text-white/45'
            }`}
          >
            <Magnet className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Snap</span>
          </button>

          <button
            onClick={() => setAutoRipple(!autoRipple)}
            title="Toggle Auto-Ripple Delete"
            className={`min-h-[36px] px-2.5 rounded-full text-[11px] font-medium whitespace-nowrap shrink-0 border transition ${
              autoRipple
                ? 'm3-tonal-pill'
                : 'bg-white/[0.04] border-transparent text-white/45'
            }`}
          >
            Ripple
          </button>

          <div className="hidden md:flex items-center gap-1 pl-0.5 shrink-0">
            <ZoomOut
              onClick={() => setZoomPxPerSec(zoomPxPerSec - 12)}
              className="w-3.5 h-3.5 text-white/55 hover:text-white cursor-pointer shrink-0"
            />
            <input
              type="range"
              min={22}
              max={160}
              value={zoomPxPerSec}
              onChange={(e) => setZoomPxPerSec(Number(e.target.value))}
              className="vela-slider w-16 lg:w-20"
            />
            <ZoomIn
              onClick={() => setZoomPxPerSec(zoomPxPerSec + 12)}
              className="w-3.5 h-3.5 text-white/55 hover:text-white cursor-pointer shrink-0"
            />
          </div>

          <button
            onClick={() => setManualTimelineOpen(false)}
            aria-label="Hide Manual Timeline"
            title="Hide Manual Timeline"
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/75 hover:text-white shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Track Headers + Scrollable Multi-Track Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="w-[92px] sm:w-[144px] shrink-0 border-r border-white/[0.07] bg-black/25 flex flex-col">
          <div className="h-[24px] border-b border-white/[0.06] px-2.5 flex items-center text-[9.5px] text-white/40 uppercase tracking-wider font-semibold">
            Tracks
          </div>
          <div className="flex-1 flex flex-col justify-between py-0.5">
            {tracks.map((tr) => (
              <div
                key={tr.id}
                className="flex-1 px-2 flex items-center justify-between gap-1 border-b border-white/[0.04] last:border-b-0 min-w-0"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: tr.color }}
                  />
                  <span className="text-[10.5px] font-medium text-white/80 truncate">
                    {tr.label}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => toggleTrackMute(tr.id)}
                    aria-label={`Mute ${tr.label}`}
                    className="text-white/45 hover:text-white p-0.5"
                  >
                    {tr.muted ? (
                      <VolumeX className="w-3 h-3 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    onClick={() => toggleTrackHidden(tr.id)}
                    aria-label={`Hide ${tr.label}`}
                    className="hidden sm:inline-flex text-white/45 hover:text-white p-0.5"
                  >
                    {tr.hidden ? (
                      <EyeOff className="w-3 h-3 text-amber-400" />
                    ) : (
                      <Eye className="w-3 h-3" />
                    )}
                  </button>
                  <button
                    onClick={() => toggleTrackLock(tr.id)}
                    aria-label={`Lock ${tr.label}`}
                    className="hidden sm:inline-flex text-white/45 hover:text-white p-0.5"
                  >
                    {tr.locked ? (
                      <Lock className="w-3 h-3 text-[#F5F5F7]" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div
          ref={scrollAreaRef}
          className="flex-1 overflow-x-auto overflow-y-hidden relative bg-black/20 min-w-0"
        >
          <div style={{ width: `${timelineWidthPx}px` }} className="h-full flex flex-col relative">
            <div
              onPointerDown={(e) => {
                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                handleRulerPointer(e.clientX);
              }}
              onPointerMove={(e) => {
                const el = scrollAreaRef.current;
                if (el) {
                  const rect = el.getBoundingClientRect();
                  const x = Math.max(0, e.clientX - rect.left + el.scrollLeft);
                  setRulerHover({ x, time: x / zoomPxPerSec });
                }
                if (e.buttons === 1) handleRulerPointer(e.clientX);
              }}
              onPointerLeave={() => setRulerHover(null)}
              className="h-[24px] border-b border-white/[0.08] relative cursor-ew-resize touch-none-scrub bg-white/[0.02] shrink-0"
            >
              {rulerTicks.map((t) => (
                <div
                  key={t}
                  style={{ left: `${t * zoomPxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-white/15 pl-1 flex items-center text-[9.5px] font-mono text-white/45 tabular-timecode pointer-events-none"
                >
                  {t}s
                </div>
              ))}
              {markers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  title={`${m.label} (${m.time.toFixed(1)}s) — Click to jump, Alt-click to remove`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.altKey) removeMarker(m.id);
                    else setPlayheadTime(m.time);
                  }}
                  style={{ left: `${m.time * zoomPxPerSec}px` }}
                  className="absolute bottom-0.5 -translate-x-1/2 px-1.5 py-px rounded bg-[#D6D3CD] text-[#09090B] text-[8.5px] font-semibold whitespace-nowrap z-20 hover:bg-white transition"
                >
                  {m.label}
                </button>
              ))}
              {rulerHover && (
                <div
                  style={{ left: `${rulerHover.x}px` }}
                  className="pointer-events-none absolute top-0.5 -translate-x-1/2 px-1.5 py-px rounded bg-black/85 border border-white/15 text-[9px] font-mono text-white tabular-timecode z-20"
                >
                  {formatTimecode(rulerHover.time)}
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col justify-between py-0.5 relative">
              {tracks.map((tr) => (
                <div
                  key={tr.id}
                  onClick={() => selectClip(null)}
                  className={`flex-1 relative border-b border-white/[0.04] last:border-b-0 ${
                    tr.hidden ? 'opacity-40' : ''
                  }`}
                >
                  {tr.clips.map((clip) => (
                    <TimelineClipItem
                      key={clip.id}
                      clip={clip}
                      trackColor={tr.color}
                      zoomPxPerSec={zoomPxPerSec}
                      isSelected={selectedClipId === clip.id}
                      onSelect={() => selectClip(clip.id)}
                      onStartDrag={(e, mode) => handleClipDragStart(clip, e, mode)}
                    />
                  ))}
                </div>
              ))}

              {snapGuideTime !== null && (
                <div
                  style={{ left: `${snapGuideTime * zoomPxPerSec}px` }}
                  className="absolute top-0 bottom-0 w-px bg-amber-300 shadow-[0_0_8px_#fcd34d] pointer-events-none z-30"
                />
              )}
            </div>

            <div
              style={{ left: `${playheadTime * zoomPxPerSec}px` }}
              className="absolute top-0 bottom-0 w-[1.5px] bg-[#F8FAFC] shadow-[0_0_10px_rgba(248,250,252,0.7)] pointer-events-none z-40"
            >
              <div className="w-2.5 h-2.5 -ml-[4px] -mt-[1px] bg-[#F8FAFC] rounded-b-sm shadow-[0_0_8px_rgba(255,255,255,0.65)]" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
