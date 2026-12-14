import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Captions, Film, Image as ImageIcon, Layers, Sliders, Volume2 } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { GridCrosshair } from '../ui/BrandMark';

interface RefractedNode {
  id: string;
  code: string;
  color: string;
  glow: string;
  icon: React.FC<{ className?: string }>;
  titleKey:
    | 'capCutTitle'
    | 'capOverlayTitle'
    | 'capSubTitle'
    | 'capAudioTitle'
    | 'capMatchTitle'
    | 'capRenderTitle';
  descKey:
    | 'capCutDesc'
    | 'capOverlayDesc'
    | 'capSubDesc'
    | 'capAudioDesc'
    | 'capMatchDesc'
    | 'capRenderDesc';
  presetPrompt: string;
  mode: 'prompt' | 'style-dna' | 'export';
}

const CAPABILITY_NODES: RefractedNode[] = [
  {
    id: 'autocut',
    code: '01 · DSP CUT',
    color: '#0070F3',
    glow: 'rgba(0, 112, 243, 0.28)',
    icon: Sliders,
    titleKey: 'capCutTitle',
    descKey: 'capCutDesc',
    presetPrompt:
      'Schneide alle Sprechpausen und kurzen Versprecher sauber mit Atem-Polster heraus und setze einen starken Cold-Open Hook an den Anfang.',
    mode: 'prompt',
  },
  {
    id: 'overlays',
    code: '02 · OVERLAYS',
    color: '#00DFD8',
    glow: 'rgba(0, 223, 216, 0.26)',
    icon: ImageIcon,
    titleKey: 'capOverlayTitle',
    descKey: 'capOverlayDesc',
    presetPrompt:
      'Platziere alle hochgeladenen Bilder an inhaltlich passenden Stellen im Gesagten mit sanftem Pop-In und Ken-Burns-Bewegung.',
    mode: 'prompt',
  },
  {
    id: 'subtitles',
    code: '03 · LIBASS SUBS',
    color: '#7928CA',
    glow: 'rgba(121, 40, 202, 0.28)',
    icon: Captions,
    titleKey: 'capSubTitle',
    descKey: 'capSubDesc',
    presetPrompt:
      'Erzeuge wortgenaue TikTok-Untertitel mit aktiver Wort-Hervorhebung passend zu jedem Satz.',
    mode: 'prompt',
  },
  {
    id: 'audio',
    code: '04 · SIDECHAIN',
    color: '#FF0080',
    glow: 'rgba(255, 0, 128, 0.25)',
    icon: Volume2,
    titleKey: 'capAudioTitle',
    descKey: 'capAudioDesc',
    presetPrompt:
      'Hebe meine Stimme mit Clarity-EQ hervor, lege die Musik leise darunter (-16 dB) und aktiviere automatisches Ducking.',
    mode: 'prompt',
  },
  {
    id: 'match',
    code: '05 · MATCH CUT',
    color: '#FF4D4D',
    glow: 'rgba(255, 77, 77, 0.25)',
    icon: Layers,
    titleKey: 'capMatchTitle',
    descKey: 'capMatchDesc',
    presetPrompt: '',
    mode: 'style-dna',
  },
  {
    id: 'ffmpeg',
    code: '06 · FFMPEG 4K',
    color: '#F5A623',
    glow: 'rgba(245, 166, 35, 0.25)',
    icon: Film,
    titleKey: 'capRenderTitle',
    descKey: 'capRenderDesc',
    presetPrompt: '',
    mode: 'export',
  },
];

