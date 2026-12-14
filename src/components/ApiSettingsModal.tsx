import React, { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, ExternalLink, Image as ImageIcon, KeyRound, Loader2, RotateCcw, X } from 'lucide-react';
import { testGeminiConnection } from '../engine/geminiBridge';
import { useEditorStore } from '../store/useEditorStore';
import { GeminiModelId } from '../types/edl';
import { setCustomBrandAsset, useCustomBrandAssets } from './ui/BrandMark';
import { ApertureIcon } from './ui/StudioIcons';

const GEMINI_MODELS: Array<{ id: GeminiModelId; label: string; badge: string }> = [
  { id: 'gemini-3.5-flash-lite', label: 'Vela Fast (Flash-Lite)', badge: 'Free Tier · Ultra-Fast' },
  { id: 'gemini-4-hydrogen', label: 'Vela Standard (Hydrogen)', badge: 'Free Tier · Empfohlen' },
  { id: 'gemini-4-neon', label: 'Vela Pro (Neon)', badge: 'Pro · Schnelle Regie' },
  { id: 'gemini-4-argon', label: 'Vela Reasoning (Argon)', badge: 'Pro · Tiefe Struktur' },
  { id: 'gemini-4-carbon', label: 'Vela Ultra (Carbon 1M)', badge: 'Studio · Flaggschiff' },
];

