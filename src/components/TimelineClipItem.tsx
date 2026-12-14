import React from 'react';
import { Diamond } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { TimelineClip } from '../types/editor';
import { GradingWheelIcon } from './ui/StudioIcons';

interface TimelineClipItemProps {
  clip: TimelineClip;
  trackColor: string;
  zoomPxPerSec: number;
  isSelected: boolean;
  onSelect: () => void;
  onStartDrag: (e: React.PointerEvent, mode: 'move' | 'trim-left' | 'trim-right') => void;
}

export const TimelineClipItem: React.FC<TimelineClipItemProps> = ({
  clip,
  trackColor,
  zoomPxPerSec,
  isSelected,
  onSelect,
  onStartDrag,
}) => {
  const activeTool = useEditorStore((s) => s.activeTool);
  const splitClipAtTime = useEditorStore((s) => s.splitClipAtTime);
  const mediaAssets = useEditorStore((s) => s.mediaAssets);

  const asset = clip.assetId ? mediaAssets.find((a) => a.id === clip.assetId) : undefined;
  const widthPx = Math.max(24, clip.duration * zoomPxPerSec);
  const leftPx = clip.startTime * zoomPxPerSec;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (activeTool === 'razor') {
      const rect = e.currentTarget.getBoundingClientRect();
      const offsetPx = e.clientX - rect.left;
      const splitTime = clip.startTime + offsetPx / zoomPxPerSec;
      splitClipAtTime(clip.id, splitTime);
      return;
    }
    onSelect();
    onStartDrag(e, 'move');
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      style={{
        left: `${leftPx}px`,
        width: `${widthPx}px`,
        borderColor: isSelected ? '#FFFFFF' : `${trackColor}55`,
        background:
          clip.type === 'video-main' || clip.type === 'video-overlay'
            ? `linear-gradient(180deg, ${trackColor}28, rgba(16,18,24,0.78))`
            : `linear-gradient(180deg, ${trackColor}32, ${trackColor}16)`,
      }}
      className={`absolute top-1 bottom-1 rounded-[10px] border overflow-hidden select-none touch-none-scrub group transition-shadow ${
        activeTool === 'razor' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
      } ${
        isSelected
          ? 'ring-1 ring-white/90 shadow-[0_0_18px_rgba(230,234,242,0.22)] glass-sheen-ambient z-10'
          : 'hover:border-white/40'
      }`}
    >
      {(clip.type === 'video-main' || clip.type === 'video-overlay') &&
        asset &&
        asset.thumbnails.length > 0 && (
          <div className="absolute inset-0 flex opacity-45 pointer-events-none">
            {asset.thumbnails.slice(0, Math.max(2, Math.ceil(widthPx / 64))).map((thumb, idx) => (
              <img
                key={idx}
                src={thumb}
                alt=""
                className="h-full flex-1 object-cover border-r border-black/25"
              />
            ))}
          </div>
        )}

      {asset &&
        asset.waveformPeaks.length > 0 &&
        (clip.type === 'audio-sfx' || clip.type === 'video-main') && (
          <div
            className={`absolute inset-x-1 bottom-0.5 flex items-end gap-[1.5px] pointer-events-none ${
              clip.type === 'audio-sfx' ? 'h-[65%] opacity-85' : 'h-[34%] opacity-65'
            }`}
          >
            {asset.waveformPeaks
              .slice(0, Math.max(8, Math.min(80, Math.floor(widthPx / 4))))
              .map((pk, idx) => (
                <div
                  key={idx}
                  className="flex-1 rounded-t-full"
                  style={{
                    height: `${Math.max(10, pk * 100)}%`,
                    backgroundColor: clip.type === 'audio-sfx' ? '#A8A5A0' : '#D6D3CD',
                  }}
                />
              ))}
          </div>
        )}

      <div className="relative z-10 px-2 pt-0.5 pb-1 bg-gradient-to-b from-black/70 via-black/35 to-transparent flex items-center justify-between gap-1 pointer-events-none">
        <div className="flex items-center gap-1 min-w-0">
          {clip.aiOrigin && clip.aiOrigin !== 'manual' && (
            <GradingWheelIcon className="w-2.5 h-2.5 text-[#E2E6F0] shrink-0" />
          )}
          <span className="text-[10px] font-medium text-white drop-shadow truncate">
            {clip.captionText || clip.name}
          </span>
        </div>

        {clip.transitionIn !== 'none' && (
          <span className="px-1 py-px rounded bg-black/55 text-[8px] text-white/80 uppercase shrink-0">
            {clip.transitionIn.split('-')[0]}
          </span>
        )}
      </div>

      {clip.keyframes.length > 0 && (
        <div className="absolute bottom-[2px] left-0 right-0 h-2.5 pointer-events-none z-10">
          {clip.keyframes.map((kf) => (
            <Diamond
              key={kf.id}
              style={{ left: `${Math.max(4, Math.min(widthPx - 10, kf.timeOffset * zoomPxPerSec))}px` }}
              className="w-2 h-2 text-white/85 fill-white/85 absolute bottom-0 drop-shadow"
            />
          ))}
        </div>
      )}

      {activeTool === 'select' && (
        <>
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect();
              onStartDrag(e, 'trim-left');
            }}
            className="absolute left-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-white/40 z-20 transition-colors"
          />
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              onSelect();
              onStartDrag(e, 'trim-right');
            }}
            className="absolute right-0 top-0 bottom-0 w-3 cursor-ew-resize hover:bg-white/40 z-20 transition-colors"
          />
        </>
      )}
    </div>
  );
};
