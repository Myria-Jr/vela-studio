export interface StudioTonalTokens {
  primary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  outline: string;
  glowA: string;
  glowB: string;
}

/**
 * Pure Vercel Geist neutral monochrome tokens (0% chromatic saturation)
 * so the entire UI stays razor-sharp black/white/neutral gray regardless of video content.
 */
export function deriveMaterialYouTokens(_colors?: string[]): StudioTonalTokens {
  return {
    primary: '#EDEDED',
    primaryContainer: 'rgba(255, 255, 255, 0.08)',
    onPrimaryContainer: '#FFFFFF',
    outline: 'rgba(255, 255, 255, 0.18)',
    glowA: 'rgba(255, 255, 255, 0.06)',
    glowB: 'rgba(255, 255, 255, 0.03)',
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
