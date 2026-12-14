import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Captions,
  Cpu,
  Image as ImageIcon,
  Paperclip,
  Play,
  UserCheck,
  Volume2,
} from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { GridCrosshair, useCustomBrandAssets, VelaBrandLogo } from '../ui/BrandMark';
import { ApertureIcon, FrameMatchIcon } from '../ui/StudioIcons';

export const LandingView: React.FC = () => {
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const setRoute = useEditorStore((s) => s.setRoute);
  const setAuthMode = useEditorStore((s) => s.setAuthMode);
  const currentUser = useEditorStore((s) => s.currentUser);
  const { bannerUrl } = useCustomBrandAssets();

  const quickUploadRef = useRef<HTMLInputElement>(null);

  const openAuth = (mode: 'signin' | 'signup') => {
    setAuthMode(mode);
    setRoute('auth');
  };

  const handleDirectUploadAndOpen = async (files: FileList | null) => {
    if (!files?.length) return;
    await addChatAttachments(files);
    tryDemoInstantly();
  };

  return (
    <div className="bg-black text-[#EDEDED] w-full h-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Sticky Minimal Vercel Geist Top Navigation */}
      <header className="sticky top-0 z-30 w-full h-16 px-4 sm:px-8 backdrop-blur-md bg-black/80 border-b border-white/[0.08] shrink-0">
        <div className="max-w-[1200px] h-full mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-[7px] bg-[#0A0A0A] border border-white/[0.16] flex items-center justify-center shrink-0 text-white overflow-hidden">
                <VelaBrandLogo className="w-4 h-4" />
              </div>
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-white truncate">
                Vela
              </span>
              <span className="hidden sm:inline text-white/20 text-[15px] font-light">/</span>
              <span className="hidden sm:inline font-mono text-[11px] text-[#888888]">
                studio
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-5 text-[13px] text-[#888888]">
              <button onClick={tryDemoInstantly} className="hover:text-white transition">
                Schnitt-Bridge
              </button>
              <button onClick={tryDemoInstantly} className="hover:text-white transition">
                FFmpeg Engine
              </button>
              <button onClick={tryDemoInstantly} className="hover:text-white transition">
                Match My Cut
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentUser && !currentUser.isGuest && currentUser.emailVerified ? (
              <button
                onClick={() => setRoute('hub')}
                className="vercel-btn-secondary rounded-full px-3.5 h-9 text-[13px] font-medium flex items-center gap-1.5 whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
                <span>Library</span>
              </button>
            ) : (
              <button
                onClick={() => openAuth('signin')}
                className="vercel-btn-secondary rounded-full px-3.5 h-9 text-[13px] font-medium whitespace-nowrap"
              >
                Log In
              </button>
            )}
            <button
              onClick={tryDemoInstantly}
              className="studio-btn-primary rounded-full px-4 h-9 text-[13px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>Open Studio</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* Architectural 1200px Structural Grid Container (vercel.com/home style) */}
      <main className="flex-1 w-full">
        <div className="max-w-[1200px] mx-auto border-x border-white/[0.08] relative">
          {/* Optional Custom Brand Banner Slot */}
          {bannerUrl && (
            <div className="w-full max-h-56 overflow-hidden border-b border-white/[0.08] bg-[#050505]">
              <img
                src={bannerUrl}
                alt="Vela Banner"
                className="w-full h-full max-h-56 object-cover"
              />
            </div>
          )}

          {/* Hero Frame with Crosshair Intersections & Architectural Grid */}
          <section className="relative px-4 sm:px-10 pt-16 pb-16 sm:pt-24 sm:pb-20 text-center overflow-hidden">
            <div className="absolute inset-0 vercel-grid-bg pointer-events-none" />
            <GridCrosshair className="hidden sm:block absolute -top-[7px] -left-[7px]" />
            <GridCrosshair className="hidden sm:block absolute -top-[7px] -right-[7px]" />
            <GridCrosshair className="hidden sm:block absolute -bottom-[7px] -left-[7px]" />
            <GridCrosshair className="hidden sm:block absolute -bottom-[7px] -right-[7px]" />

            <div className="relative z-10 max-w-3xl mx-auto flex flex-col items-center">
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#0A0A0A] border border-white/[0.14] font-mono text-[11px] text-[#A1A1A1] mb-7"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-white" />
                <span>GEMINI 4 HYDROGEN × FFMPEG ENGINE • ZERO-COST NLE</span>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.04, duration: 0.4 }}
                className="text-4xl sm:text-6xl lg:text-[64px] font-semibold tracking-[-0.045em] text-white leading-[1.03]"
              >
                Autonomous video editing infrastructure.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.08, duration: 0.4 }}
                className="mt-5 text-[15px] sm:text-[18px] text-[#888888] max-w-2xl leading-[1.6]"
              >
                Drop videos, images, and music directly into chat. Vela builds a frame-accurate cut
                plan with Gemini — animated image overlays, word-synced subtitles, and sidechain
                audio ducking — rendered in the background by FFmpeg.
              </motion.p>

              <input
                ref={quickUploadRef}
                type="file"
                multiple
                accept="video/*,image/*,audio/*"
                className="hidden"
                onChange={(e) => handleDirectUploadAndOpen(e.target.files)}
              />

              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.12, duration: 0.4 }}
                className="mt-9 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
              >
                <button
                  onClick={tryDemoInstantly}
                  className="studio-btn-primary rounded-full px-6 min-h-[46px] text-[14px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>Start Editing in Studio</span>
                </button>

                <button
                  onClick={() => quickUploadRef.current?.click()}
                  className="vercel-btn-secondary rounded-full px-6 min-h-[46px] text-[14px] font-medium flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Paperclip className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
                  <span>Upload Video, Images &amp; Music</span>
                </button>
              </motion.div>
            </div>
          </section>

          {/* 3-Stage Schnitt-Bridge Pipeline Strip (Shared 1px Hairline Dividers) */}
          <section className="border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] bg-[#030303]">
            <div className="p-6 sm:p-8 space-y-2.5">
              <div className="font-mono text-[11px] text-[#888888]">01 / CHAT UPLOAD</div>
              <h2 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                Videos, Bilder &amp; Musik im Chat
              </h2>
              <p className="text-[13px] text-[#888888] leading-relaxed">
                Hänge Rohvideos, PNG/JPG/WebP-Bilder und Songs direkt im Chat an oder füge sie per
                Drag &amp; Drop ein. Rollen werden automatisch erkannt.
              </p>
              <div className="pt-2 flex flex-wrap gap-1.5 font-mono text-[10.5px] text-[#A1A1A1]">
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.09]">
                  raw_clip.mp4
                </span>
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.09]">
                  chart_01.png
                </span>
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.09]">
                  score.mp3
                </span>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-2.5">
              <div className="font-mono text-[11px] text-[#888888]">02 / GEMINI 4 CUTPLAN</div>
              <h2 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                Multimodaler Schnittplan
              </h2>
              <p className="text-[13px] text-[#888888] leading-relaxed">
                Gemini 4 Hydrogen hört das Gesagte, entfernt Pausen mit 100 ms Polster, setzt
                Bilder an inhaltlich passende Stellen und plant den Audio-Mix.
              </p>
              <div className="pt-2 font-mono text-[10.5px] text-[#A1A1A1]">
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.09]">
                  100 % Gemini · Free Tier kompatibel
                </span>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-2.5">
              <div className="font-mono text-[11px] text-[#888888]">03 / FFMPEG BACKGROUND</div>
              <h2 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                Kostenloses FFmpeg-Rendering
              </h2>
              <p className="text-[13px] text-[#888888] leading-relaxed">
                Kompiliert Schnitte, Ken-Burns-Overlays, libass-Untertitel und Sidechain-Ducking
                direkt im Browser (WASM) oder nativ in der Windows-.exe zu H.264 MP4.
              </p>
              <div className="pt-2 font-mono text-[10.5px] text-[#A1A1A1]">
                <span className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.09]">
                  libx264 · libass · −14 LUFS
                </span>
              </div>
            </div>
          </section>

          {/* 4-Cell Vercel Bento Grid */}
          <section className="border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-2 relative">
            <GridCrosshair className="hidden md:block absolute -top-[7px] left-1/2 -translate-x-1/2" />

            <div className="p-7 sm:p-10 border-b border-white/[0.08] md:border-r space-y-3">
              <div className="w-9 h-9 rounded-[8px] bg-[#0A0A0A] border border-white/[0.14] flex items-center justify-center text-white">
                <ImageIcon className="w-4 h-4" />
              </div>
              <h3 className="text-[18px] font-semibold text-white tracking-[-0.02em]">
                Bildeinblendungen mit Animation
              </h3>
              <p className="text-[13.5px] text-[#888888] leading-relaxed">
                Hochgeladene Bilder werden an den passenden Sprechstellen als PiP-Card oder
                Vollbild mit Pop-, Slide-, Zoom- und Ken-Burns-Bewegung eingeblendet — in
                Echtzeit-Vorschau und im fertigen FFmpeg-Export.
              </p>
            </div>

            <div className="p-7 sm:p-10 border-b border-white/[0.08] space-y-3">
              <div className="w-9 h-9 rounded-[8px] bg-[#0A0A0A] border border-white/[0.14] flex items-center justify-center text-white">
                <Captions className="w-4 h-4" />
              </div>
              <h3 className="text-[18px] font-semibold text-white tracking-[-0.02em]">
                Wortgenaue Untertitel zum Gesagten
              </h3>
              <p className="text-[13.5px] text-[#888888] leading-relaxed">
                Automatische Transkription mit aktiver Wort-Hervorhebung in TikTok-, Gaming-,
                Shorts- oder Editorial-Typografie — nicht-destruktiv auf der Timeline editierbar.
              </p>
            </div>

            <div className="p-7 sm:p-10 border-b md:border-b-0 border-white/[0.08] md:border-r space-y-3">
              <div className="w-9 h-9 rounded-[8px] bg-[#0A0A0A] border border-white/[0.14] flex items-center justify-center text-white">
                <Volume2 className="w-4 h-4" />
              </div>
              <h3 className="text-[18px] font-semibold text-white tracking-[-0.02em]">
                Stimme &amp; Musik mit Sidechain-Ducking
              </h3>
              <p className="text-[13.5px] text-[#888888] leading-relaxed">
                85 Hz Hochpass, 3.2 kHz Präsenz-EQ und Kompression für klare Sprache, kombiniert
                mit automatischer Musik-Absenkung unter Sprache und −14 LUFS Normalisierung.
              </p>
            </div>

            <div className="p-7 sm:p-10 space-y-3">
              <div className="w-9 h-9 rounded-[8px] bg-[#0A0A0A] border border-white/[0.14] flex items-center justify-center text-white">
                <Cpu className="w-4 h-4" />
              </div>
              <h3 className="text-[18px] font-semibold text-white tracking-[-0.02em]">
                Match My Cut &amp; Volle Timeline-Kontrolle
              </h3>
              <p className="text-[13.5px] text-[#888888] leading-relaxed">
                Klone das exakte Schnitttempo eines Referenzvideos oder verfeinere jeden KI-Schnitt
                manuell auf der Mehrspur-Timeline mit IndexedDB Auto-Save und Undo/Redo.
              </p>
            </div>
          </section>

          {/* Bottom Vercel CTA Bar */}
          <section className="border-t border-white/[0.08] px-6 sm:px-10 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#050505]">
            <div className="space-y-1">
              <h3 className="text-[18px] font-semibold text-white tracking-[-0.02em]">
                Bereit für deinen nächsten Schnitt?
              </h3>
              <p className="text-[13px] text-[#888888]">
                Sofort im Browser starten oder mit Google / E-Mail deine Projekt-Bibliothek öffnen.
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => openAuth('signin')}
                className="vercel-btn-secondary rounded-full px-4 h-10 text-[13px] font-medium whitespace-nowrap"
              >
                Sign In
              </button>
              <button
                onClick={tryDemoInstantly}
                className="studio-btn-primary rounded-full px-5 h-10 text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <ApertureIcon className="w-3.5 h-3.5" />
                <span>Launch Vela Studio</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Minimal Vercel Status Footer */}
      <footer className="border-t border-white/[0.08] px-4 sm:px-8 py-5 bg-black text-[12px] text-[#666666] shrink-0">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <VelaBrandLogo className="w-3.5 h-3.5 text-[#EDEDED]" />
            <span className="text-[#A1A1A1] font-medium">Vela</span>
            <span>· Autonomous Video Studio</span>
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] text-[#888888]">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>Gemini 4 + FFmpeg Pipeline Ready</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
