import { DEFAULT_COLOR_GRADE } from '../constants/presets';
import {
  DEFAULT_ANIM_DURATION,
  overlayAnimState,
  overlayBox,
} from '../bridge/overlayGeometry';
import {
  AspectRatio,
  EasingType,
  HeadlineBadge,
  Keyframe,
  MediaAsset,
  ReframeSettings,
  SpeedCurve,
  TimelineClip,
  TimelineTrack,
} from '../types/editor';
import { renderProceduralDemoFrame, roundRectPath } from './demoMedia';
import { ActiveFxState, getWebGLColorPipeline } from './webglColorPipeline';

export interface ContentRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const videoElementCache = new Map<string, HTMLVideoElement>();
const imageElementCache = new Map<string, HTMLImageElement>();

export function getOrCreateImageElement(asset: MediaAsset): HTMLImageElement | null {
  const src = asset.objectUrl || asset.thumbnails[0];
  if (!src) return null;
  let el = imageElementCache.get(asset.id);
  if (!el) {
    el = new Image();
    el.decoding = 'async';
    el.src = src;
    imageElementCache.set(asset.id, el);
  }
  return el;
}

export function evictCachedMediaElement(assetId: string): void {
  const vid = videoElementCache.get(assetId);
  if (vid) {
    try {
      vid.pause();
      vid.removeAttribute('src');
      vid.load();
    } catch {
      // Ignore
    }
    videoElementCache.delete(assetId);
  }
  imageElementCache.delete(assetId);
}

export function getOrCreateVideoElement(asset: MediaAsset): HTMLVideoElement | null {
  if (!asset.objectUrl) return null;
  let el = videoElementCache.get(asset.id);
  if (!el) {
    el = document.createElement('video');
    el.src = asset.objectUrl;
    el.muted = true;
    el.playsInline = true;
    el.preload = 'auto';
    videoElementCache.set(asset.id, el);
  }
  return el;
}

