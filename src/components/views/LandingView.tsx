import React, { useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Code2, Cpu, Paperclip, Play, User, UserCheck } from 'lucide-react';
import { STUDIO_MODELS, StudioEngineModelId } from '../../billing/plans';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { GridCrosshair, useCustomBrandAssets, VelaBrandLogo } from '../ui/BrandMark';
import { LanguageToggle } from '../ui/LanguageToggle';
import { InteractiveVercelPrism } from './InteractiveVercelPrism';
import { PricingSection } from './PricingSection';

export const LandingView: React.FC = () => {
  const { lang, t } = useI18n();
  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);
  const addChatAttachments = useEditorStore((s) => s.addChatAttachments);
  const setRoute = useEditorStore((s) => s.setRoute);
  const setAuthMode = useEditorStore((s) => s.setAuthMode);
  const setLegalModalOpen = useEditorStore((s) => s.setLegalModalOpen);
  const setSelectedEngineModel = useEditorStore((s) => s.setSelectedEngineModel);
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

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const isSignedIn = Boolean(currentUser && !currentUser.isGuest && currentUser.emailVerified);

  return (
    <div className="bg-black text-[#EDEDED] w-full h-full min-h-0 overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Top Bar — Clean OpenAI × Vercel × Stripe Monochrome Header */}
      <header className="sticky top-0 z-30 w-full h-16 px-3 sm:px-8 backdrop-blur-md bg-black/85 border-b border-white/[0.08] shrink-0">
        <div className="max-w-[1200px] h-full mx-auto flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-6 shrink-0">
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              <div className="w-8 h-8 rounded-[7px] bg-black border border-white/[0.14] flex items-center justify-center shrink-0 overflow-hidden">
                <VelaBrandLogo className="w-5 h-5" />
              </div>
              <span className="text-[15.5px] font-semibold tracking-[-0.025em] text-white whitespace-nowrap shrink-0">
                Vela
              </span>
              <span className="hidden sm:inline-flex font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full border border-white/[0.14] text-[#888888]">
                Open Beta
              </span>
            </div>

            <nav className="hidden md:flex items-center gap-5 text-[13px] text-[#888888]">
              <button onClick={() => scrollToSection('workflows')} className="hover:text-white transition">
                {t('navWorkflows')}
              </button>
              <button onClick={() => scrollToSection('models')} className="hover:text-white transition">
                {t('navModels')}
              </button>
              <button onClick={() => scrollToSection('pricing')} className="hover:text-white transition">
                {t('navPricing')}
              </button>
            </nav>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <LanguageToggle />

            {isSignedIn ? (
              <>
                <button
                  onClick={() => setRoute('hub')}
                  className="vercel-btn-secondary rounded-full px-2.5 sm:px-3.5 h-8 text-[11.5px] sm:text-[12.5px] font-medium flex items-center gap-1.5 whitespace-nowrap"
                >
                  <UserCheck className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
                  <span className="hidden sm:inline">{t('navLibrary')}</span>
                </button>
                <button
                  onClick={() => setRoute('account')}
                  title={t('navAccount')}
                  className="hidden sm:inline-flex vercel-btn-secondary rounded-full px-3 h-8 text-[12px] font-medium items-center gap-1.5 whitespace-nowrap"
                >
                  <User className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
                  <span>{t('navAccount')}</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => openAuth('signin')}
                className="vercel-btn-secondary rounded-full px-2.5 sm:px-3.5 h-8 text-[11.5px] sm:text-[12.5px] font-medium whitespace-nowrap"
              >
                {t('navLogin')}
              </button>
            )}

            <button
              onClick={tryDemoInstantly}
              className="studio-btn-primary rounded-full px-3 sm:px-4 h-8 text-[11.5px] sm:text-[12.5px] font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <span className="sm:hidden">Editor</span>
              <span className="hidden sm:inline">{t('navOpenStudio')}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          </div>
        </div>
      </header>

      {/* Architectural 1200px Structural Grid */}
      <main className="flex-1 w-full">
        <div className="max-w-[1200px] mx-auto border-x border-white/[0.08] relative">
          {/* Calm Honest Hero */}
          <section className="relative px-4 sm:px-10 pt-11 pb-8 sm:pt-14 sm:pb-10 text-center overflow-hidden">
            <div className="absolute inset-0 vercel-grid-bg pointer-events-none" />
            <GridCrosshair className="hidden sm:block absolute -top-[7px] -left-[7px]" />
            <GridCrosshair className="hidden sm:block absolute -top-[7px] -right-[7px]" />
            <GridCrosshair className="hidden sm:block absolute -bottom-[7px] -left-[7px]" />
            <GridCrosshair className="hidden sm:block absolute -bottom-[7px] -right-[7px]" />

            <div className="relative z-10 max-w-3xl mx-auto flex flex-col items-center">
              <motion.h1
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35 }}
                className="text-3xl sm:text-5xl lg:text-[56px] font-semibold tracking-[-0.045em] text-white leading-[1.04]"
              >
                {t('heroTitle')}
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.06, duration: 0.35 }}
                className="mt-4 text-[14.5px] sm:text-[16.5px] text-[#888888] max-w-2xl leading-[1.6]"
              >
                {t('heroSubtitle')}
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
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1, duration: 0.35 }}
                className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto"
              >
                <button
                  onClick={tryDemoInstantly}
                  className="studio-btn-primary rounded-full px-6 min-h-[44px] text-[13.5px] font-semibold flex items-center justify-center gap-2 whitespace-nowrap shadow-[0_12px_32px_-10px_rgba(255,255,255,0.45)]"
                >
                  <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                  <span>{t('heroPrimaryCta')}</span>
                </button>

                <button
                  onClick={() => quickUploadRef.current?.click()}
                  className="vercel-btn-secondary rounded-full px-6 min-h-[44px] text-[13.5px] font-medium flex items-center justify-center gap-2 whitespace-nowrap"
                >
                  <Paperclip className="w-3.5 h-3.5 text-[#A1A1A1] shrink-0" />
                  <span>{t('heroUploadCta')}</span>
                </button>
              </motion.div>
            </div>
          </section>

          {/* Still-Until-Pointer-Move Interactive Liquid Glass Triangle */}
          <InteractiveVercelPrism />

          {/* Compact Vercel × Stripe × OpenAI Modular Engine Table */}
          <section id="models" className="border-t border-white/[0.08] bg-black px-6 sm:px-10 py-14 space-y-7">
            <div className="max-w-2xl space-y-2.5">
              <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#888888]">
                {t('modelsTag')}
              </div>
              <h2 className="text-2xl sm:text-4xl font-semibold text-white tracking-[-0.03em]">
                {t('modelsTitle')}
              </h2>
              <p className="text-[14px] sm:text-[15px] text-[#888888] leading-relaxed">
                {t('modelsSubtitle')}
              </p>
            </div>

            <div className="rounded-[12px] border border-white/[0.10] bg-[#060607] divide-y divide-white/[0.07] overflow-hidden">
              {STUDIO_MODELS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedEngineModel(m.id as StudioEngineModelId);
                    tryDemoInstantly();
                  }}
                  className="w-full px-5 py-4 text-left hover:bg-white/[0.03] transition grid grid-cols-1 md:grid-cols-[240px_minmax(0,1fr)_170px_96px] items-center gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span className="text-[14px] font-semibold text-white tracking-[-0.015em]">
                      {m.label}
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border border-white/[0.14] text-[#A1A1A1] bg-white/[0.04]">
                      {m.badge[lang]}
                    </span>
                  </div>

                  <p className="text-[12.5px] text-[#888888] leading-snug">
                    {m.description[lang]}
                  </p>

                  <div className="flex items-center gap-4 text-[10.5px] font-mono text-[#888888]">
                    <div className="space-y-1">
                      <span>{t('speedLabel')}</span>
                      <div className="h-[3px] w-14 rounded-full bg-white/[0.10] overflow-hidden">
                        <div
                          className="h-full bg-white rounded-full"
                          style={{ width: `${(m.speedRating / 5) * 100}%` }}
                        />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span>{t('precisionLabel')}</span>
                      <div className="h-[3px] w-14 rounded-full bg-white/[0.10] overflow-hidden">
                        <div
                          className="h-full bg-white rounded-full"
                          style={{ width: `${(m.qualityRating / 5) * 100}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex md:justify-end">
                    <span className="font-mono text-[11px] text-[#EDEDED] inline-flex items-center gap-1">
                      <span>{lang === 'de' ? 'Starten' : 'Launch'}</span>
                      <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </button>
              ))}

              {/* Pluggable Custom AI Row (ONNX / Transformers.js / Self-hosted) */}
              <div className="px-5 py-3.5 bg-[#040405] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]">
                <div className="flex items-center gap-2.5 text-[#A1A1A1]">
                  <Code2 className="w-4 h-4 text-white shrink-0" />
                  <span>
                    <strong className="text-white font-mono">lib/ai-engine.ts</strong> —{' '}
                    {lang === 'de'
                      ? 'Saubere Schnittstelle für eigene Modelle (z. B. ONNX / Transformers.js oder eigener Server-Endpoint) via registerAiProvider().'
                      : 'Clean interface for custom self-trained models (ONNX / Transformers.js or custom endpoint) via registerAiProvider().'}
                  </span>
                </div>
                <span className="font-mono text-[10px] uppercase tracking-wider px-2 py-0.5 rounded border border-white/[0.12] text-[#888888] self-start sm:self-auto shrink-0 inline-flex items-center gap-1">
                  <Cpu className="w-3 h-3" />
                  <span>analyzeAndPlanCuts()</span>
                </span>
              </div>
            </div>
          </section>

          {/* Acrylic Hardware Timeline Banner Showcase */}
          <section className="border-t border-white/[0.08] bg-[#030303] grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-5 p-6 sm:p-10 flex flex-col justify-center space-y-3 border-b lg:border-b-0 lg:border-r border-white/[0.08]">
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-[#888888]">
                {t('bannerTag')}
              </span>
              <h2 className="text-xl sm:text-2xl font-semibold text-white tracking-[-0.03em] leading-snug">
                {t('bannerTitle')}
              </h2>
              <p className="text-[13.5px] text-[#888888] leading-relaxed">{t('bannerDesc')}</p>
            </div>

            <div className="lg:col-span-7 bg-[#060606] relative overflow-hidden">
              <img
                src={bannerUrl}
                alt="Vela Timeline Architecture"
                className="w-full h-64 sm:h-80 lg:h-[340px] object-cover opacity-95"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/25 pointer-events-none"
              />
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 font-mono text-[10px] text-[#EDEDED]">
                <span className="px-2.5 py-1 rounded bg-black/80 border border-white/15">
                  {lang === 'de' ? 'FFmpeg.wasm Lokal · 1080p MP4' : 'FFmpeg.wasm Local · 1080p MP4'}
                </span>
                <span className="px-2.5 py-1 rounded bg-black/80 border border-white/15 tabular-timecode">
                  lib/ai-engine.ts · /api/ai-edit
                </span>
              </div>
            </div>
          </section>

          {/* 3-Stage Honest Architecture Strip */}
          <section
            id="engine"
            className="border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-white/[0.08] bg-black"
          >
            <div className="p-6 sm:p-8 space-y-2.5">
              <div className="font-mono text-[11px] text-[#888888]">{t('stageOneTag')}</div>
              <h3 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                {t('stageOneTitle')}
              </h3>
              <p className="text-[13px] text-[#888888] leading-relaxed">{t('stageOneDesc')}</p>
            </div>

            <div className="p-6 sm:p-8 space-y-2.5">
              <div className="font-mono text-[11px] text-[#888888]">{t('stageTwoTag')}</div>
              <h3 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                {t('stageTwoTitle')}
              </h3>
              <p className="text-[13px] text-[#888888] leading-relaxed">{t('stageTwoDesc')}</p>
            </div>

            <div className="p-6 sm:p-8 space-y-2.5">
              <div className="font-mono text-[11px] text-[#888888]">{t('stageThreeTag')}</div>
              <h3 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                {t('stageThreeTitle')}
              </h3>
              <p className="text-[13px] text-[#888888] leading-relaxed">{t('stageThreeDesc')}</p>
            </div>
          </section>

          {/* Honest 2-Plan Open Beta + Pro Waitlist */}
          <PricingSection />

          {/* Bottom CTA Strip */}
          <section className="border-t border-white/[0.08] px-6 sm:px-10 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-[#050505]">
            <div className="space-y-1">
              <h3 className="text-[18px] font-semibold text-white tracking-[-0.02em]">
                {lang === 'de' ? 'Direkt im Browser testen.' : 'Try directly in your browser.'}
              </h3>
              <p className="text-[13px] text-[#888888]">
                {lang === 'de'
                  ? 'Komplett kostenlos in der Open Beta — deine Videos bleiben lokal auf deinem Gerät.'
                  : '100% free during Open Beta — your footage never leaves your device unless you opt into cloud analysis.'}
              </p>
            </div>
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                onClick={() => openAuth('signin')}
                className="vercel-btn-secondary rounded-full px-4 h-10 text-[13px] font-medium whitespace-nowrap"
              >
                {t('navLogin')}
              </button>
              <button
                onClick={tryDemoInstantly}
                className="studio-btn-primary rounded-full px-5 h-10 text-[13px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <VelaBrandLogo className="w-3.5 h-3.5" inverted />
                <span>{t('navOpenStudio')}</span>
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Honest Status + Legal Footer */}
      <footer className="border-t border-white/[0.08] px-4 sm:px-8 py-5 bg-black text-[12px] text-[#666666] shrink-0">
        <div className="max-w-[1200px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <VelaBrandLogo className="w-4 h-4" />
            <span className="text-[#A1A1A1] font-medium">Vela Studio</span>
            <span>· Open Beta ({new Date().getFullYear()})</span>
          </div>

          <div className="flex items-center gap-4 text-[11.5px] text-[#888888]">
            <button onClick={() => setLegalModalOpen(true)} className="hover:text-white transition">
              {t('imprint')}
            </button>
            <button onClick={() => setLegalModalOpen(true)} className="hover:text-white transition">
              {t('privacy')}
            </button>
            <button onClick={() => setLegalModalOpen(true)} className="hover:text-white transition">
              {t('terms')}
            </button>
            <button onClick={() => setLegalModalOpen(true)} className="hover:text-white transition">
              {t('withdrawal')}
            </button>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] text-[#888888]">
            <span className="w-2 h-2 rounded-full bg-emerald-400" />
            <span>{t('statusReady')}</span>
          </div>
        </div>
      </footer>
    </div>
  );
};
