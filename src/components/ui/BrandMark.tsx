import React, { useEffect, useState } from 'react';
import { VelaLogo } from './StudioIcons';

const CUSTOM_LOGO_KEY = 'vela_custom_brand_logo_v2';
const CUSTOM_BANNER_KEY = 'vela_custom_brand_banner_v2';
const BRAND_EVENT = 'vela:brand-updated';

export const DEFAULT_LOGO_IMAGE_URL = './vela-logo.webp';
export const DEFAULT_BANNER_URL = './vela-banner.webp';

export function getCustomBrandAssets(): {
  logoUrl: string | null;
  bannerUrl: string;
  hasCustomBanner: boolean;
} {
  if (typeof window === 'undefined') {
    return { logoUrl: null, bannerUrl: DEFAULT_BANNER_URL, hasCustomBanner: false };
  }
  try {
    const customBanner = localStorage.getItem(CUSTOM_BANNER_KEY);
    return {
      logoUrl: localStorage.getItem(CUSTOM_LOGO_KEY),
      bannerUrl: customBanner || DEFAULT_BANNER_URL,
      hasCustomBanner: Boolean(customBanner),
    };
  } catch {
    return { logoUrl: null, bannerUrl: DEFAULT_BANNER_URL, hasCustomBanner: false };
  }
}

export function setCustomBrandAsset(kind: 'logo' | 'banner', dataUrl: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    const key = kind === 'logo' ? CUSTOM_LOGO_KEY : CUSTOM_BANNER_KEY;
    if (dataUrl) localStorage.setItem(key, dataUrl);
    else localStorage.removeItem(key);
    window.dispatchEvent(new Event(BRAND_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function useCustomBrandAssets() {
  const [assets, setAssets] = useState(getCustomBrandAssets);

  useEffect(() => {
    const sync = () => setAssets(getCustomBrandAssets());
    window.addEventListener(BRAND_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(BRAND_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return assets;
}

interface VelaBrandLogoProps {
  className?: string;
  imgClassName?: string;
  inverted?: boolean;
}

export const VelaBrandLogo: React.FC<VelaBrandLogoProps> = ({
  className = 'w-4 h-4',
  imgClassName = 'w-full h-full object-contain',
  inverted = false,
}) => {
  const { logoUrl } = useCustomBrandAssets();
  if (logoUrl) {
    return <img src={logoUrl} alt="Vela" className={imgClassName} />;
  }
  return <VelaLogo className={className} inverted={inverted} />;
};

/** Architectural `+` crosshair marker used at grid intersections on vercel.com. */
export const GridCrosshair: React.FC<{ className?: string }> = ({ className = '' }) => (
  <svg
    viewBox="0 0 15 15"
    fill="none"
    aria-hidden="true"
    className={`w-3.5 h-3.5 text-white/30 pointer-events-none select-none ${className}`}
  >
    <path d="M7.5 0V15M0 7.5H15" stroke="currentColor" strokeWidth="1" />
  </svg>
);
