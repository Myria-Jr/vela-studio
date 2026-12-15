import React, { useRef, useState } from 'react';
import { ArrowUp, Brain, Globe, Loader2, Paperclip, Square } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { useVelaSettingsStore } from '../../store/useVelaSettingsStore';
import { AttachmentChip } from '../studio/AttachmentChip';

export const FloatingChatComposer: React.FC = () => {
  const settings = useVelaSettingsStore((s) => s.settings);
  const updateSettings = useVelaSettingsStore((s) => s.updateSettings);
  const openSettings = useVelaSettingsStore((s) => s.openSettings);
  const memoriesCount = useVelaSettingsStore((s) => s.memories.filter((m) => m.enabled).length);
  const isChatGenerating = useVelaSettingsStore((s) => s.isChatGenerating);
  const sendLocalChatMessage = useVelaSettingsStore((s) => s.sendLocalChatMessage);
  const stopActiveChatGeneration = useVelaSettingsStore((s) => s.stopActiveChatGeneration);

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

  const isBusy = isAiExecuting || isChatGenerating || isImporting;
  const canSend = !isBusy && (text.trim().length > 0 || chatAttachments.length > 0);

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isBusy) return;
    const trimmed = text.trim();
    if (!trimmed && chatAttachments.length === 0) return;

    setText('');

    const hasVideoOrCutIntent =
      chatAttachments.length > 0 ||
      /\b(schneide|schnitt|cut|render|ffmpeg|zoom|b-?roll|untertitel|caption|reframe|speed|tempo|musik|pausen)\b/i.test(
        trimmed
      );

    if (hasVideoOrCutIntent) {
      await runCutBridge(
        trimmed ||
          'Analysiere mein Video mit myriaaa/vela-ai-v5 (CUT/KEEP/ZOOM/OVERLAY/SPEED_2X/BROLL).'
      );
    } else {
      await sendLocalChatMessage(trimmed);
    }
  };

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
      className="w-full max-w-3xl mx-auto px-3 pb-3 pt-1 shrink-0"
    >
      <form
        onSubmit={handleSubmit}
        className={`rounded-[20px] liquid-glass-surface p-2.5 sm:p-3 transition-all ${
          isDragging ? 'border-sky-400 ring-2 ring-sky-400/30' : ''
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

        {(chatAttachments.length > 0 || isImporting) && (
          <div className="flex flex-wrap items-center gap-1.5 pb-2 mb-2 border-b border-white/[0.08]">
            {chatAttachments.map((item) => (
              <AttachmentChip
                key={item.assetId}
                item={item}
                onCycleRole={cycleChatAttachmentRole}
                onRemove={removeChatAttachment}
              />
            ))}
            {isImporting && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-[8px] bg-white/[0.06] text-[11px] text-[#A1A1AA]">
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
            const wantSend =
              settings.enterBehavior === 'enter-send'
                ? e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey
                : e.key === 'Enter' && (e.ctrlKey || e.metaKey);
            if (wantSend) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder="Nachricht an myriaaa/vela-ai-chat-v1 oder Video für Schnitt-KI myriaaa/vela-ai-v5 ablegen…"
          className="w-full bg-transparent text-[13px] text-white placeholder-[#71717A] resize-none outline-none leading-relaxed px-1.5"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-2.5 rounded-full vercel-btn-secondary text-[11.5px] font-medium inline-flex items-center gap-1.5"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Video / Medien</span>
            </button>

            <button
              type="button"
              onClick={() => updateSettings({ webSearchEnabled: !settings.webSearchEnabled })}
              title="Kostenlose Web-Suche über /api/search (Wikipedia & DuckDuckGo)"
              className={`h-8 px-2.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition ${
                settings.webSearchEnabled
                  ? 'border-sky-400/45 bg-sky-500/15 text-sky-200'
                  : 'border-white/[0.12] bg-white/[0.03] text-[#888888] hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>Web-Suche</span>
            </button>

            <button
              type="button"
              onClick={() => openSettings('memory')}
              title="Langzeit-Gedächtnis verwalten"
              className={`h-8 px-2.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition ${
                settings.memoryEnabled
                  ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200'
                  : 'border-white/[0.12] bg-white/[0.03] text-[#888888]'
              }`}
            >
              <Brain className="w-3.5 h-3.5" />
              <span>Memory ({memoriesCount})</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden sm:inline font-mono text-[10px] text-[#71717A]">
              {settings.enterBehavior === 'enter-send' ? 'Enter = Senden' : 'Ctrl+Enter = Senden'}
            </span>

            {isChatGenerating ? (
              <button
                type="button"
                onClick={stopActiveChatGeneration}
                aria-label="Generierung stoppen"
                className="w-9 h-9 rounded-full bg-rose-500 text-white flex items-center justify-center hover:bg-rose-400 transition"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={!canSend}
                aria-label="Senden"
                className="w-9 h-9 rounded-full studio-btn-primary flex items-center justify-center disabled:opacity-30 disabled:pointer-events-none"
              >
                {isAiExecuting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ArrowUp className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