export function pauseAllVideoElements() {
  for (const el of videoElementCache.values()) {
    try {
      if (!el.paused) el.pause();
      el.muted = true;
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function evaluateEasing(t: number, easing: EasingType): number {
  const clamped = Math.max(0, Math.min(1, t));
  if (easing === 'linear') return clamped;
  if (easing === 'ease-out') return 1 - Math.pow(1 - clamped, 3);
  if (easing === 'ease-in-out') {
    return clamped < 0.5 ? 4 * clamped * clamped * clamped : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
  }
  const s = 1 - clamped;
  return 1 - Math.pow(s, 3) * Math.cos(clamped * Math.PI * 1.15);
}

export function evaluateKeyframedValue(
  keyframes: Keyframe[],
  property: Keyframe['property'],
  timeOffset: number,
  defaultValue: number
): number {
  const filtered = keyframes
    .filter((k) => k.property === property)
    .sort((a, b) => a.timeOffset - b.timeOffset);
  if (filtered.length === 0) return defaultValue;
  if (timeOffset <= filtered[0].timeOffset) return filtered[0].value;
  if (timeOffset >= filtered[filtered.length - 1].timeOffset) {
    return filtered[filtered.length - 1].value;
  }
  for (let i = 0; i < filtered.length - 1; i++) {
    const a = filtered[i];
    const b = filtered[i + 1];
    if (timeOffset >= a.timeOffset && timeOffset <= b.timeOffset) {
      const span = Math.max(0.0001, b.timeOffset - a.timeOffset);
      const rawT = (timeOffset - a.timeOffset) / span;
      const easedT = evaluateEasing(rawT, b.easing);
      return a.value + (b.value - a.value) * easedT;
    }
  }
  return defaultValue;
}

export function sampleSpeedMultiplier(curve: SpeedCurve, normT: number): number {
  const pts = curve.points;
  if (!pts || pts.length === 0) return 1;
  if (normT <= pts[0].t) return pts[0].v;
  if (normT >= pts[pts.length - 1].t) return pts[pts.length - 1].v;
  for (let i = 0; i < pts.length - 1; i++) {
    if (normT >= pts[i].t && normT <= pts[i + 1].t) {
      const ratio = (normT - pts[i].t) / Math.max(0.0001, pts[i + 1].t - pts[i].t);
      return pts[i].v + (pts[i + 1].v - pts[i].v) * ratio;
    }
  }
  return 1;
}

export function mapClipTimeToSourceTime(clip: TimelineClip, localTime: number): number {
  if (typeof clip.freezeFrameAt === 'number') {
    return clip.freezeFrameAt;
  }
  const sourceSpan = Math.max(0.05, clip.sourceOut - clip.sourceIn);
  const progress = Math.max(0, Math.min(1, localTime / Math.max(0.01, clip.duration)));
  const curve = clip.speedCurve;
  if (!curve || curve.presetId === 'normal') {
    return clip.sourceIn + progress * sourceSpan;
  }
  const steps = 20;
  let totalArea = 0;
  let partialArea = 0;
  for (let i = 0; i < steps; i++) {
    const tMid = (i + 0.5) / steps;
    const speed = sampleSpeedMultiplier(curve, tMid);
    totalArea += speed;
    if (tMid <= progress) {
      partialArea += speed;
    }
  }
  const normalized = totalArea > 0 ? partialArea / totalArea : progress;
  return clip.sourceIn + normalized * sourceSpan;
}

let scratchCanvas: HTMLCanvasElement | null = null;
let rawScratchCanvas: HTMLCanvasElement | null = null;
let glowCanvas: HTMLCanvasElement | null = null;

function ensureCanvas(c: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const target = c ?? document.createElement('canvas');
  if (target.width !== w || target.height !== h) {
    target.width = w;
    target.height = h;
  }
  return target;
}

function computeMediaPlacement(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
  reframe?: ReframeSettings
): ContentRect {
  const vw = Math.max(1, srcW);
  const vh = Math.max(1, srcH);
  const fillMode = reframe?.fillMode ?? 'fit';

  if (fillMode === 'fill') {
    const scale = Math.max(boxW / vw, boxH / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    const maxPanX = Math.max(0, (dw - boxW) * 0.5);
    const maxPanY = Math.max(0, (dh - boxH) * 0.5);
    const fx = Math.max(-1, Math.min(1, reframe?.focusX ?? 0));
    const fy = Math.max(-1, Math.min(1, reframe?.focusY ?? 0));
    return {
      x: (boxW - dw) / 2 - fx * maxPanX,
      y: (boxH - dh) / 2 - fy * maxPanY,
      w: dw,
      h: dh,
    };
  }

  // Strictly contain full video inside stage bounds so 0px of any 9:16 or 16:9 edge is clipped
  const scale = Math.min(boxW / vw, boxH / vh);
  const dw = vw * scale;
  const dh = vh * scale;
  return {
    x: (boxW - dw) / 2,
    y: (boxH - dh) / 2,
    w: dw,
    h: dh,
  };
}

function syncAndDrawVideoElement(
  ctx: CanvasRenderingContext2D,
  asset: MediaAsset,
  sourceTime: number,
  w: number,
  h: number,
  isPlaying: boolean,
  speedMultiplier = 1,
  reframe?: ReframeSettings
): ContentRect {
  const vid = getOrCreateVideoElement(asset);
  if (!vid) {
    ctx.fillStyle = '#070708';
    ctx.fillRect(0, 0, w, h);
    return { x: 0, y: 0, w, h };
  }

  const clampedTime = Math.max(0, Math.min(Math.max(0.05, asset.duration - 0.02), sourceTime));
  const rate = Math.max(0.25, Math.min(4.0, speedMultiplier));
  if (Math.abs(vid.playbackRate - rate) > 0.05) {
    vid.playbackRate = rate;
  }

  if (isPlaying) {
    // Only seek across cut jumps (>0.24s drift) so native decoding stays butter-smooth
    if (Math.abs(vid.currentTime - clampedTime) > 0.24 && !vid.seeking) {
      vid.currentTime = clampedTime;
    }
    if (vid.paused && vid.readyState >= 2) {
      vid.play().catch(() => {});
    }
  } else {
    if (!vid.paused) vid.pause();
    if (Math.abs(vid.currentTime - clampedTime) > 0.04 && !vid.seeking) {
      vid.currentTime = clampedTime;
    }
  }

  const vw = vid.videoWidth || asset.width || w;
  const vh = vid.videoHeight || asset.height || h;
  const rect = computeMediaPlacement(vw, vh, w, h, reframe);

  ctx.fillStyle = '#070708';
  ctx.fillRect(0, 0, w, h);

  if (vid.readyState >= 2) {
    ctx.drawImage(vid, rect.x, rect.y, rect.w, rect.h);
  }
  return {
    x: Math.max(0, rect.x),
    y: Math.max(0, rect.y),
    w: Math.min(w, rect.w),
    h: Math.min(h, rect.h),
  };
}

function drawImageAsset(
  ctx: CanvasRenderingContext2D,
  asset: MediaAsset,
  w: number,
  h: number,
  coverBox = false
): ContentRect {
  const img = getOrCreateImageElement(asset);
  if (!img || !img.complete || img.naturalWidth === 0) {
    ctx.fillStyle = '#0A0A0A';
    ctx.fillRect(0, 0, w, h);
    return { x: 0, y: 0, w, h };
  }
  const iw = img.naturalWidth || asset.width || w;
  const ih = img.naturalHeight || asset.height || h;
  const rect = computeMediaPlacement(
    iw,
    ih,
    w,
    h,
    coverBox ? { fillMode: 'fill', focusX: 0, focusY: 0 } : undefined
  );
  if (!coverBox) {
    ctx.fillStyle = '#070708';
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(img, rect.x, rect.y, rect.w, rect.h);
  return {
    x: Math.max(0, rect.x),
    y: Math.max(0, rect.y),
    w: Math.min(w, rect.w),
    h: Math.min(h, rect.h),
  };
}

function drawAssetFrame(
  ctx: CanvasRenderingContext2D,
  asset: MediaAsset,
  sourceTime: number,
  w: number,
  h: number,
  isPlaying: boolean,
  speedMultiplier = 1,
  reframe?: ReframeSettings,
  coverBox = false
): ContentRect {
  if (asset.kind === 'image') {
    return drawImageAsset(ctx, asset, w, h, coverBox);
  }
  if (asset.sourceType === 'procedural-demo') {
    const rect = computeMediaPlacement(asset.width || w, asset.height || h, w, h, reframe);
    ctx.save();
    ctx.fillStyle = '#070708';
    ctx.fillRect(0, 0, w, h);
    ctx.translate(rect.x, rect.y);
    renderProceduralDemoFrame(ctx, asset.demoSceneId || 'keynote-raw', sourceTime, rect.w, rect.h);
    ctx.restore();
    return {
      x: Math.max(0, rect.x),
      y: Math.max(0, rect.y),
      w: Math.min(w, rect.w),
      h: Math.min(h, rect.h),
    };
  }
  return syncAndDrawVideoElement(ctx, asset, sourceTime, w, h, isPlaying, speedMultiplier, reframe);
}

/**
 * Awaits accurate frame seeking on any active uploaded <video> elements
 * for offline frame-by-frame MP4 export.
 */
export async function seekAssetsForTimestamp(
  tracks: TimelineTrack[],
  assets: MediaAsset[],
  playheadTime: number
): Promise<void> {
  const mainTrack = tracks.find((t) => t.type === 'video-main');
  const overlayTrack = tracks.find((t) => t.type === 'video-overlay');
  const candidates = [
    ...(mainTrack && !mainTrack.hidden ? mainTrack.clips : []),
    ...(overlayTrack && !overlayTrack.hidden ? overlayTrack.clips : []),
  ].filter((c) => playheadTime >= c.startTime && playheadTime < c.startTime + c.duration);

  const seeks: Array<Promise<void>> = [];
  for (const clip of candidates) {
    if (!clip.assetId) continue;
    const asset = assets.find((a) => a.id === clip.assetId);
    if (!asset || asset.sourceType === 'procedural-demo') continue;
    if (asset.kind === 'image') {
      const img = getOrCreateImageElement(asset);
      if (img && !img.complete) {
        seeks.push(img.decode().catch(() => {}));
      }
      continue;
    }
    const vid = getOrCreateVideoElement(asset);
    if (!vid) continue;
    if (!vid.paused) vid.pause();
    const target = Math.max(
      0,
      Math.min(Math.max(0.05, asset.duration - 0.02), mapClipTimeToSourceTime(clip, playheadTime - clip.startTime))
    );
    if (Math.abs(vid.currentTime - target) > 0.02) {
      seeks.push(
        new Promise<void>((resolve) => {
          const done = () => {
            vid.removeEventListener('seeked', done);
            resolve();
          };
          vid.addEventListener('seeked', done);
          vid.currentTime = target;
          setTimeout(done, 180);
        })
      );
    }
  }
  if (seeks.length > 0) {
    await Promise.all(seeks);
  }
}

export interface ComparisonOptions {
  enabled: boolean;
  mode: 'ai-edit' | 'raw-original' | 'split';
  splitPct: number; // 0..100
  holdOriginal: boolean;
}

export interface RenderFrameOptions {
  headlineBadge?: HeadlineBadge;
  reframe?: ReframeSettings;
}

export function renderTimelineFrame(
  outputCanvas: HTMLCanvasElement,
  tracks: TimelineTrack[],
  assets: MediaAsset[],
  playheadTime: number,
  aspectRatio: AspectRatio,
  comparison: ComparisonOptions,
  isPlaying = false,
  options?: RenderFrameOptions
): [string, string] {
  const w = outputCanvas.width;
  const h = outputCanvas.height;
  const outCtx = outputCanvas.getContext('2d');
  if (!outCtx) return ['rgba(214,211,205,0.16)', 'rgba(168,165,160,0.10)'];

  let activeContentRect: ContentRect = { x: 0, y: 0, w, h };

  const mainTrack = tracks.find((t) => t.type === 'video-main');
  const overlayTrack = tracks.find((t) => t.type === 'video-overlay');
  const captionTrack = tracks.find((t) => t.type === 'captions');
  const fxTrack = tracks.find((t) => t.type === 'fx');

  const mainClips = (mainTrack && !mainTrack.hidden ? mainTrack.clips : [])
    .slice()
    .sort((a, b) => a.startTime - b.startTime);

  const activeMain = mainClips.find(
    (c) => playheadTime >= c.startTime && playheadTime < c.startTime + c.duration
  );

  const wantRaw =
    comparison.holdOriginal ||
    comparison.mode === 'raw-original' ||
    (comparison.enabled && comparison.mode === 'split');

  if (wantRaw) {
    rawScratchCanvas = ensureCanvas(rawScratchCanvas, w, h);
    const rawCtx = rawScratchCanvas.getContext('2d')!;
    rawCtx.fillStyle = '#050507';
    rawCtx.fillRect(0, 0, w, h);

    // Raw original plays uncut linearly on primary asset so Before/After is genuinely raw vs AI-cut
    const primaryVideoAsset =
      assets.find((a) => a.id === activeMain?.assetId) ||
      assets.find((a) => a.kind === 'video');
    if (primaryVideoAsset) {
      const rawTime =
        comparison.mode === 'raw-original' || comparison.holdOriginal
          ? playheadTime % Math.max(0.5, primaryVideoAsset.duration)
          : activeMain
          ? mapClipTimeToSourceTime(activeMain, playheadTime - activeMain.startTime)
          : playheadTime % Math.max(0.5, primaryVideoAsset.duration);
      drawAssetFrame(rawCtx, primaryVideoAsset, rawTime, w, h, isPlaying, 1, options?.reframe);
    }

    if (comparison.holdOriginal || comparison.mode === 'raw-original') {
      outCtx.clearRect(0, 0, w, h);
      outCtx.drawImage(rawScratchCanvas, 0, 0);
      return sampleAmbientColors(outCtx, rawScratchCanvas);
    }
  }

  // Render full AI-edited composited scene
  scratchCanvas = ensureCanvas(scratchCanvas, w, h);
  const ctx = scratchCanvas.getContext('2d')!;
  ctx.fillStyle = '#050507';
  ctx.fillRect(0, 0, w, h);

  const activeFx: ActiveFxState[] = (fxTrack && !fxTrack.hidden ? fxTrack.clips : [])
    .filter((c) => playheadTime >= c.startTime && playheadTime < c.startTime + c.duration && c.fxType)
    .map((c) => ({ type: c.fxType!, intensity: c.fxIntensity ?? 0.65 }));

  const shakeIntensity = activeFx.find((f) => f.type === 'camera-shake')?.intensity ?? 0;
  const shakeX = shakeIntensity > 0 ? Math.sin(playheadTime * 27.3) * 8 * shakeIntensity : 0;
  const shakeY = shakeIntensity > 0 ? Math.cos(playheadTime * 34.1) * 6 * shakeIntensity : 0;

  if (activeMain) {
    const asset = assets.find((a) => a.id === activeMain.assetId);
    const localTime = playheadTime - activeMain.startTime;
    const sourceTime = mapClipTimeToSourceTime(activeMain, localTime);
    const normT = Math.max(0, Math.min(1, localTime / Math.max(0.01, activeMain.duration)));
    const speedMult = sampleSpeedMultiplier(activeMain.speedCurve, normT);

    const scale = evaluateKeyframedValue(activeMain.keyframes, 'scale', localTime, activeMain.transform.scale);
    const posX = evaluateKeyframedValue(activeMain.keyframes, 'x', localTime, activeMain.transform.x);
    const posY = evaluateKeyframedValue(activeMain.keyframes, 'y', localTime, activeMain.transform.y);
    const rot = evaluateKeyframedValue(activeMain.keyframes, 'rotation', localTime, activeMain.transform.rotation);
    const opacity = evaluateKeyframedValue(activeMain.keyframes, 'opacity', localTime, activeMain.transform.opacity);

    const idx = mainClips.indexOf(activeMain);
    const prevClip = idx > 0 ? mainClips[idx - 1] : null;
    const transDur = activeMain.transitionIn !== 'none' ? Math.max(0.05, activeMain.transitionDuration) : 0;
    const inTransition = transDur > 0 && localTime < transDur;
    const transP = inTransition ? localTime / transDur : 1;

    if (inTransition && prevClip && activeMain.transitionIn === 'cross-dissolve') {
      const prevAsset = assets.find((a) => a.id === prevClip.assetId);
      if (prevAsset) {
        drawAssetFrame(ctx, prevAsset, prevClip.sourceOut, w, h, false, 1);
      }
    }

    ctx.save();
    ctx.globalAlpha = opacity * (activeMain.transitionIn === 'cross-dissolve' && inTransition ? transP : 1);

    let transX = 0;
    let transScale = 1;
    if (inTransition) {
      if (activeMain.transitionIn === 'whip-pan') {
        transX = (1 - evaluateEasing(transP, 'ease-out')) * w * 0.42;
      } else if (activeMain.transitionIn === 'zoom-through') {
        transScale = 1.4 - 0.4 * evaluateEasing(transP, 'apple-spring');
      }
    }

    ctx.translate(w / 2 + posX + shakeX + transX, h / 2 + posY + shakeY);
    ctx.rotate((rot * Math.PI) / 180);
    ctx.scale(scale * transScale, scale * transScale);
    ctx.translate(-w / 2, -h / 2);

    if (asset) {
      activeContentRect = drawAssetFrame(
        ctx,
        asset,
        sourceTime,
        w,
        h,
        isPlaying && !activeMain.freezeFrameAt,
        speedMult,
        options?.reframe
      );
    }
    ctx.restore();

    if (inTransition && activeMain.transitionIn === 'flash') {
      ctx.fillStyle = `rgba(255,255,255,${(1 - transP) * 0.85})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (inTransition && activeMain.transitionIn === 'glitch') {
      ctx.fillStyle = `rgba(245, 245, 247, ${(1 - transP) * 0.22})`;
      ctx.fillRect(0, h * 0.35, w, h * 0.10);
      ctx.fillStyle = `rgba(168, 165, 160, ${(1 - transP) * 0.22})`;
      ctx.fillRect(0, h * 0.62, w, h * 0.07);
    }
  } else {
    ctx.fillStyle = '#070708';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.font = `500 ${Math.round(w * 0.025)}px Inter, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('Vela Studio • Add or select media', w / 2, h / 2);
  }

  // Composite Overlay / B-Roll & Image Overlays track (matches FFmpeg render geometry & curves)
  if (overlayTrack && !overlayTrack.hidden) {
    const activeOverlays = overlayTrack.clips.filter(
      (c) => playheadTime >= c.startTime && playheadTime < c.startTime + c.duration
    );
    for (const ov of activeOverlays) {
      const ovAsset = assets.find((a) => a.id === ov.assetId);
      if (!ovAsset) continue;
      const localT = playheadTime - ov.startTime;
      const ovSourceT = mapClipTimeToSourceTime(ov, localT);

      if (ov.overlayLayout || ovAsset.kind === 'image') {
        const layout = ov.overlayLayout || 'pip-top-right';
        const baseBox = overlayBox(
          layout,
          activeContentRect.w || w,
          activeContentRect.h || h,
          ovAsset.width || w,
          ovAsset.height || h
        );
        const boxX = activeContentRect.x + baseBox.x;
        const boxY = activeContentRect.y + baseBox.y;
        const anim = overlayAnimState(
          ov.animationIn || 'fade',
          ov.animationOut || 'fade',
          localT,
          ov.duration,
          ov.animationDuration ?? DEFAULT_ANIM_DURATION,
          Boolean(ov.kenBurns)
        );
        const userOp = evaluateKeyframedValue(ov.keyframes, 'opacity', localT, ov.transform.opacity);
        const isTransparentGraphic = layout === 'badge-top-right' || layout === 'banner-top';
        const radius =
          layout === 'fullscreen' || isTransparentGraphic ? 0 : ov.transform.borderRadius || 16;
        const cx = boxX + baseBox.w / 2 + anim.dx * (activeContentRect.w || w) + ov.transform.x;
        const cy = boxY + baseBox.h / 2 + anim.dy * (activeContentRect.h || h) + ov.transform.y;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, userOp * anim.alpha));
        ctx.translate(cx, cy);
        ctx.scale(anim.scale, anim.scale);
        ctx.translate(-baseBox.w / 2, -baseBox.h / 2);

        if (layout !== 'fullscreen' && !isTransparentGraphic) {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
          ctx.shadowBlur = 24;
          ctx.shadowOffsetY = 8;
          ctx.fillStyle = '#0A0A0A';
          roundRectPath(ctx, 0, 0, baseBox.w, baseBox.h, radius);
          ctx.fill();
          ctx.shadowColor = 'transparent';
        }

        if (!isTransparentGraphic) {
          roundRectPath(ctx, 0, 0, baseBox.w, baseBox.h, radius);
          ctx.clip();
        }
        drawAssetFrame(
          ctx,
          ovAsset,
          ovSourceT,
          baseBox.w,
          baseBox.h,
          isPlaying,
          1,
          { fillMode: isTransparentGraphic ? 'fit' : 'fill', focusX: 0, focusY: 0 },
          true
        );

        if (layout !== 'fullscreen' && !isTransparentGraphic) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = Math.max(1.5, Math.round(Math.min(w, h) / 480));
          roundRectPath(ctx, 0, 0, baseBox.w, baseBox.h, radius);
          ctx.stroke();
        }
        ctx.restore();
      } else {
        const ovScale = evaluateKeyframedValue(ov.keyframes, 'scale', localT, ov.transform.scale);
        const ovX = evaluateKeyframedValue(ov.keyframes, 'x', localT, ov.transform.x);
        const ovY = evaluateKeyframedValue(ov.keyframes, 'y', localT, ov.transform.y);
        const ovOp = evaluateKeyframedValue(ov.keyframes, 'opacity', localT, ov.transform.opacity);

        ctx.save();
        ctx.globalAlpha = ovOp;
        const pipW = w * ovScale;
        const pipH = h * ovScale;
        const px = (w - pipW) / 2 + ovX;
        const py = (h - pipH) / 2 + ovY;
        roundRectPath(ctx, px, py, pipW, pipH, ov.transform.borderRadius || 16);
        ctx.clip();
        ctx.translate(px, py);
        drawAssetFrame(ctx, ovAsset, ovSourceT, pipW, pipH, isPlaying, 1);
        ctx.restore();
      }
    }
  }

  // WebGL2 Color Grading + Optical FX
  const gradeToUse = activeMain?.colorGrade || DEFAULT_COLOR_GRADE;
  const gradedCanvas = getWebGLColorPipeline().process(scratchCanvas, gradeToUse, activeFx, playheadTime);

  outCtx.clearRect(0, 0, w, h);
  outCtx.drawImage(gradedCanvas, 0, 0, w, h);

  // Burn in Dynamic Word-Synced Captions locked inside rendered video content rectangle
  if (captionTrack && !captionTrack.hidden) {
    const activeCaps = captionTrack.clips.filter(
      (c) => playheadTime >= c.startTime && playheadTime < c.startTime + c.duration
    );
    for (const cap of activeCaps) {
      renderCaptionClip(
        outCtx,
        cap,
        playheadTime - cap.startTime,
        activeContentRect,
        aspectRatio
      );
    }
  }

  // Optional Creator/Gaming Headline Badge overlay
  if (options?.headlineBadge?.enabled) {
    renderHeadlineBadge(outCtx, activeContentRect, options.headlineBadge);
  }

  // Split-Screen wipe: Camera Original on left, Master Cut on right
  if (comparison.enabled && comparison.mode === 'split' && rawScratchCanvas) {
    const splitX = (comparison.splitPct / 100) * w;
    outCtx.save();
    outCtx.beginPath();
    outCtx.rect(0, 0, splitX, h);
    outCtx.clip();
    outCtx.drawImage(rawScratchCanvas, 0, 0, w, h);
    outCtx.restore();
  }

  return sampleAmbientColors(outCtx, gradedCanvas);
}

function renderHeadlineBadge(
  ctx: CanvasRenderingContext2D,
  rect: ContentRect,
  badge: HeadlineBadge
) {
  const tag = (badge.tag || 'UPDATE').trim().toUpperCase();
  const text = (badge.text || '').trim();
  if (!text) return;

  const scaleRef = Math.min(rect.w, rect.h) / 720;
  const fontSize = Math.max(12, Math.round(19 * scaleRef));
  const tagSize = Math.max(10, Math.round(14 * scaleRef));
  const padX = 14 * scaleRef;
  const padY = 8 * scaleRef;
  const gap = 10 * scaleRef;

  ctx.save();
  ctx.font = `800 ${tagSize}px Inter, -apple-system, sans-serif`;
  const tagW = ctx.measureText(tag).width + padX * 1.4;
  ctx.font = `700 ${fontSize}px Inter, -apple-system, sans-serif`;
  const maxTextW = rect.w * 0.65;
  const textW = Math.min(maxTextW, ctx.measureText(text).width);
  const totalW = tagW + gap + textW + padX * 1.8;
  const boxH = fontSize * 1.7 + padY;
  const cx = rect.x + rect.w / 2;
  const topY = rect.y + rect.h * 0.036;
  const boxX = cx - totalW / 2;

  ctx.fillStyle = 'rgba(12, 12, 14, 0.88)';
  ctx.strokeStyle = 'rgba(245, 245, 247, 0.45)';
  ctx.lineWidth = Math.max(1.2, 1.5 * scaleRef);
  roundRectPath(ctx, boxX, topY, totalW, boxH, boxH / 2);
  ctx.fill();
  ctx.stroke();

  // Inner bright monochrome tag pill
  const innerTagX = boxX + padX * 0.55;
  const innerTagY = topY + padY * 0.35;
  const innerTagH = boxH - padY * 0.7;
  ctx.fillStyle = '#F5F5F7';
  roundRectPath(ctx, innerTagX, innerTagY, tagW, innerTagH, innerTagH / 2);
  ctx.fill();

  ctx.fillStyle = '#09090B';
  ctx.font = `800 ${tagSize}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(tag, innerTagX + tagW / 2, topY + boxH / 2 + 0.5);

  ctx.fillStyle = '#F5F5F7';
  ctx.font = `700 ${fontSize}px Inter, -apple-system, sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(text, innerTagX + tagW + gap, topY + boxH / 2 + 0.5, maxTextW);

  ctx.restore();
}

function renderCaptionClip(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  localTime: number,
  rect: ContentRect,
  aspectRatio: AspectRatio
) {
  const style = clip.captionStyle;
  if (!style) return;

  const words =
    clip.captionWords && clip.captionWords.length > 0
      ? clip.captionWords
      : (clip.captionText || clip.name || '')
          .split(/\s+/)
          .filter(Boolean)
          .map((word, idx, arr) => {
            const step = clip.duration / Math.max(1, arr.length);
            return { word, startOffset: idx * step, endOffset: (idx + 1) * step };
          });

  if (words.length === 0) return;

  const scaleRef = Math.min(rect.w, rect.h) / 720;
  let fontSize = Math.max(
    13,
    Math.round(style.fontSize * scaleRef * (aspectRatio === '9:16' ? 0.92 : 0.84))
  );
  ctx.save();
  ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
  ctx.textBaseline = 'middle';

  const formatWord = (raw: string) => {
    if (style.textTransform === 'uppercase') return raw.toUpperCase();
    if (style.textTransform === 'lowercase') return raw.toLowerCase();
    return raw;
  };

  const visibleWords =
    style.animation === 'typewriter'
      ? words.filter((wd) => localTime >= wd.startOffset)
      : words;

  if (visibleWords.length === 0) {
    ctx.restore();
    return;
  }

  let spaceW = ctx.measureText(' ').width * 1.15;
  let wordWidths = visibleWords.map((wd) => ctx.measureText(formatWord(wd.word)).width);
  let totalW =
    wordWidths.reduce((acc, cw) => acc + cw, 0) +
    spaceW * Math.max(0, visibleWords.length - 1);

  const maxLineW = rect.w * 0.86;
  if (totalW > maxLineW && totalW > 0) {
    const shrink = Math.max(0.62, maxLineW / totalW);
    fontSize = Math.max(12, Math.round(fontSize * shrink));
    ctx.font = `${style.fontWeight} ${fontSize}px ${style.fontFamily}`;
    spaceW = ctx.measureText(' ').width * 1.15;
    wordWidths = visibleWords.map((wd) => ctx.measureText(formatWord(wd.word)).width);
    totalW =
      wordWidths.reduce((acc, cw) => acc + cw, 0) +
      spaceW * Math.max(0, visibleWords.length - 1);
  }

  const centerY = rect.y + (style.yPositionPct / 100) * rect.h;
  const frameCenterX = rect.x + rect.w / 2;
  let slideOffsetY = 0;
  let globalAlpha = 1;
  if (style.animation === 'slide-up') {
    const p = Math.min(1, localTime / 0.18);
    slideOffsetY = (1 - evaluateEasing(p, 'apple-spring')) * 20 * scaleRef;
    globalAlpha = p;
  } else if (style.animation === 'smooth-fade') {
    globalAlpha = Math.min(1, localTime / 0.22);
  }
  ctx.globalAlpha = globalAlpha;

  if (style.pillBackground) {
    const padX = 24 * scaleRef;
    const padY = 14 * scaleRef;
    ctx.fillStyle = style.pillColor;
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 1.5;
    roundRectPath(
      ctx,
      frameCenterX - totalW / 2 - padX,
      centerY + slideOffsetY - fontSize * 0.65 - padY * 0.5,
      totalW + padX * 2,
      fontSize * 1.3 + padY,
      16 * scaleRef
    );
    ctx.fill();
    ctx.stroke();
  }

  let cursorX = frameCenterX - totalW / 2;
  for (let i = 0; i < visibleWords.length; i++) {
    const wd = visibleWords[i];
    const text = formatWord(wd.word);
    const wdW = wordWidths[i];
    const isActive = localTime >= wd.startOffset && localTime <= wd.endOffset + 0.05;

    let wordScale = 1;
    if (isActive && style.animation === 'spring-pop') {
      const p = Math.min(1, (localTime - wd.startOffset) / 0.14);
      wordScale = 1 + 0.16 * Math.sin(p * Math.PI);
    }

    ctx.save();
    ctx.translate(cursorX + wdW / 2, centerY + slideOffsetY);
    ctx.scale(wordScale, wordScale);
    ctx.textAlign = 'center';

    ctx.shadowColor = 'rgba(0,0,0,0.82)';
    ctx.shadowBlur = style.shadowBlur * scaleRef;
    ctx.shadowOffsetY = 3 * scaleRef;

    if (style.strokeWidth > 0) {
      ctx.strokeStyle = style.strokeColor;
      ctx.lineWidth = style.strokeWidth * scaleRef;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, 0, 0);
    }

    ctx.fillStyle = isActive ? style.activeWordColor : style.textColor;
    ctx.fillText(text, 0, 0);
    ctx.restore();

    cursorX += wdW + spaceW;
  }

  ctx.restore();
}

function sampleAmbientColors(
  _ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement
): [string, string] {
  glowCanvas = ensureCanvas(glowCanvas, 8, 6);
  const gCtx = glowCanvas.getContext('2d', { willReadFrequently: true });
  if (!gCtx) return ['rgba(214,211,205,0.16)', 'rgba(168,165,160,0.10)'];
  gCtx.drawImage(source, 0, 0, 8, 6);
  const data = gCtx.getImageData(0, 0, 8, 6).data;

  const p1 = (1 * 8 + 2) * 4;
  const p2 = (4 * 8 + 5) * 4;
  const avg1 = Math.round((data[p1] + data[p1 + 1] + data[p1 + 2]) / 3);
  const avg2 = Math.round((data[p2] + data[p2 + 1] + data[p2 + 2]) / 3);
  const c1 = `rgba(${Math.round(data[p1] * 0.35 + avg1 * 0.65)}, ${Math.round(
    data[p1 + 1] * 0.35 + avg1 * 0.65
  )}, ${Math.round(data[p1 + 2] * 0.35 + avg1 * 0.65)}, 0.24)`;
  const c2 = `rgba(${Math.round(data[p2] * 0.3 + avg2 * 0.7)}, ${Math.round(
    data[p2 + 1] * 0.3 + avg2 * 0.7
  )}, ${Math.round(data[p2 + 2] * 0.3 + avg2 * 0.7)}, 0.18)`;
  return [c1, c2];
}
