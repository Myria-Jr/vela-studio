import React, { useRef, useState } from 'react';
import { ArrowUp, Loader2, Paperclip } from 'lucide-react';
import { STUDIO_MODELS, StudioEngineModelId } from '../../billing/plans';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { AttachmentChip } from './AttachmentChip';

const QUICK_DIRECTIONS = {
  de: [
    {
      label: 'Pausen + Transkript-Subs',
      prompt:
        'Schneide alle Sprechpausen sauber heraus und erzeuge Untertitel aus dem echten Transkript.',
    },
    {
      label: 'Bilder & Einblendungen',
      prompt:
        'Platziere meine hochgeladenen Bilder an passenden Stellen auf der Overlay-Spur.',
    },
    {
      label: '2x Speed + Audio-Mix',
      prompt:
        'Mach von 4s bis 8s 2x Speed mit Zoom-In, hebe die Stimme hervor und senke Musik beim Sprechen ab.',
    },
  ],
  en: [
    {
      label: 'Trims + Transcript Subs',
      prompt:
        'Remove all silent pauses cleanly with breath padding and generate captions from the real transcript.',
    },
    {
      label: 'Image Overlays',
      prompt:
        'Place my uploaded images on the overlay track at matching timestamps.',
    },
    {
      label: '2x Speed + Audio Mix',
      prompt:
        'Set 2x speed from 4s to 8s with zoom-in, boost voice clarity, and duck music beneath speech.',
    },
  ],
};

export const ChatComposer: React.FC = () => {
  const { lang, t } = useI18n();
  const chatAttachments = useEditorStore((s) => s.chatAttachments);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const removeChatAttachment = useEditorStore((s) => s.removeChatAttachment);
  const cycleChatAttachmentRole = useEditorStore((s) => s.cycleChatAttachmentRole);
  const runCutBridge = useEditorStore((s) => s.runCutBridge);
  const isAiExecuting = useEditorStore((s) => s.isAiExecuting);
  const selectedEngineModel = useEditorStore((s) => s.selectedEngineModel);
  const setSelectedEngineModel = useEditorStore((s) => s.setSelectedEngineModel);

  const [text, setText] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    setIsImporting(true);
    try {
      await addChatAttachments(files);
    } finally {
      setIsImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const mediaFiles = items
      .filter((it) => it.kind === 'file')
      .map((it) => it.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (mediaFiles.length > 0) {
      e.preventDefault();
      await handleFiles(mediaFiles);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files?.length) {
      await handleFiles(e.dataTransfer.files);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isAiExecuting || isImporting) return;
    if (!text.trim() && chatAttachments.length === 0) return;
    const promptToRun = text;
    setText('');
    await runCutBridge(promptToRun);
  };

  const canSend =
    !isAiExecuting && !isImporting && (text.trim().length > 0 || chatAttachments.length > 0);
  const chips = QUICK_DIRECTIONS[lang];

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragging(true);
      }}
      onDragLeave={(e) => {
        e.preventDefault();
        setIsDragging(false);
      }}
      onDrop={handleDrop}
      className="p-3 border-t border-white/[0.08] bg-[#050505] shrink-0 space-y-2"
    >
      {/* Quick Command Chips */}
      <div className="flex flex-wrap items-center gap-1.5 w-full">
        {chips.map((q) => (
          <button
            key={q.label}
            type="button"
            disabled={isAiExecuting}
            onClick={() => runCutBridge(q.prompt)}
            className="vercel-btn-secondary rounded-full px-2.5 h-7 text-[11px] text-[#A1A1A1] hover:text-white whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            {q.label}
          </button>
        ))}
      </div>

      {/* Main Vercel Studio Console Input Card */}
      <form
        onSubmit={handleSubmit}
        className={`rounded-[10px] bg-[#0A0A0A] border transition-colors p-2 space-y-2 ${
          isDragging
            ? 'border-white bg-white/[0.04]'
            : 'border-white/[0.14] focus-within:border-white/[0.34]'
        }`}
      >
        {/* Dedicated Modular Engine Bar */}
        <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-white/[0.07]">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#666666] whitespace-nowrap">
            {lang === 'de' ? 'KI-PROVIDER' : 'AI PROVIDER'}
          </span>
          <select
            aria-label="Select AI Provider"
            value={selectedEngineModel}
            onChange={(e) => setSelectedEngineModel(e.target.value as StudioEngineModelId)}
            className="h-7 rounded-[7px] bg-[#111111] border border-white/[0.14] px-2 font-mono text-[10.5px] text-white outline-none shrink-0"
          >
            {STUDIO_MODELS.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#0A0A0A] text-white">
                {m.label}
              </option>
            ))}
          </select>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,image/*,audio/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {(chatAttachments.length > 0 || isImporting) && (
          <div className="flex flex-wrap items-center gap-1.5 pb-1 border-b border-white/[0.07]">
            {chatAttachments.map((item) => (
              <AttachmentChip
                key={item.assetId}
                item={item}
                onCycleRole={cycleChatAttachmentRole}
                onRemove={removeChatAttachment}
              />
            ))}
            {isImporting && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-white/[0.05] text-[11px] text-[#A1A1A1]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{lang === 'de' ? 'Lade Medien…' : 'Importing…'}</span>
              </span>
            )}
          </div>
        )}

        <textarea
          rows={2}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={handlePaste}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder={
            lang === 'de'
              ? 'Video, Bilder & Musik laden oder Schnitt-Anweisung eingeben…'
              : 'Attach video, images & music or describe your cut…'
          }
          className="w-full bg-transparent text-[12.5px] text-[#EDEDED] placeholder-[#666666] resize-none outline-none leading-relaxed px-1"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title={t('attachMedia')}
            className="vercel-btn-secondary rounded-[8px] px-2.5 min-h-[36px] text-[11.5px] font-medium text-[#EDEDED] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Paperclip className="w-3.5 h-3.5 shrink-0" />
            <span>{t('attachMedia')}</span>
          </button>

          <button
            type="submit"
            disabled={!canSend}
            aria-label={t('compilePlan')}
            className="studio-btn-primary rounded-[8px] px-3 min-h-[36px] text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-30 disabled:pointer-events-none whitespace-nowrap"
          >
            {isAiExecuting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ArrowUp className="w-3.5 h-3.5" />
            )}
            <span>{t('compilePlan')}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
