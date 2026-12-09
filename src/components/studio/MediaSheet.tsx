import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { Film, Music, Plus, Upload, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { formatShortSec } from '../../utils/timecode';

interface MediaSheetProps {
  onClose: () => void;
}

export const MediaSheet: React.FC<MediaSheetProps> = ({ onClose }) => {
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const uploadFiles = useEditorStore((s) => s.uploadFiles);
  const setPrimaryRawVideo = useEditorStore((s) => s.setPrimaryRawVideo);
  const addAssetToTimeline = useEditorStore((s) => s.addAssetToTimeline);

  const fileRef = useRef<HTMLInputElement>(null);

  const videos = mediaAssets.filter((a) => a.kind === 'video');
  const audios = mediaAssets.filter((a) => a.kind === 'audio');

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4">
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 40, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 32 }}
        className="liquid-glass-elevated w-full md:max-w-xl max-h-[82dvh] rounded-t-[28px] md:rounded-[28px] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#EAECEF]" />
            <span className="text-[15px] font-semibold text-white">Media Library</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="video/*,audio/*"
              className="hidden"
              onChange={async (e) => {
                if (e.target.files?.length) {
                  const imported = await uploadFiles(e.target.files);
                  const firstVid = imported.find((a) => a.kind === 'video');
                  if (firstVid) setPrimaryRawVideo(firstVid.id);
                }
                e.target.value = '';
              }}
            />
            <button
              onClick={async () => {
                if (window.velaDesktop?.isDesktop) {
                  const picked = await window.velaDesktop.openMediaDialog();
                  if (picked.length > 0) {
                    const files = picked.map((p) => {
                      const bytesCopy = new Uint8Array(p.bytes.length);
                      bytesCopy.set(p.bytes);
                      return new File([bytesCopy], p.name, { type: p.mimeType });
                    });
                    const imported = await uploadFiles(files);
                    const firstVid = imported.find((a) => a.kind === 'video');
                    if (firstVid) setPrimaryRawVideo(firstVid.id);
                    return;
                  }
                }
                fileRef.current?.click();
              }}
              className="m3-tonal-pill rounded-full px-3.5 min-h-[40px] text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Import Media</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close Media"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          <div className="space-y-2.5">
            <div className="text-[11px] uppercase tracking-wider text-white/45 font-semibold">
              Video Footage ({videos.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="rounded-2xl bg-white/[0.04] border border-white/[0.09] overflow-hidden"
                >
                  <div className="h-28 bg-[#070708] relative">
                    {v.thumbnails[0] && (
                      <img src={v.thumbnails[0]} alt={v.name} className="w-full h-full object-contain" />
                    )}
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-[10px] font-mono text-white">
                      {formatShortSec(v.duration)}
                    </span>
                  </div>
                  <div className="p-3 space-y-2">
                    <div className="text-[12.5px] font-medium text-white truncate">{v.name}</div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setPrimaryRawVideo(v.id);
                          onClose();
                        }}
                        className="flex-1 min-h-[40px] rounded-full studio-btn-primary glass-sheen text-[11.5px]"
                      >
                        Use as Primary
                      </button>
                      <button
                        onClick={() => {
                          addAssetToTimeline(v.id, 'video-overlay');
                          onClose();
                        }}
                        className="min-h-[40px] px-3 rounded-full liquid-pill text-[11.5px] text-white flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>B-Roll</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-[11px] uppercase tracking-wider text-white/45 font-semibold flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-[#86B39E]" />
              <span>Score & SFX ({audios.length})</span>
            </div>
            <div className="space-y-2">
              {audios.map((a) => (
                <div
                  key={a.id}
                  className="rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-white truncate">{a.name}</div>
                    <div className="text-[10.5px] text-[#86B39E] font-mono">
                      {formatShortSec(a.duration)}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      addAssetToTimeline(a.id, 'audio-sfx');
                      onClose();
                    }}
                    className="min-h-[40px] px-3.5 rounded-full m3-tonal-pill text-[11.5px] font-semibold shrink-0"
                  >
                    + Add Track
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
