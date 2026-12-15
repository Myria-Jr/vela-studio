import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import {
  Film,
  Image as ImageIcon,
  MessageSquarePlus,
  Music,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { formatShortSec } from '../../utils/timecode';

interface MediaSheetProps {
  onClose: () => void;
}

export const MediaSheet: React.FC<MediaSheetProps> = ({ onClose }) => {
  const mediaAssets = useEditorStore((s) => s.mediaAssets);
  const uploadFiles = useEditorStore((s) => s.uploadFiles);
  const mediaUploadError = useEditorStore((s) => s.mediaUploadError);
  const clearMediaUploadError = useEditorStore((s) => s.clearMediaUploadError);
  const deleteMediaAsset = useEditorStore((s) => s.deleteMediaAsset);
  const setPrimaryRawVideo = useEditorStore((s) => s.setPrimaryRawVideo);
  const addAssetToTimeline = useEditorStore((s) => s.addAssetToTimeline);
  const attachExistingAssetToChat = useEditorStore((s) => s.attachExistingAssetToChat);
  const setAiSheetOpen = useEditorStore((s) => s.setAiSheetOpen);
  const setAiSubMode = useEditorStore((s) => s.setAiSubMode);

  const fileRef = useRef<HTMLInputElement>(null);

  const videos = mediaAssets.filter((a) => a.kind === 'video');
  const images = mediaAssets.filter((a) => a.kind === 'image');
  const audios = mediaAssets.filter((a) => a.kind === 'audio');

  const handleImportClick = async () => {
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
  };

  const sendToChat = (assetId: string) => {
    attachExistingAssetToChat(assetId);
    setAiSubMode('prompt');
    setAiSheetOpen(true);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-4">
      <motion.div
        initial={{ y: 28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 28, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 380, damping: 34 }}
        className="liquid-glass-elevated w-full md:max-w-2xl max-h-[84dvh] rounded-t-[18px] md:rounded-[14px] flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#050505] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Film className="w-4 h-4 text-[#EDEDED] shrink-0" />
            <div className="min-w-0">
              <span className="text-[14px] font-semibold text-[#EDEDED] block truncate">
                Media Vault
              </span>
              <span className="font-mono text-[10px] text-[#888888] block truncate">
                Videos · Bilder (PNG/JPG/WebP) · Musik &amp; SFX
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <input
              ref={fileRef}
              type="file"
              multiple
              accept="video/*,image/*,audio/*"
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
              onClick={handleImportClick}
              className="studio-btn-primary rounded-[8px] px-3.5 min-h-[36px] text-[12px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Video / Bild / Audio laden</span>
            </button>
            <button
              onClick={onClose}
              aria-label="Close Media"
              className="w-9 h-9 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {mediaUploadError && (
            <div className="rounded-[10px] bg-rose-500/15 border border-rose-400/35 px-3.5 py-2.5 text-[12px] text-rose-200 flex items-center justify-between gap-2">
              <span>{mediaUploadError}</span>
              <button
                type="button"
                onClick={clearMediaUploadError}
                className="text-rose-200 hover:text-white shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Videos */}
          <div className="space-y-2.5">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#888888]">
              Videos ({videos.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {videos.map((v) => (
                <div
                  key={v.id}
                  className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.10] overflow-hidden"
                >
                  <div className="h-28 bg-black relative border-b border-white/[0.06]">
                    {v.thumbnails[0] && (
                      <img src={v.thumbnails[0]} alt={v.name} className="w-full h-full object-contain" />
                    )}
                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/85 border border-white/10 text-[10px] font-mono text-white tabular-timecode">
                      {formatShortSec(v.duration)}
                    </span>
                  </div>
                  <div className="p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-[12.5px] font-medium text-[#EDEDED] truncate">
                        {v.name}
                      </div>
                      {v.sourceType === 'uploaded' && (
                        <button
                          onClick={() => deleteMediaAsset(v.id)}
                          aria-label="Delete asset"
                          className="text-[#888888] hover:text-white transition shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          setPrimaryRawVideo(v.id);
                          onClose();
                        }}
                        className="flex-1 min-h-[34px] rounded-[8px] studio-btn-primary text-[11.5px] font-semibold"
                      >
                        Hauptvideo
                      </button>
                      <button
                        onClick={() => {
                          addAssetToTimeline(v.id, 'video-overlay');
                          onClose();
                        }}
                        className="min-h-[34px] px-2.5 rounded-[8px] vercel-btn-secondary text-[11.5px] flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>B-Roll</span>
                      </button>
                      <button
                        onClick={() => sendToChat(v.id)}
                        title="In Schnitt-Chat anhängen"
                        className="min-h-[34px] px-2.5 rounded-[8px] vercel-btn-secondary text-[11.5px] flex items-center"
                      >
                        <MessageSquarePlus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Images (Bilder) */}
          <div className="space-y-2.5">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#888888] flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#EDEDED]" />
                <span>Bilder &amp; Einblendungen ({images.length})</span>
              </span>
              <button
                onClick={handleImportClick}
                className="text-[10.5px] text-[#EDEDED] hover:underline font-sans normal-case"
              >
                + Bild hochladen
              </button>
            </div>

            {images.length === 0 ? (
              <button
                type="button"
                onClick={handleImportClick}
                className="w-full rounded-[12px] border border-dashed border-white/[0.16] hover:border-white/[0.32] bg-[#0A0A0A] p-4 text-center transition space-y-1"
              >
                <div className="text-[12.5px] font-medium text-[#EDEDED]">
                  Bilder für animierte Einblendungen hochladen
                </div>
                <div className="text-[11px] text-[#888888]">
                  PNG, JPG, WebP oder GIF — direkt als Overlay auf die Timeline oder für Gemini im Chat
                </div>
              </button>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {images.map((img) => (
                  <div
                    key={img.id}
                    className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.10] overflow-hidden flex flex-col"
                  >
                    <div className="h-24 bg-black relative border-b border-white/[0.06]">
                      {(img.thumbnails[0] || img.objectUrl) && (
                        <img
                          src={img.thumbnails[0] || img.objectUrl}
                          alt={img.name}
                          className="w-full h-full object-contain"
                        />
                      )}
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/85 border border-white/10 text-[9.5px] font-mono text-white">
                        {img.width}×{img.height}
                      </span>
                    </div>
                    <div className="p-2.5 space-y-2">
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="text-[11.5px] font-medium text-[#EDEDED] truncate">
                          {img.name}
                        </span>
                        <button
                          onClick={() => deleteMediaAsset(img.id)}
                          aria-label="Bild entfernen"
                          className="text-[#888888] hover:text-white shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          onClick={() => {
                            addAssetToTimeline(img.id, 'video-overlay');
                            onClose();
                          }}
                          className="flex-1 min-h-[32px] rounded-[7px] studio-btn-primary text-[11px] font-semibold"
                        >
                          + Overlay
                        </button>
                        <button
                          onClick={() => sendToChat(img.id)}
                          title="An Gemini-Chat anhängen"
                          className="min-h-[32px] px-2 rounded-[7px] vercel-btn-secondary text-[11px]"
                        >
                          Chat
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Music & SFX */}
          <div className="space-y-2">
            <div className="font-mono text-[10.5px] uppercase tracking-wider text-[#888888] flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-[#EDEDED]" />
              <span>Musik &amp; SFX ({audios.length})</span>
            </div>
            <div className="space-y-2">
              {audios.map((a) => (
                <div
                  key={a.id}
                  className="rounded-[12px] bg-[#0A0A0A] border border-white/[0.10] p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-[12.5px] font-medium text-[#EDEDED] truncate">{a.name}</div>
                    <div className="font-mono text-[10.5px] text-[#888888] tabular-timecode">
                      {formatShortSec(a.duration)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => sendToChat(a.id)}
                      className="min-h-[34px] px-2.5 rounded-[8px] vercel-btn-secondary text-[11.5px]"
                    >
                      In Chat
                    </button>
                    <button
                      onClick={() => {
                        addAssetToTimeline(a.id, 'audio-sfx');
                        onClose();
                      }}
                      className="min-h-[34px] px-3 rounded-[8px] studio-btn-primary text-[11.5px] font-semibold"
                    >
                      + Spur
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>
    </div>
  );
};
