import React, { useRef, useState } from 'react';
import { ArrowUp, Loader2, Paperclip } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { AttachmentChip } from './AttachmentChip';

const BRIDGE_QUICK_PROMPTS = [
  {
    label: 'Pausen + Untertitel',
    prompt:
      'Schneide alle Sprechpausen sauber mit Polster raus und erstelle wortgenaue TikTok-Untertitel zum Gesagten.',
  },
  {
    label: 'Bilder passend einblenden',
    prompt:
      'Analysiere meine hochgeladenen Bilder und blende sie mit Animation genau an den thematisch passenden Stellen im Gesagten ein.',
  },
  {
    label: 'Musik + Auto-Ducking',
    prompt:
      'Hebe meine Stimme klar hervor, lege die Musik auf -16 dB darunter und senke sie automatisch ab, sobald ich spreche.',
  },
];

export const ChatComposer: React.FC = () => {
  const chatAttachments = useEditorStore((s) => s.chatAttachments);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const removeChatAttachment = useEditorStore((s) => s.removeChatAttachment);
  const cycleChatAttachmentRole = useEditorStore((s) => s.cycleChatAttachmentRole);
  const runCutBridge = useEditorStore((s) => s.runCutBridge);
  const isAiExecuting = useEditorStore((s) => s.isAiExecuting);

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

  const canSend = !isAiExecuting && !isImporting && (text.trim().length > 0 || chatAttachments.length > 0);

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
      {/* Quick Schnitt-Bridge Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {BRIDGE_QUICK_PROMPTS.map((q) => (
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

      {/* Main Geist Composer Card */}
      <form
        onSubmit={handleSubmit}
        className={`rounded-[12px] bg-[#0A0A0A] border transition-colors p-2 space-y-2 ${
          isDragging
            ? 'border-white bg-white/[0.04]'
            : 'border-white/[0.14] focus-within:border-white/[0.34]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="video/*,image/*,audio/*"
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
        />

        {/* Attached Videos, Images & Music */}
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
                <span>Lade Medien…</span>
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
          placeholder="Video, Bilder & Musik anhängen oder Schnitt beschreiben (z. B. „Pausen raus, Bilder passend animiert einblenden, Untertitel & Musik-Ducking“)…"
          className="w-full bg-transparent text-[12.5px] text-[#EDEDED] placeholder-[#666666] resize-none outline-none leading-relaxed px-1"
        />

        <div className="flex items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Videos, Bilder (PNG/JPG/WebP) und Musik anhängen"
            className="vercel-btn-secondary rounded-[8px] px-2.5 min-h-[36px] text-[11.5px] font-medium text-[#EDEDED] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <Paperclip className="w-3.5 h-3.5 shrink-0" />
            <span>Video / Bild / Musik</span>
          </button>

          <button
            type="submit"
            disabled={!canSend}
            aria-label="Schnittplan erstellen"
            className="studio-btn-primary rounded-[8px] px-3 min-h-[36px] text-[12px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-30 disabled:pointer-events-none whitespace-nowrap"
          >
            {isAiExecuting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <ArrowUp className="w-3.5 h-3.5" />
            )}
            <span>Schnittplan</span>
          </button>
        </div>
      </form>
    </div>
  );
};
