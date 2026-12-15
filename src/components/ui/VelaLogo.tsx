import React, { useId } from 'react';

export interface VelaLogoProps {
  className?: string;
  animated?: boolean;
  showAura?: boolean;
  inverted?: boolean;
}

/**
 * High-resolution sculptural Vela brand emblem:
 * - Left wing: multi-layered oceanic liquid water with depth gradients, refractive caustics,
 *   meniscus inner glow, razor-sharp top-left specular highlight & GPU-friendly shimmer.
 * - Right wing: crisp translucent crystal prism catching specular light.
 */
export const VelaLogo: React.FC<VelaLogoProps> = ({
  className = 'w-6 h-6',
  animated = true,
  showAura = false,
  inverted = false,
}) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const waterGradId = `vela-water-${uid}`;
  const causticGradId = `vela-caustic-${uid}`;
  const depthShadowId = `vela-depth-${uid}`;
  const prismGradId = `vela-prism-${uid}`;
  const waterClipId = `vela-clip-water-${uid}`;

  return (
    <span className={`relative inline-flex items-center justify-center shrink-0 ${className}`}>
      {showAura && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-3 rounded-full bg-sky-500/20 blur-xl opacity-75"
        />
      )}
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="w-full h-full overflow-visible drop-shadow-[0_4px_14px_rgba(14,165,233,0.22)]"
        aria-hidden="true"
      >
        <defs>
          {/* Deep Oceanic -> Crystal Sky Water Gradient */}
          <linearGradient id={waterGradId} x1="16%" y1="18%" x2="72%" y2="88%">
            <stop offset="0%" stopColor={inverted ? '#38BDF8' : '#7DD3FC'} />
            <stop offset="28%" stopColor="#0EA5E9" />
            <stop offset="68%" stopColor="#0369A1" />
            <stop offset="100%" stopColor="#021526" />
          </linearGradient>

          {/* Caustic Light Refraction Ribbon */}
          <linearGradient id={causticGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(224,242,254,0.85)" />
            <stop offset="45%" stopColor="rgba(56,189,248,0.45)" />
            <stop offset="100%" stopColor="rgba(2,132,199,0)" />
          </linearGradient>

          {/* Soft Inner Water Depth Shadow */}
          <radialGradient id={depthShadowId} cx="35%" cy="32%" r="72%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="55%" stopColor="rgba(14,165,233,0.05)" />
            <stop offset="100%" stopColor="rgba(1,12,24,0.62)" />
          </radialGradient>

          {/* Right Crystal Glass Prism Gradient */}
          <linearGradient id={prismGradId} x1="38%" y1="16%" x2="88%" y2="62%">
            <stop offset="0%" stopColor={inverted ? '#0F172A' : '#FFFFFF'} />
            <stop offset="58%" stopColor={inverted ? '#1E293B' : '#E2E8F0'} />
            <stop offset="100%" stopColor={inverted ? '#0284C7' : '#BAE6FD'} />
          </linearGradient>

          <clipPath id={waterClipId}>
            <path d="M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z" />
          </clipPath>
        </defs>

        {/* LEFT WING: Realistic Layered Water Body */}
        <g clipPath={`url(#${waterClipId})`}>
          {/* Base Deep Liquid Fill */}
          <path
            d="M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z"
            fill={`url(#${waterGradId})`}
          />

          {/* Volumetric Inner Lighting */}
          <path
            d="M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z"
            fill={`url(#${depthShadowId})`}
          />

          {/* Flowing Caustic Filaments */}
          <g className={animated ? 'vela-water-caustics' : ''}>
            <path
              d="M14 34 Q31 28 45 45 T64 66"
              stroke={`url(#${causticGradId})`}
              strokeWidth="4.2"
              strokeLinecap="round"
              fill="none"
              style={{ mixBlendMode: 'screen' }}
            />
            <path
              d="M18 46 Q34 40 48 56 T60 76"
              stroke="rgba(224,242,254,0.48)"
              strokeWidth="2.4"
              strokeLinecap="round"
              fill="none"
              style={{ mixBlendMode: 'screen' }}
            />
            <ellipse
              cx="32"
              cy="33"
              rx="10"
              ry="4.2"
              transform="rotate(-18 32 33)"
              fill="rgba(255,255,255,0.22)"
              className={animated ? 'vela-water-shimmer' : ''}
            />
          </g>

          {/* Inner Meniscus Glow along Inner Curve */}
          <path
            d="M38.5 22 Q45.5 44 62.2 61.5"
            stroke="rgba(186,230,253,0.72)"
            strokeWidth="2.1"
            strokeLinecap="round"
            fill="none"
          />

          {/* Razor Specular Rim Top-Left */}
          <path
            d="M16 23.2 H37.8"
            stroke="rgba(255,255,255,0.88)"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M16 23.2 L49.5 81"
            stroke="rgba(125,211,252,0.52)"
            strokeWidth="1.3"
            strokeLinecap="round"
          />
        </g>

        {/* Crisp Specular Hairline Border on Water Wing */}
        <path
          d="M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z"
          stroke={inverted ? 'rgba(56,189,248,0.65)' : 'rgba(186,230,253,0.75)'}
          strokeWidth="1.35"
          strokeLinejoin="round"
          fill="none"
        />

        {/* RIGHT WING: Crystal Glass Prism */}
        <path
          d="M43.5 22 H85 L64.8 57 Q49.5 41 43.5 22 Z"
          fill={`url(#${prismGradId})`}
          stroke={inverted ? 'rgba(56,189,248,0.45)' : 'rgba(255,255,255,0.92)'}
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <path
          d="M45 23.2 H82.5"
          stroke={inverted ? 'rgba(186,230,253,0.5)' : 'rgba(255,255,255,0.96)'}
          strokeWidth="1.3"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
};

export default VelaLogo;
