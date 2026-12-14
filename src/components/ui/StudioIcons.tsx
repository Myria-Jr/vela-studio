import React from 'react';

interface IconProps {
  className?: string;
  inverted?: boolean;
}

export const VelaLogo: React.FC<IconProps> = ({ className = 'w-4 h-4', inverted = false }) => (
  <svg
    viewBox="0 0 100 100"
    fill="none"
    className={className}
    aria-hidden="true"
  >
    <path
      d="M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z"
      fill={inverted ? '#E4E4E7' : '#171717'}
      stroke={inverted ? '#3F3F46' : '#B0B0B0'}
      strokeWidth={inverted ? '2.8' : '2.4'}
      strokeLinejoin="round"
    />
    <path
      d="M43.5 22 H85 L64.8 57 Q49.5 41 43.5 22 Z"
      fill={inverted ? '#09090B' : '#F5F5F5'}
    />
  </svg>
);

export const GoogleMarkIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="currentColor"
      d="M21.35 11.1H12v3.7h5.35c-.45 2.3-2.4 3.85-5.35 3.85A6.65 6.65 0 1 1 16.4 7.3l2.7-2.6A10.45 10.45 0 1 0 12 22.45c5.8 0 9.85-4.1 9.85-9.85 0-.55-.05-1.05-.15-1.5Z"
    />
  </svg>
);

export const ApertureIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.2" />
    <line x1="14.31" y1="8" x2="20.05" y2="17.94" />
    <line x1="9.69" y1="8" x2="21.17" y2="8" />
    <line x1="7.38" y1="12" x2="13.12" y2="2.06" />
    <line x1="9.69" y1="16" x2="3.95" y2="6.06" />
    <line x1="14.31" y1="16" x2="2.83" y2="16" />
    <line x1="16.62" y1="12" x2="10.88" y2="21.94" />
  </svg>
);

export const FrameMatchIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3.2" y="4.5" width="11.5" height="9.2" rx="2" />
    <rect x="9.3" y="10.3" width="11.5" height="9.2" rx="2" />
    <path d="M6.2 7.5H8.2M15.8 16.5H17.8" />
  </svg>
);

export const FilmstripIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
    <line x1="7.2" y1="4.5" x2="7.2" y2="19.5" />
    <line x1="16.8" y1="4.5" x2="16.8" y2="19.5" />
    <line x1="3" y1="9.5" x2="7.2" y2="9.5" />
    <line x1="3" y1="14.5" x2="7.2" y2="14.5" />
    <line x1="16.8" y1="9.5" x2="21" y2="9.5" />
    <line x1="16.8" y1="14.5" x2="21" y2="14.5" />
  </svg>
);

export const WaveformIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.5"
    strokeLinecap="round"
    className={className}
    aria-hidden="true"
  >
    <line x1="4" y1="10" x2="4" y2="14" />
    <line x1="8" y1="7" x2="8" y2="17" />
    <line x1="12" y1="4" x2="12" y2="20" />
    <line x1="16" y1="8" x2="16" y2="16" />
    <line x1="20" y1="10.5" x2="20" y2="13.5" />
  </svg>
);

export const RazorBladeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M5 18L16.5 4.5L19.5 7.5L8 21H5V18Z" />
    <line x1="12" y1="3" x2="12" y2="21" strokeDasharray="2 2.5" opacity="0.55" />
  </svg>
);

export const GradingWheelIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8.8" />
    <circle cx="12" cy="12" r="2.2" />
    <line x1="12" y1="3.2" x2="12" y2="9.8" />
    <line x1="19.6" y1="16.4" x2="13.9" y2="13.1" />
    <line x1="4.4" y1="16.4" x2="10.1" y2="13.1" />
  </svg>
);

export const SlateIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.4"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <rect x="3" y="8" width="18" height="12" rx="2" />
    <path d="M3 8L5.5 4L20.5 6.8L19.8 8" />
    <line x1="8.5" y1="4.6" x2="10.5" y2="8" />
    <line x1="14" y1="5.6" x2="16" y2="8" />
  </svg>
);
