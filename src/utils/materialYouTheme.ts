export interface StudioTonalTokens {
  primary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  outline: string;
  glowA: string;
  glowB: string;
}

function parseHexToRgb(hex: string): [number, number, number] | null {
  const clean = hex.trim().replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function parseRgbaOrHex(input: string): [number, number, number] {
  if (input.startsWith('#')) {
    return parseHexToRgb(input) || [216, 212, 204];
  }
  const m = input.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (m) {
    return [Number(m[1]), Number(m[2]), Number(m[3])];
  }
  return [216, 212, 204];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}

/**
 * Derives restrained monochrome & warm stone-gray studio tokens
 * clamped strictly to 0%–8% saturation so UI chrome never introduces AI-blue/purple tints.
 */
export function deriveMaterialYouTokens(colors: string[]): StudioTonalTokens {
  const primaryRgb = parseRgbaOrHex(colors[0] || '#d6d3cd');
  const secondaryRgb = parseRgbaOrHex(colors[1] || '#a8a5a0');

  const [, s1] = rgbToHsl(primaryRgb[0], primaryRgb[1], primaryRgb[2]);
  const [, s2] = rgbToHsl(secondaryRgb[0], secondaryRgb[1], secondaryRgb[2]);

  // Fixed warm stone-neutral hue (38deg) with ultra-low saturation for Apple/Leica hardware consistency
  const sat1 = Math.max(0, Math.min(8, Math.round(s1 * 0.14) || 5));
  const sat2 = Math.max(0, Math.min(6, Math.round(s2 * 0.12) || 3));

  return {
    primary: `hsl(38, ${sat1}%, 82%)`,
    primaryContainer: 'rgba(255, 255, 255, 0.12)',
    onPrimaryContainer: '#F5F5F7',
    outline: 'rgba(255, 255, 255, 0.16)',
    glowA: `hsla(38, ${sat1}%, 72%, 0.10)`,
    glowB: `hsla(38, ${sat2}%, 58%, 0.07)`,
  };
}

export function applyMaterialYouTheme(colors: string[]) {
  const tokens = deriveMaterialYouTokens(colors);
  const root = document.documentElement;
  root.style.setProperty('--m3-primary', tokens.primary);
  root.style.setProperty('--m3-primary-container', tokens.primaryContainer);
  root.style.setProperty('--m3-on-primary-container', tokens.onPrimaryContainer);
  root.style.setProperty('--m3-outline', tokens.outline);
  root.style.setProperty('--m3-glow-a', tokens.glowA);
  root.style.setProperty('--m3-glow-b', tokens.glowB);
}
