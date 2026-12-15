import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { CheckCircle2, Cpu, ExternalLink, KeyRound, Loader2, X } from 'lucide-react';
import { STUDIO_MODELS, StudioEngineModelId } from '../billing/plans';
import { testGeminiConnection } from '../engine/geminiBridge';
import { resolveApiBase } from '../services/cloudSyncService';
import { useEditorStore } from '../store/useEditorStore';
import { ApertureIcon } from './ui/StudioIcons';

export const ApiSettingsModal: React.FC = () => {
  const isOpen = useEditorStore((s) => s.isApiModalOpen);
  const setOpen = useEditorStore((s) => s.setApiModalOpen);
  const geminiConfig = useEditorStore((s) => s.geminiConfig);
  const updateGeminiConfig = useEditorStore((s) => s.updateGeminiConfig);
  const selectedEngineModel = useEditorStore((s) => s.selectedEngineModel);
  const setSelectedEngineModel = useEditorStore((s) => s.setSelectedEngineModel);

  const [groqKeyInput, setGroqKeyInput] = useState(geminiConfig.groqApiKey || '');
  const [hfTokenInput, setHfTokenInput] = useState(geminiConfig.hfToken || '');
  const [geminiKeyInput, setGeminiKeyInput] = useState(geminiConfig.apiKey || '');
  const [engineChoice, setEngineChoice] = useState<StudioEngineModelId>(selectedEngineModel);
  const [serverGroqConfigured, setServerGroqConfigured] = useState<boolean | null>(null);
  const [serverHfConfigured, setServerHfConfigured] = useState<boolean | null>(null);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEngineChoice(selectedEngineModel);
    fetch(`${resolveApiBase()}/api/ai-edit`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { configured?: boolean } | null) => {
        setServerGroqConfigured(Boolean(d?.configured));
      })
      .catch(() => setServerGroqConfigured(false));
    fetch(`${resolveApiBase()}/api/broll`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { hfConfigured?: boolean } | null) => {
        setServerHfConfigured(Boolean(d?.hfConfigured));
      })
      .catch(() => setServerHfConfigured(false));
  }, [isOpen, selectedEngineModel]);

  if (!isOpen) return null;

  const handleSaveAndTest = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const trimmedGroq = groqKeyInput.trim();
    const trimmedHf = hfTokenInput.trim();
    const trimmedGemini = geminiKeyInput.trim();

    if (engineChoice === 'local-dsp') {
      updateGeminiConfig({
        apiKey: trimmedGemini,
        groqApiKey: trimmedGroq,
        hfToken: trimmedHf,
        connected: false,
      });
      setSelectedEngineModel('local-dsp');
      setStatusMsg('Lokale Audio-DSP Analyse aktiv (100 % offline, kein API-Key nötig).');
      return;
    }

    if (engineChoice === 'vela-v5-onnx') {
      updateGeminiConfig({
        apiKey: trimmedGemini,
        groqApiKey: trimmedGroq,
        hfToken: trimmedHf,
        connected: Boolean(trimmedGroq || serverGroqConfigured),
      });
      setSelectedEngineModel('vela-v5-onnx');
      if (trimmedGroq || serverGroqConfigured) {
        setStatusMsg(
          'Vela AI v5 (myriaaa/vela-ai-v5 ONNX + Groq Whisper) aktiviert.'
        );
      } else {
        setErrorMsg(
          'Hinweis: Für myriaaa/vela-ai-v5 wird ein GROQ_API_KEY für die echte Whisper-Transkription benötigt (oben/unten eintragen oder auf Vercel setzen).'
        );
      }
      return;
    }

    if (engineChoice === 'groq-cloud') {
      setTesting(true);
      try {
        updateGeminiConfig({
          apiKey: trimmedGemini,
          groqApiKey: trimmedGroq,
          hfToken: trimmedHf,
          connected: Boolean(trimmedGroq || serverGroqConfigured),
        });
        setSelectedEngineModel('groq-cloud');
        if (trimmedGroq || serverGroqConfigured) {
          setStatusMsg(
            trimmedGroq
              ? 'Groq-Key lokal im Browser gespeichert (/api/ai-edit aktiv).'
              : 'Server-GROQ_API_KEY auf Vercel erkannt (/api/ai-edit einsatzbereit).'
          );
        } else {
          setErrorMsg(
            'Kein GROQ_API_KEY erkannt. Trage deinen kostenlosen Groq-Key oben ein oder wähle „Lokale Audio-DSP“.'
          );
        }
      } finally {
        setTesting(false);
      }
      return;
    }

    // gemini-byok
    if (!trimmedGemini) {
      setErrorMsg('Bitte einen Google Gemini API-Key eingeben oder auf „Lokale Audio-DSP“ wechseln.');
      return;
    }
    setTesting(true);
    try {
      const res = await testGeminiConnection(trimmedGemini, geminiConfig.model);
      updateGeminiConfig({
        apiKey: trimmedGemini,
        groqApiKey: trimmedGroq,
        hfToken: trimmedHf,
        connected: true,
        lastLatencyMs: res.latencyMs,
      });
      setSelectedEngineModel('gemini-byok');
      setStatusMsg(`Google Gemini verbunden (${res.latencyMs}ms).`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Gemini-Verbindung fehlgeschlagen. Prüfe den Key oder nutze Groq / Lokale DSP.'
      );
      updateGeminiConfig({ apiKey: trimmedGemini, groqApiKey: trimmedGroq, connected: false });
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
                KI-Provider &amp; API-Schlüssel
              </h2>
              <p className="font-mono text-[10.5px] text-[#888888] truncate">
                lib/ai-engine.ts · Groq · Gemini · Lokal DSP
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

        {/* Provider Selector */}
        <div className="space-y-1.5">
          <label className="font-mono text-[10px] uppercase tracking-wider text-[#888888]">
            Aktiver Schnitt-Provider
          </label>
          <div className="space-y-1.5">
            {STUDIO_MODELS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setEngineChoice(m.id)}
                className={`w-full rounded-[9px] px-3 py-2.5 border flex items-start justify-between gap-2 text-left transition ${
                  engineChoice === m.id
                    ? 'bg-white/[0.09] border-white text-white'
                    : 'bg-[#0A0A0A] border-white/[0.08] text-[#A1A1A1] hover:border-white/20'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[12.5px] font-medium text-[#EDEDED]">{m.label}</div>
                  <div className="text-[11px] text-[#888888] mt-0.5 leading-snug">
                    {m.description.de}
                  </div>
                </div>
                <span className="font-mono text-[10px] text-[#888888] shrink-0">
                  {m.badge.de}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Groq API Key Input / Server Status */}
        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11.5px] font-medium text-[#EDEDED] flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#EDEDED]" />
              <span>Groq API Key (/api/ai-edit · Whisper + Llama)</span>
            </label>
            <a
              href="https://console.groq.com/keys"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-[10px] text-[#A1A1A1] hover:text-white inline-flex items-center gap-1 shrink-0"
            >
              <span>Groq Console</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="font-mono text-[10.5px] text-[#888888]">
            Server-Status:{' '}
            {serverGroqConfigured === null ? (
              'Prüfe…'
            ) : serverGroqConfigured ? (
              <span className="text-emerald-300">GROQ_API_KEY auf Server konfiguriert ✓</span>
            ) : (
              <span className="text-[#A1A1A1]">Kein Server-Key gesetzt (BYOK unten möglich)</span>
            )}
          </div>
          <input
            type="password"
            value={groqKeyInput}
            onChange={(e) => setGroqKeyInput(e.target.value)}
            placeholder="gsk_... (optional, falls nicht in Vercel gesetzt)"
            className="w-full rounded-[8px] bg-black border border-white/[0.14] focus:border-white/45 px-3 py-2 text-[12px] text-white outline-none font-mono"
          />
        </div>

        {/* Hugging Face Token Input (/api/broll Flux-Schnell) */}
        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11.5px] font-medium text-[#EDEDED] flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-[#EDEDED]" />
              <span>Hugging Face Token (/api/broll · Flux-Schnell)</span>
            </label>
            <a
              href="https://huggingface.co/myriaaa/vela-ai-v5"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-[10px] text-[#A1A1A1] hover:text-white inline-flex items-center gap-1 shrink-0"
            >
              <span>myriaaa/vela-ai-v5</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="font-mono text-[10.5px] text-[#888888]">
            B-Roll Status:{' '}
            {serverHfConfigured === null ? (
              'Prüfe…'
            ) : serverHfConfigured ? (
              <span className="text-emerald-300">HF_TOKEN auf Server konfiguriert ✓ (Flux-Schnell)</span>
            ) : (
              <span className="text-[#A1A1A1]">Kein Server HF_TOKEN · nutzt Wikimedia Stock-Fallback</span>
            )}
          </div>
          <input
            type="password"
            value={hfTokenInput}
            onChange={(e) => setHfTokenInput(e.target.value)}
            placeholder="hf_... (optional für Flux-Schnell Bildgenerierung)"
            className="w-full rounded-[8px] bg-black border border-white/[0.14] focus:border-white/45 px-3 py-2 text-[12px] text-white outline-none font-mono"
          />
        </div>

        {/* Optional Gemini API Key Input */}
        <div className="rounded-[10px] bg-[#0A0A0A] border border-white/[0.10] p-3 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[11.5px] font-medium text-[#EDEDED] flex items-center gap-1.5">
              <KeyRound className="w-3.5 h-3.5 text-[#EDEDED]" />
              <span>Google Gemini API-Schlüssel (Optional BYOK)</span>
            </label>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="font-mono text-[10px] text-[#A1A1A1] hover:text-white inline-flex items-center gap-1"
            >
              <span>AI Studio</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <input
            type="password"
            value={geminiKeyInput}
            onChange={(e) => setGeminiKeyInput(e.target.value)}
            placeholder="AIza... (bleibt lokal im Browser)"
            className="w-full rounded-[8px] bg-black border border-white/[0.14] focus:border-white/45 px-3 py-2 text-[12px] text-white outline-none font-mono"
          />
        </div>

        {statusMsg && (
          <div className="rounded-[8px] bg-white/[0.06] border border-white/20 px-3 py-2 text-[11.5px] text-[#EDEDED] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{statusMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-[8px] bg-rose-500/15 border border-rose-400/35 px-3 py-2 text-[11.5px] text-rose-200">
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
            onClick={handleSaveAndTest}
            disabled={testing}
            className="rounded-[8px] px-4 h-9 studio-btn-primary text-[12px] font-semibold flex items-center gap-1.5 transition disabled:opacity-50"
          >
            {testing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            <span>Speichern &amp; aktivieren</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
