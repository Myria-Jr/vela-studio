import React from 'react';
import { Film, Image as ImageIcon, Music, X } from 'lucide-react';
import type { ChatAttachmentRef } from '../../types/edl';

interface AttachmentChipProps {
  item: ChatAttachmentRef;
  onCycleRole?: (assetId: string) => void;
  onRemove?: (assetId: string) => void;
  compact?: boolean;
}

const ROLE_LABELS: Record<ChatAttachmentRef['role'], string> = {
  main: 'Hauptvideo',
  overlay: 'Einblendung',
  music: 'Musik',
};

export const AttachmentChip: React.FC<AttachmentChipProps> = ({
  item,
  onCycleRole,
  onRemove,
  compact = false,
}) => {
  const canToggleRole = Boolean(onCycleRole && item.kind === 'video');

  return (
    <div
      title={item.name}
      className="inline-flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-[10px] bg-[#0F0F10] border border-white/[0.12] max-w-full min-w-0"
    >
      <div className="w-7 h-7 rounded-[6px] bg-white/[0.06] border border-white/[0.10] overflow-hidden flex items-center justify-center shrink-0">
        {item.thumbnail && item.kind !== 'audio' ? (
          <img src={item.thumbnail} alt="" className="w-full h-full object-cover" />
        ) : item.kind === 'image' ? (
          <ImageIcon className="w-3.5 h-3.5 text-[#EDEDED]" />
        ) : item.kind === 'audio' ? (
          <Music className="w-3.5 h-3.5 text-[#EDEDED]" />
        ) : (
          <Film className="w-3.5 h-3.5 text-[#EDEDED]" />
        )}
      </div>

      <div className="min-w-0 flex flex-col">
        <span className="text-[11.5px] font-medium text-[#EDEDED] truncate max-w-[128px]">
          {item.name}
        </span>
        <div className="flex items-center gap-1.5">
          {canToggleRole ? (
            <button
              type="button"
              onClick={() => onCycleRole?.(item.assetId)}
              title="Klicken zum Wechseln zwischen Hauptvideo und B-Roll-Einblendung"
              className="font-mono text-[9.5px] uppercase tracking-wider px-1.5 py-0.2 rounded bg-white/[0.09] hover:bg-white/[0.16] text-white transition whitespace-nowrap"
            >
              {ROLE_LABELS[item.role]}
            </button>
          ) : (
            <span className="font-mono text-[9.5px] uppercase tracking-wider text-[#888888] whitespace-nowrap">
              {ROLE_LABELS[item.role]}
            </span>
          )}
          {!compact && item.kind !== 'image' && (
            <span className="font-mono text-[9.5px] text-[#666666] tabular-timecode whitespace-nowrap">
              {item.duration.toFixed(1)}s
            </span>
          )}
        </div>
      </div>

      {onRemove && (
        <button
          type="button"
          onClick={() => onRemove(item.assetId)}
          aria-label={`${item.name} entfernen`}
          className="w-6 h-6 rounded-[6px] hover:bg-white/[0.12] flex items-center justify-center text-[#888888] hover:text-white transition shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
