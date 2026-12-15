import React, { useEffect, useRef } from 'react';

interface LiquidVelaPrismProps {
  activated: boolean;
  sizeClass?: string;
}

const LEFT_BLADE_PATH = 'M15 22 H38.5 Q45.5 44 62.2 61.5 L50 82.5 Z';
const RIGHT_WEDGE_PATH = 'M43.5 22 H85 L64.8 57 Q49.5 41 43.5 22 Z';

const GRID_SIZE = 44;

/**
 * Interactive Vela split-triangle prism:
 * - Left wing stays completely mirror-still until the user's pointer enters or moves across it.
 * - Pointer movement excites a real 2D shallow-water heightfield simulation clipped strictly
 *   to the Liquid Glass blade, then settles back cleanly to still glass once ripples decay.
 * - Right wing remains a crisp solid geometric wedge (pure white in stealth mode, refracted spectrum when active).
 */
export const LiquidVelaPrism: React.FC<LiquidVelaPrismProps> = ({
  activated,
  sizeClass = 'w-28 h-28 sm:w-32 sm:h-32',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wakeRef = useRef<(() => void) | null>(null);
  const simRef = useRef<{
    curr: Float32Array;
    prev: Float32Array;
    lastPx: number;
    lastPy: number;
    hasPointer: boolean;
  }>({
    curr: new Float32Array(GRID_SIZE * GRID_SIZE),
    prev: new Float32Array(GRID_SIZE * GRID_SIZE),
    lastPx: 0.35,
    lastPy: 0.45,
    hasPointer: false,
  });

  const injectSplash = (nx: number, ny: number, strength: number, radius = 2.6) => {
    const { curr } = simRef.current;
    const gx = Math.max(2, Math.min(GRID_SIZE - 3, nx * GRID_SIZE));
    const gy = Math.max(2, Math.min(GRID_SIZE - 3, ny * GRID_SIZE));
    const r = Math.ceil(radius);

    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const ix = Math.round(gx) + dx;
        const iy = Math.round(gy) + dy;
        if (ix <= 1 || ix >= GRID_SIZE - 1 || iy <= 1 || iy >= GRID_SIZE - 1) continue;
        const dist = Math.hypot(dx, dy);
        if (dist <= radius) {
          const falloff = Math.cos((dist / radius) * (Math.PI * 0.5));
          curr[iy * GRID_SIZE + ix] += strength * falloff;
        }
      }
    }
    wakeRef.current?.();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const offscreen = document.createElement('canvas');
    offscreen.width = GRID_SIZE;
    offscreen.height = GRID_SIZE;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) return;

    const imgData = offCtx.createImageData(GRID_SIZE, GRID_SIZE);
    const bladeClip = typeof Path2D !== 'undefined' ? new Path2D(LEFT_BLADE_PATH) : null;

    let rafId = 0;
    let running = false;
    let isInViewport = true;

    const observer =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              isInViewport = entries[0]?.isIntersecting ?? true;
              if (isInViewport && !running) wake();
            },
            { threshold: 0.05 }
          )
        : null;
    observer?.observe(container);

    const drawFrame = (): number => {
      const sim = simRef.current;
      const { curr, prev } = sim;
      const damping = 0.955;
      let maxEnergy = 0;

      for (let y = 1; y < GRID_SIZE - 1; y++) {
        const row = y * GRID_SIZE;
        for (let x = 1; x < GRID_SIZE - 1; x++) {
          const idx = row + x;
          const laplacian =
            (curr[idx - 1] + curr[idx + 1] + curr[idx - GRID_SIZE] + curr[idx + GRID_SIZE]) * 0.5 -
            prev[idx];
          const nextVal = laplacian * damping;
          prev[idx] = nextVal;
          const absVal = Math.abs(nextVal);
          if (absVal > maxEnergy) maxEnergy = absVal;
        }
      }

      sim.curr = prev;
      sim.prev = curr;

      // Once settled below visibility threshold, snap completely still
      if (maxEnergy < 0.04) {
        sim.curr.fill(0);
        sim.prev.fill(0);
        maxEnergy = 0;
      }

      const data = imgData.data;
      const wCurr = sim.curr;
      for (let y = 0; y < GRID_SIZE; y++) {
        const row = y * GRID_SIZE;
        for (let x = 0; x < GRID_SIZE; x++) {
          const idx = row + x;
          let light = 0;
          let mag = 0;
          if (x > 0 && x < GRID_SIZE - 1 && y > 0 && y < GRID_SIZE - 1) {
            const dx = wCurr[idx + 1] - wCurr[idx - 1];
            const dy = wCurr[idx + GRID_SIZE] - wCurr[idx - GRID_SIZE];
            light = Math.max(-1, Math.min(1, (dx * 0.72 + dy * 0.92) * 0.032));
            mag = Math.min(1, Math.hypot(dx, dy) * 0.025);
          }

          const p = idx * 4;
          if (activated) {
            const u = x / GRID_SIZE;
            const v = y / GRID_SIZE;
            const baseR = 14 + u * 54 + (light > 0 ? light * 195 : 0);
            const baseG = 18 + (1 - u) * 58 + mag * 46 + (light > 0 ? light * 185 : 0);
            const baseB = 28 + v * 92 + mag * 72 + (light > 0 ? light * 215 : 0);
            data[p] = Math.max(0, Math.min(255, baseR));
            data[p + 1] = Math.max(0, Math.min(255, baseG));
            data[p + 2] = Math.max(0, Math.min(255, baseB));
            data[p + 3] = 248;
          } else {
            const shade = 20 + light * 148 + mag * 34;
            data[p] = Math.max(10, Math.min(255, shade - 1));
            data[p + 1] = Math.max(11, Math.min(255, shade + 1));
            data[p + 2] = Math.max(13, Math.min(255, shade + 7));
            data[p + 3] = 246;
          }
        }
      }

      offCtx.putImageData(imgData, 0, 0);

      const cw = canvas.width;
      const ch = canvas.height;
      ctx.clearRect(0, 0, cw, ch);
      ctx.save();
      ctx.scale(cw / 100, ch / 100);

      if (bladeClip) {
        ctx.clip(bladeClip);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(offscreen, 10, 18, 60, 68);

      const gloss = ctx.createLinearGradient(15, 22, 62, 82);
      gloss.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
      gloss.addColorStop(0.35, 'rgba(255, 255, 255, 0.04)');
      gloss.addColorStop(1, 'rgba(255, 255, 255, 0.10)');
      ctx.fillStyle = gloss;
      ctx.fillRect(0, 0, 100, 100);

      ctx.restore();
      return maxEnergy;
    };

    const tick = () => {
      if (!isInViewport || document.hidden) {
        running = false;
        return;
      }
      const remaining = drawFrame();
      if (remaining > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        running = false;
      }
    };

    const wake = () => {
      if (running || !isInViewport || document.hidden) return;
      running = true;
      rafId = requestAnimationFrame(tick);
    };

    wakeRef.current = wake;

    // Render initial crystal-still Liquid Glass frame immediately (zero ambient splashes)
    drawFrame();

    return () => {
      wakeRef.current = null;
      running = false;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [activated]);

  const handlePointerInteract = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    const sim = simRef.current;

    const speed = sim.hasPointer ? Math.hypot(nx - sim.lastPx, ny - sim.lastPy) : 0.04;
    sim.lastPx = nx;
    sim.lastPy = ny;
    sim.hasPointer = true;

    const lx = (nx * 100 - 10) / 60;
    const ly = (ny * 100 - 18) / 68;
    const clampedX = Math.max(0.08, Math.min(0.92, lx));
    const clampedY = Math.max(0.08, Math.min(0.92, ly));

    const energy = Math.max(72, Math.min(185, 68 + speed * 2200));
    injectSplash(clampedX, clampedY, energy, 2.7);
  };

  return (
    <div
      ref={containerRef}
      onPointerEnter={handlePointerInteract}
      onPointerMove={handlePointerInteract}
      onPointerLeave={() => {
        simRef.current.hasPointer = false;
      }}
      onPointerDown={(e) => {
        handlePointerInteract(e);
        injectSplash(0.36, 0.48, 210, 3.2);
      }}
      className={`relative select-none ${sizeClass}`}
    >
      {/* Dynamic water canvas clipped strictly to the left Liquid Glass wing */}
      <canvas
        ref={canvasRef}
        width={200}
        height={200}
        aria-hidden="true"
        className="w-full h-full block pointer-events-none"
      />

      {/* Precision vector rim & stable solid right wedge */}
      <svg
        viewBox="0 0 100 100"
        fill="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="velaPrismBeamRight" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0070F3" />
            <stop offset="28%" stopColor="#00DFD8" />
            <stop offset="56%" stopColor="#7928CA" />
            <stop offset="82%" stopColor="#FF0080" />
            <stop offset="100%" stopColor="#F5A623" />
          </linearGradient>
          <linearGradient id="velaLeftRim" x1="15%" y1="22%" x2="62%" y2="82%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.68)" />
            <stop offset="55%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.55)" />
          </linearGradient>
        </defs>

        <path
          d={LEFT_BLADE_PATH}
          fill="transparent"
          stroke={activated ? 'url(#velaPrismBeamRight)' : 'url(#velaLeftRim)'}
          strokeWidth={activated ? '2.4' : '1.9'}
          strokeLinejoin="round"
        />

        <path
          d={RIGHT_WEDGE_PATH}
          fill={activated ? 'url(#velaPrismBeamRight)' : '#F5F5F5'}
        />
      </svg>
    </div>
  );
};
