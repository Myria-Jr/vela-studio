/**
 * Shared overlay geometry + animation curves.
 * Used by BOTH the live canvas preview (compositor.ts) and the FFmpeg compiler
 * so that the preview matches the rendered MP4.
 */
import type { OverlayAnimIn, OverlayAnimOut, OverlayLayout } from './cutPlan.types';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const DEFAULT_ANIM_DURATION = 0.35;

/** Target box for an overlay of size (srcW × srcH) inside a frame (W × H). */
export function overlayBox(layout: OverlayLayout, W: number, H: number, srcW: number, srcH: number): Box {
  const aspect = Math.max(0.05, srcW / Math.max(1, srcH));
  const portrait = H > W;
  const margin = Math.round(Math.min(W, H) * 0.045);

  if (layout === 'fullscreen') {
    return { x: 0, y: 0, w: W, h: H };
  }

  let maxW: number;
  let maxH: number;
  if (layout === 'badge-top-right') {
    maxW = W * (portrait ? 0.24 : 0.14);
    maxH = H * (portrait ? 0.08 : 0.10);
  } else if (layout === 'banner-top') {
    maxW = W * (portrait ? 0.86 : 0.62);
    maxH = H * (portrait ? 0.14 : 0.15);
  } else if (layout === 'center-card') {
    maxW = W * (portrait ? 0.82 : 0.6);
    maxH = H * (portrait ? 0.44 : 0.62);
  } else if (layout === 'pip-bottom') {
    maxW = W * (portrait ? 0.7 : 0.42);
    maxH = H * (portrait ? 0.3 : 0.38);
  } else {
    maxW = W * (portrait ? 0.46 : 0.32);
    maxH = H * (portrait ? 0.26 : 0.36);
  }

  let w = maxW;
  let h = w / aspect;
  if (h > maxH) {
    h = maxH;
    w = h * aspect;
  }
  // Even pixel sizes keep yuv420p encoders happy
  w = Math.max(2, Math.round(w / 2) * 2);
  h = Math.max(2, Math.round(h / 2) * 2);

  let x: number;
  let y: number;
  switch (layout) {
    case 'badge-top-right':
      x = W - w - margin;
      y = margin + Math.round(H * (portrait ? 0.04 : 0.02));
      break;
    case 'banner-top':
      x = Math.round((W - w) / 2);
      y = margin + Math.round(H * (portrait ? 0.08 : 0.04));
      break;
    case 'pip-top-left':
      x = margin;
      y = margin + Math.round(H * (portrait ? 0.07 : 0.02));
      break;
    case 'pip-top-right':
      x = W - w - margin;
      y = margin + Math.round(H * (portrait ? 0.07 : 0.02));
      break;
    case 'pip-bottom':
      // Sits above the caption band (captions live around 75–82 % height)
      x = Math.round((W - w) / 2);
      y = Math.round(H * 0.68 - h);
      break;
    case 'center-card':
    default:
      x = Math.round((W - w) / 2);
      y = Math.round((H - h) / 2 - H * 0.04);
      break;
  }
  return { x: Math.round(x), y: Math.round(y), w, h };
}

export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

export interface OverlayAnimState {
  alpha: number;
  dx: number; // fraction of frame width
  dy: number; // fraction of frame height
  scale: number;
}

/**
 * Animation state at `local` seconds into an overlay of length `dur`.
 * Mirrors the FFmpeg expressions in timelineToFfmpeg.ts.
 */
export function overlayAnimState(
  animIn: OverlayAnimIn,
  animOut: OverlayAnimOut,
  local: number,
  dur: number,
  animDur = DEFAULT_ANIM_DURATION,
  kenBurns = false
): OverlayAnimState {
  const d = Math.min(animDur, dur / 2.5);
  const pIn = d > 0 ? Math.max(0, Math.min(1, local / d)) : 1;
  const pOut = d > 0 ? Math.max(0, Math.min(1, (dur - local) / d)) : 1;
  const eIn = easeOutCubic(pIn);
  const eOut = easeOutCubic(pOut);

  let alpha = 1;
  let dx = 0;
  let dy = 0;
  let scale = 1;

  if (animIn !== 'none') alpha *= pIn;
  if (animOut !== 'none') alpha *= pOut;

  if (animIn === 'slide-up') dy += (1 - eIn) * 0.12;
  if (animIn === 'slide-left') dx += (1 - eIn) * 0.12;
  if (animIn === 'zoom-in') scale *= 0.86 + 0.14 * eIn;
  if (animIn === 'pop') scale *= 0.7 + 0.3 * eIn;

  if (animOut === 'slide-down') dy += (1 - eOut) * 0.12;
  if (animOut === 'zoom-out') scale *= 0.86 + 0.14 * eOut;

  if (kenBurns) {
    scale *= 1 + 0.08 * Math.max(0, Math.min(1, local / Math.max(0.01, dur)));
  }

  return { alpha: Math.max(0, Math.min(1, alpha)), dx, dy, scale };
}