export const InteractiveVercelPrism: React.FC = () => {
  const { t } = useI18n();
  const [activated, setActivated] = useState(false);

  const tryDemoInstantly = useEditorStore((s) => s.tryDemoInstantly);
  const setAiSubMode = useEditorStore((s) => s.setAiSubMode);
  const setExportModalOpen = useEditorStore((s) => s.setExportModalOpen);
  const runCutBridge = useEditorStore((s) => s.runCutBridge);

  const handleLaunchNode = (node: RefractedNode) => {
    tryDemoInstantly();
    if (node.mode === 'style-dna') {
      setAiSubMode('style-dna');
      return;
    }
    if (node.mode === 'export') {
      setExportModalOpen(true);
      return;
    }
    setAiSubMode('prompt');
    if (node.presetPrompt) {
      setTimeout(() => {
        runCutBridge(node.presetPrompt);
      }, 150);
    }
  };

  return (
    <section
      id="workflows"
      className="border-t border-white/[0.08] relative bg-black overflow-hidden"
    >
      <GridCrosshair className="hidden sm:block absolute -top-[7px] left-1/2 -translate-x-1/2" />

      {/* Center Interactive Prism Chamber */}
      <div className="relative px-4 sm:px-10 py-14 sm:py-16 flex flex-col items-center justify-center">
        {/* Background monochrome grid + optional refracted spectral glow */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-500"
          style={{
            opacity: activated ? 1 : 0.25,
            background: activated
              ? 'radial-gradient(ellipse 65% 55% at 50% 42%, rgba(0,112,243,0.16), rgba(121,40,202,0.14) 36%, rgba(255,0,128,0.10) 62%, transparent 82%)'
              : 'radial-gradient(ellipse 45% 45% at 50% 45%, rgba(255,255,255,0.06), transparent 72%)',
          }}
        />

        {/* Incoming White Light Beam into Center Triangle */}
        <div
          aria-hidden="true"
          className="w-px h-10 mb-2 transition-all duration-500"
          style={{
            background: activated
              ? 'linear-gradient(180deg, rgba(255,255,255,0) 0%, #FFFFFF 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.35) 100%)',
          }}
        />

        {/* Clickable Central Vela Split-Triangle Prism */}
        <button
          type="button"
          onClick={() => setActivated((v) => !v)}
          aria-pressed={activated}
          aria-label={activated ? t('prismReset') : t('prismHintClosed')}
          className="group relative flex flex-col items-center focus:outline-none z-10 cursor-pointer"
        >
          <div className="relative w-32 h-32 sm:w-36 sm:h-36 flex items-center justify-center">
            {/* Ambient ring */}
            <div
              className="absolute inset-1 rounded-full transition-all duration-500 blur-2xl"
              style={{
                background: activated
                  ? 'conic-gradient(from 180deg, #0070F3, #00DFD8, #7928CA, #FF0080, #FF4D4D, #F5A623, #0070F3)'
                  : 'rgba(255, 255, 255, 0.08)',
                opacity: activated ? 0.55 : 0.35,
              }}
            />

            {/* Architectural outer reticle */}
            <div
              className={`relative w-28 h-28 sm:w-32 sm:h-32 rounded-[22px] bg-[#050505] border flex items-center justify-center transition-all duration-300 group-hover:scale-[1.03] active:scale-[0.98] ${
                activated
                  ? 'border-white/40 shadow-[0_0_50px_-10px_rgba(255,255,255,0.35)]'
                  : 'border-white/[0.18] group-hover:border-white/40'
              }`}
            >
              {/* New Vela Split-Triangle Vector Prism */}
              <svg viewBox="0 0 100 100" fill="none" className="w-20 h-20 sm:w-24 sm:h-24">
                <defs>
                  <linearGradient id="velaPrismBeam" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#0070F3" />
                    <stop offset="28%" stopColor="#00DFD8" />
                    <stop offset="56%" stopColor="#7928CA" />
                    <stop offset="82%" stopColor="#FF0080" />
                    <stop offset="100%" stopColor="#F5A623" />
                  </linearGradient>
                </defs>
                {/* Left obsidian blade */}
                <path
                  d="M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z"
                  fill={activated ? '#101012' : '#171717'}
                  stroke={activated ? 'url(#velaPrismBeam)' : '#B0B0B0'}
                  strokeWidth={activated ? '2.8' : '2.2'}
                  strokeLinejoin="round"
                />
                {/* Right illuminated wedge */}
                <path
                  d="M43.5 22 H85 L64.8 57 Q49.5 41 43.5 22 Z"
                  fill={activated ? 'url(#velaPrismBeam)' : '#F5F5F5'}
                />
              </svg>
            </div>
          </div>

          <span
            className={`mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border font-mono text-[11px] transition-all ${
              activated
                ? 'bg-white text-black border-white font-semibold'
                : 'bg-[#0A0A0A] text-[#EDEDED] border-white/[0.16] group-hover:border-white/40'
            }`}
          >
            <span
              className="w-2 h-2 rounded-full transition-colors"
              style={{ backgroundColor: activated ? '#0070F3' : '#EDEDED' }}
            />
            <span>{activated ? t('prismHintOpen') : t('prismHintClosed')}</span>
          </span>
        </button>

        {/* Outgoing 6-Ray Spectral Light Rail Matrix (illuminated when clicked) */}
        <AnimatePresence>
          {activated && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="w-full overflow-hidden mt-8"
            >
              {/* Multi-spectrum SVG light fan connecting prism apex to grid */}
              <div className="hidden md:block w-full h-12 relative -mb-px" aria-hidden="true">
                <svg viewBox="0 0 1200 60" preserveAspectRatio="none" className="w-full h-full">
                  {CAPABILITY_NODES.map((node, idx) => {
                    const targetX = 100 + idx * 200;
                    return (
                      <motion.path
                        key={node.id}
                        d={`M 600 0 C 600 32, ${targetX} 26, ${targetX} 60`}
                        fill="none"
                        stroke={node.color}
                        strokeWidth="1.6"
                        strokeOpacity="0.85"
                        strokeDasharray="720"
                        initial={{ strokeDashoffset: 720, opacity: 0 }}
                        animate={{ strokeDashoffset: 0, opacity: 0.9 }}
                        transition={{ duration: 0.45, delay: idx * 0.04 }}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* 6 Interactive Refracted Capability Modules */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border border-white/[0.10] rounded-[12px] overflow-hidden bg-black/90 divide-y sm:divide-y-0 sm:grid-flow-row">
                {CAPABILITY_NODES.map((node, idx) => {
                  const Icon = node.icon;
                  return (
                    <motion.button
                      key={node.id}
                      type="button"
                      onClick={() => handleLaunchNode(node)}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 + idx * 0.04, duration: 0.3 }}
                      style={{
                        boxShadow: `inset 0 2px 0 0 ${node.color}`,
                      }}
                      className="text-left p-5 sm:p-6 border-b border-r border-white/[0.08] hover:bg-white/[0.04] transition group flex flex-col justify-between gap-4 relative"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="font-mono text-[10.5px] font-semibold tracking-wider"
                            style={{ color: node.color }}
                          >
                            {node.code}
                          </span>
                          <div
                            className="w-8 h-8 rounded-[8px] flex items-center justify-center border border-white/[0.12] bg-[#0A0A0A]"
                            style={{ boxShadow: `0 0 20px -4px ${node.glow}` }}
                          >
                            <Icon className="w-4 h-4 text-white" />
                          </div>
                        </div>
                        <h3 className="text-[16px] font-semibold text-white tracking-[-0.02em]">
                          {t(node.titleKey)}
                        </h3>
                        <p className="text-[12.5px] text-[#888888] leading-relaxed">
                          {t(node.descKey)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 font-mono text-[11px] text-[#EDEDED] group-hover:translate-x-0.5 transition-transform">
                        <span>{t('prismStartWorkflow')}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" style={{ color: node.color }} />
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
};