export const ApiSettingsModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isApiModalOpen);
  const setOpen = useEditorStore((s) => s.setApiModalOpen);
  const geminiConfig = useEditorStore((s) => s.geminiConfig);
  const updateGeminiConfig = useEditorStore((s) => s.updateGeminiConfig);
  const cursorLensEnabled = useEditorStore((s) => s.cursorLensEnabled);
  const setCursorLensEnabled = useEditorStore((s) => s.setCursorLensEnabled);

  const { logoUrl, bannerUrl } = useCustomBrandAssets();
  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);

  const [apiKeyInput, setApiKeyInput] = useState(geminiConfig.apiKey);
  const [modelInput, setModelInput] = useState<GeminiModelId>(geminiConfig.model);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleBrandFile = (file: File | undefined, kind: 'logo' | 'banner') => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomBrandAsset(kind, reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTestAndSave = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      updateGeminiConfig({ apiKey: '', model: modelInput, connected: false });
      setStatusMsg('Lokale Schnitt-Engine aktiv (ohne API-Key nutzbar).');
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
      setStatusMsg(`Verbunden mit ${modelInput} über Gemini Interactions API (${res.latencyMs}ms).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Verbindung zu Gemini fehlgeschlagen. Lokale Engine bleibt aktiv.'
      );
      updateGeminiConfig({ apiKey: trimmed, model: modelInput, connected: false });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ type: 'spring', stiffness: 400, damping: 32 }}
        className="liquid-glass-elevated rounded-[14px] w-full max-w-md max-h-[88dvh] overflow-y-auto p-5 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[8px] bg-white/[0.06] border border-white/[0.14] flex items-center justify-center shrink-0">
              <ApertureIcon className="w-4 h-4 text-[#EDEDED]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] font-semibold text-[#EDEDED] truncate">
                Engine, Modelle &amp; Branding
              </h2>
              <p className="font-mono text-[10.5px] text-[#888888] truncate">
                Vela Core v2 + Cloud Schnitt-Engine · FFmpeg 4K
              </p>
            </div>
          </div>
          <button
            onClick={() => setOpen(false)}
            aria-label="Close Settings"
            className="w-8 h-8 rounded-[8px] vercel-btn-secondary flex items-center justify-center text-[#A1A1A1] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Gemini API Key (BYOK Free Tier) */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11.5px] font-medium text-[#EDEDED] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#EDEDED]" />
              <span>Gemini API-Schlüssel (Kostenlos)</span>
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-[10.5px] text-[#A1A1A1] hover:text-white inline-flex items-center gap-1"
            >
              <span>AI Studio Key holen</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <input
            type="password"
            value={apiKeyInput}
            onChange={(e) => setApiKeyInput(e.target.value)}
            placeholder="AIza..."
            className="w-full rounded-[8px] bg-black border border-white/[0.14] focus:border-white/45 px-3 py-2 text-[12px] text-white outline-none font-mono"
          />
          <p className="text-[10.5px] text-[#888888] leading-relaxed">
            Dein Schlüssel bleibt ausschließlich lokal in deinem Browser. Im kostenlosen Google AI Studio Free Tier kann Google Eingaben zur Modellverbesserung verwenden.
          </p>
        </div>

        <div className="space-y-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
            Gemini Multimodal Modell
          </label>
          <div className="space-y-1">
            {GEMINI_MODELS.map((m) => (
              <button
                key={m.id}
                onClick={() => setModelInput(m.id)}
                className={`w-full rounded-[8px] px-3 py-2 border flex items-center justify-between text-left transition ${
                  modelInput === m.id
                    ? 'bg-white/[0.09] border-white text-white'
                    : 'bg-[#0A0A0A] border-white/[0.08] text-[#A1A1A1] hover:border-white/20'
                }`}
              >
                <span className="text-[12px] font-medium text-[#EDEDED]">{m.label}</span>
                <span className="font-mono text-[10px] text-[#888888]">{m.badge}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Custom Vela Logo & Banner Slot */}
        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
              Vela Brand Assets (Logo &amp; Banner)
            </span>
            {(logoUrl || bannerUrl) && (
              <button
                type="button"
                onClick={() => {
                  setCustomBrandAsset('logo', null);
                  setCustomBrandAsset('banner', null);
                }}
                className="text-[10.5px] text-[#888888] hover:text-white inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
          <input
            ref={logoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleBrandFile(e.target.files?.[0], 'logo')}
          />
          <input
            ref={bannerInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleBrandFile(e.target.files?.[0], 'banner')}
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => logoInputRef.current?.click()}
              className="vercel-btn-secondary rounded-[8px] h-9 px-2.5 text-[11.5px] flex items-center justify-center gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{logoUrl ? 'Logo ändern' : 'Eigenes Logo'}</span>
            </button>
            <button
              type="button"
              onClick={() => bannerInputRef.current?.click()}
              className="vercel-btn-secondary rounded-[8px] h-9 px-2.5 text-[11.5px] flex items-center justify-center gap-1.5"
            >
              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
              <span>{bannerUrl ? 'Banner ändern' : 'Eigenes Banner'}</span>
            </button>
          </div>
        </div>

        {/* Vercel Deployment Environment Keys Guide */}
        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 space-y-2">
          <div className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
            Vercel → Settings → Environment Variables
          </div>
          <div className="space-y-1 font-mono text-[10.5px] text-[#A1A1A1]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-white">STRIPE_SECRET_KEY</span>
              <span>Stripe Abo-Checkouts</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white">BREVO_API_KEY / RESEND_API_KEY</span>
              <span>Gratis E-Mail-Codes (OTP)</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-white">VITE_LEGAL_NAME / ADDRESS</span>
              <span>Öffentliches Impressum</span>
            </div>
          </div>
        </div>

        {/* Desktop Tactile Cursor Preference */}
        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] px-3 py-2.5 flex items-center justify-between gap-3">
          <div>
            <div className="text-[12px] font-medium text-[#EDEDED]">Tactile Cursor Ring</div>
            <div className="text-[10.5px] text-[#888888]">Subtiler Desktop-Fokusring</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={cursorLensEnabled}
            onClick={() => setCursorLensEnabled(!cursorLensEnabled)}
            className={`w-10 h-5 rounded-full p-0.5 transition shrink-0 ${
              cursorLensEnabled ? 'bg-white' : 'bg-white/15'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full transition-transform ${
                cursorLensEnabled ? 'translate-x-5 bg-black' : 'translate-x-0 bg-white/70'
              }`}
            />
          </button>
        </div>

        {statusMsg && (
          <div className="rounded-[8px] bg-white/[0.06] border border-white/20 px-3 py-2 text-[11px] text-[#EDEDED] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-[8px] bg-white/[0.05] border border-white/25 px-3 py-2 text-[11px] text-[#EDEDED]">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            onClick={() => setOpen(false)}
            className="vercel-btn-secondary rounded-[8px] px-3.5 h-9 text-[12px]"
          >
            Schließen
          </button>
          <button
            onClick={handleTestAndSave}
            disabled={testing}
            className="rounded-[8px] px-4 h-9 studio-btn-primary text-[12px] font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>{apiKeyInput.trim() ? 'Testen & Verbinden' : 'Lokale Engine nutzen'}</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
