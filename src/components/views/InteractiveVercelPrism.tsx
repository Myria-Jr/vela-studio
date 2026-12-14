import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Captions, Film, Image as ImageIcon, Layers, Sliders, Volume2 } from 'lucide-react';
import { useI18n } from '../../i18n/useI18n';
import { useEditorStore } from '../../store/useEditorStore';
import { GridCrosshair } from '../ui/BrandMark';
import { LiquidVelaPrism } from '../ui/LiquidVelaPrism';

interface RefractedNode {
  id: string;
  num: string;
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
    num: '01',
    color: '#0070F3',
    glow: 'rgba(0, 112, 243, 0.24)',
    icon: Sliders,
    titleKey: 'capCutTitle',
    descKey: 'capCutDesc',
    presetPrompt:
      'Schneide alle Sprechpausen und kurzen Versprecher sauber mit Atem-Polster heraus und setze einen starken Einstieg.',
    mode: 'prompt',
  },
  {
    id: 'overlays',
    num: '02',
    color: '#00DFD8',
    glow: 'rgba(0, 223, 216, 0.22)',
    icon: ImageIcon,
    titleKey: 'capOverlayTitle',
    descKey: 'capOverlayDesc',
    presetPrompt:
      'Platziere alle hochgeladenen Bilder an inhaltlich passenden Stellen im Gesagten mit weichem Pop-In und Ken-Burns-Bewegung.',
    mode: 'prompt',
  },
  {
    id: 'subtitles',
    num: '03',
    color: '#7928CA',
    glow: 'rgba(121, 40, 202, 0.24)',
    icon: Captions,
    titleKey: 'capSubTitle',
    descKey: 'capSubDesc',
    presetPrompt:
      'Erzeuge wortgenaue Untertitel mit aktiver Wort-Hervorhebung passend zu jedem Satz.',
    mode: 'prompt',
  },
  {
    id: 'audio',
    num: '04',
    color: '#FF0080',
    glow: 'rgba(255, 0, 128, 0.22)',
    icon: Volume2,
    titleKey: 'capAudioTitle',
    descKey: 'capAudioDesc',
    presetPrompt:
      'Hebe meine Stimme klar hervor, lege die Musik dezent darunter (-16 dB) und senke sie beim Sprechen weich ab.',
    mode: 'prompt',
  },
  {
    id: 'match',
    num: '05',
    color: '#FF4D4D',
    glow: 'rgba(255, 77, 77, 0.22)',
    icon: Layers,
    titleKey: 'capMatchTitle',
    descKey: 'capMatchDesc',
    presetPrompt: '',
    mode: 'style-dna',
  },
  {
    id: 'ffmpeg',
    num: '06',
    color: '#F5A623',
    glow: 'rgba(245, 166, 35, 0.22)',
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

      {/* Borderless Floating Liquid-Water Vela Split Triangle (Zero surrounding square, zero hint text pills) */}
      <div className="relative px-4 sm:px-10 py-8 sm:py-12 flex flex-col items-center justify-center">
        {/* Ambient radial mist */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none transition-opacity duration-700"
          style={{
            opacity: activated ? 1 : 0.35,
            background: activated
              ? 'radial-gradient(ellipse 64% 58% at 50% 48%, rgba(0,112,243,0.16), rgba(121,40,202,0.13) 38%, rgba(255,0,128,0.09) 62%, transparent 82%)'
              : 'radial-gradient(ellipse 46% 46% at 50% 48%, rgba(255,255,255,0.055), transparent 72%)',
          }}
        />

        {/* Delicate vertical hairline beam into apex */}
        <div
          aria-hidden="true"
          className="w-px h-8 mb-1 transition-all duration-500"
          style={{
            background: activated
              ? 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.9) 100%)'
              : 'linear-gradient(180deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.28) 100%)',
          }}
        />

        <button
          type="button"
          onClick={() => setActivated((v) => !v)}
          aria-pressed={activated}
          aria-label={activated ? t('prismReset') : t('navWorkflows')}
          data-testid="vela-interactive-prism"
          className="group relative flex items-center justify-center focus:outline-none z-10 cursor-pointer"
        >
          {/* Floating ambient prism aura without any square frame */}
          <div
            aria-hidden="true"
            className="absolute inset-2 rounded-full blur-3xl transition-all duration-500 pointer-events-none"
            style={{
              background: activated
                ? 'conic-gradient(from 180deg, #0070F3, #00DFD8, #7928CA, #FF0080, #FF4D4D, #F5A623, #0070F3)'
                : 'radial-gradient(circle, rgba(255,255,255,0.12), transparent 70%)',
              opacity: activated ? 0.58 : 0.42,
            }}
          />

          <div className="relative transition-transform duration-300 ease-out group-hover:scale-[1.03] active:scale-[0.98]">
            <LiquidVelaPrism
              activated={activated}
              sizeClass="w-36 h-36 sm:w-44 sm:h-44"
            />
          </div>
        </button>

        {/* Spectrum Refraction Rays (visible only when activated) */}
        <AnimatePresence>
          {activated && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[1040px] mt-4 relative overflow-hidden"
            >
              <svg
                viewBox="0 0 1000 54"
                preserveAspectRatio="none"
                className="w-full h-11 sm:h-14 hidden md:block"
                aria-hidden="true"
              >
                {[
                  { x2: 83, c: '#0070F3' },
                  { x2: 250, c: '#00DFD8' },
                  { x2: 416, c: '#7928CA' },
                  { x2: 583, c: '#FF0080' },
                  { x2: 750, c: '#FF4D4D' },
                  { x2: 916, c: '#F5A623' },
                ].map((ray, i) => (
                  <motion.path
                    key={ray.c}
                    d={`M 500 0 C 500 28, ${ray.x2} 22, ${ray.x2} 54`}
                    fill="none"
                    stroke={ray.c}
                    strokeWidth="1.4"
                    strokeOpacity="0.82"
                    strokeDasharray="720"
                    initial={{ strokeDashoffset: 720, opacity: 0 }}
                    animate={{ strokeDashoffset: 0, opacity: 0.85 }}
                    transition={{ duration: 0.45, delay: i * 0.03 }}
                  />
                ))}
              </svg>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Interactive 6-Capability Architectural Grid */}
      <AnimatePresence>
        {activated && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 divide-y md:divide-y-0 md:gap-px bg-white/[0.07]"
          >
            {CAPABILITY_NODES.map((node, idx) => {
              const Icon = node.icon;
              return (
                <motion.button
                  key={node.id}
                  type="button"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.04 * idx, duration: 0.26 }}
                  onClick={() => handleLaunchNode(node)}
                  className="group relative bg-[#040405] hover:bg-[#0A0A0D] p-6 sm:p-7 text-left flex flex-col justify-between gap-4 transition-colors overflow-hidden"
                >
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-0 h-[1.5px] opacity-75 group-hover:opacity-100 transition-opacity"
                    style={{
                      background: `linear-gradient(90deg, ${node.color}, transparent 85%)`,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -top-12 -left-12 w-36 h-36 rounded-full blur-2xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
                    style={{ background: node.glow }}
                  />

                  <div className="relative z-10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="font-mono text-[10.5px] font-medium tracking-[0.12em]"
                        style={{ color: node.color }}
                      >
                        {node.num}
                      </span>
                      <div className="w-8 h-8 rounded-[8px] bg-white/[0.04] border border-white/[0.09] flex items-center justify-center text-[#EDEDED]">
                        <Icon className="w-4 h-4" />
                      </div>
                    </div>

                    <h3 className="text-[15.5px] font-semibold text-white tracking-[-0.02em]">
                      {t(node.titleKey)}
                    </h3>
                    <p className="text-[12.5px] text-[#888888] leading-relaxed">
                      {t(node.descKey)}
                    </p>
                  </div>

                  <div className="relative z-10 flex items-center gap-1.5 text-[12px] font-medium text-[#A1A1A1] group-hover:text-white transition-colors pt-1">
                    <span>{t('prismStartWorkflow')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </div>
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
