import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, KeyRound, Loader2, X } from 'lucide-react';
import { testGeminiConnection } from '../engine/geminiBridge';
import { useEditorStore } from '../store/useEditorStore';
import { GeminiModelId } from '../types/edl';
import { ApertureIcon } from './ui/StudioIcons';

const GEMINI_MODELS: Array<{ id: GeminiModelId; label: string; badge: string }> = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', badge: 'Balanced Multimodal' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', badge: 'Fast Studio Director' },
  { id: 'gemini-4-argon', label: 'Gemini 4 Argon', badge: 'High-Reasoning Match' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', badge: 'Maximum Depth' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', badge: 'Ultra-Low Latency' },
];

export const ApiSettingsModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isApiModalOpen);
  const setOpen = useEditorStore((s) => s.setApiModalOpen);
  const geminiConfig = useEditorStore((s) => s.geminiConfig);
  const updateGeminiConfig = useEditorStore((s) => s.updateGeminiConfig);
  const cursorLensEnabled = useEditorStore((s) => s.cursorLensEnabled);
  const setCursorLensEnabled = useEditorStore((s) => s.setCursorLensEnabled);

  const [apiKeyInput, setApiKeyInput] = useState(geminiConfig.apiKey);
  const [modelInput, setModelInput] = useState<GeminiModelId>(geminiConfig.model);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTestAndSave = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      updateGeminiConfig({ apiKey: '', model: modelInput, connected: false });
      setStatusMsg('Switched to Local Editorial Engine (Zero-Config Mode).');
      return;
    }
    setTesting(true);
    try {
      const res = await testGeminiConnection(trimmed, modelInput);
      updateGeminiConfig({
        apiKey: trimmed,
        model: modelInput,
        connected: true,
        lastLatencyMs: res.latencyMs,
      });
      setStatusMsg(`Connected to ${modelInput} via Interactions API (${res.latencyMs}ms).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to authenticate with Gemini API. Staying in Local Engine mode.'
      );
      updateGeminiConfig({ apiKey: trimmed, model: modelInput, connected: false });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-md flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 30 }}
        className="liquid-glass-elevated rounded-[26px] w-full max-w-md p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/[0.15] flex items-center justify-center">
              <ApertureIcon className="w-4 h-4 text-[#EAECEF]" />
            </div>
            <div>
              <h2 className="text-[14px] font-semibold text-white">
                Studio Engine & Preferences
              </h2>
              <p className="text-[11px] text-white/50">
                Built-in Editorial Engine or Optional Gemini 4 API Key
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Desktop Tactile Cursor Preference */}
        <div className="rounded-2xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-white">Tactile Cursor Lens (Desktop)</div>
            <div className="text-[10.5px] text-white/45">
              Spring-damped hairline ring over studio controls
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={cursorLensEnabled}
            onClick={() => setCursorLensEnabled(!cursorLensEnabled)}
            className={`w-11 h-6 rounded-full p-0.5 transition shrink-0 ${
              cursorLensEnabled ? 'bg-[#EAECEF]' : 'bg-white/15'
            }`}
          >
            <span
              className={`block w-5 h-5 rounded-full transition-transform ${
                cursorLensEnabled ? 'translate-x-5 bg-[#08090C]' : 'translate-x-0 bg-white/70'
              }`}
            />
          </button>
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-white/75 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-white/80" />
            <span>Gemini API Key (optional — leave empty for Local Engine)</span>
          </label>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="AIza..."
            className="w-full rounded-xl bg-black/45 border border-white/15 focus:border-white/45 px-3 py-2 text-[12px] text-white outline-none font-mono"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-medium text-white/75">
            Gemini Multimodal Model
          </label>
          <div className="space-y-1.5">
            {GEMINI_MODELS.map((m) => (
              <button
                key={m.id}
                onClick={() => setModelInput(m.id)}
                className={`w-full rounded-xl px-3 py-2 border flex items-center justify-between text-left transition ${
                  modelInput === m.id
                    ? 'm3-tonal-pill text-white'
                    : 'bg-white/[0.03] border-white/[0.08] text-white/70 hover:bg-white/[0.07]'
                }`}
              >
                <span className="text-[12px] font-medium">{m.label}</span>
                <span className="text-[10px] text-white/60">{m.badge}</span>
              </button>
            ))}
          </div>
        </div>

        {statusMsg && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/35 px-3 py-2 text-[11px] text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[11px] text-rose-200">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={() => setOpen(false)}
            className="liquid-pill rounded-full px-4 py-1.5 text-[12px] text-white/80"
          >
            Close
          </button>
          <button
            onClick={handleTestAndSave}
            disabled={testing}
            className="rounded-full px-5 py-1.5 studio-btn-primary glass-sheen text-[12px] flex items-center gap-1.5 hover:brightness-105 transition disabled:opacity-50"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{apiKeyInput.trim() ? 'Test & Connect' : 'Use Local Engine'}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
