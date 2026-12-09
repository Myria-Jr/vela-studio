import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';

/**
 * Refined 60fps spring-damped tactile cursor lens for fine-pointer desktop devices.
 * Automatically disables on touch/coarse viewports or when toggled off in Preferences.
 */
export const TactileCursor: React.FC = () => {
  const enabled = useEditorStore((s) => s.cursorLensEnabled);
  const [isDesktopFine, setIsDesktopFine] = useState(false);
  const lensRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(pointer: fine) and (hover: hover)');
    const sync = () => setIsDesktopFine(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    if (!enabled || !isDesktopFine) return;

    let targetX = window.innerWidth * 0.5;
    let targetY = window.innerHeight * 0.5;
    let curX = targetX;
    let curY = targetY;
    let scaleX = 1;
    let scaleY = 1;
    let targetScaleX = 1;
    let targetScaleY = 1;
    let visible = false;
    let rafId = 0;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      targetX = e.clientX;
      targetY = e.clientY;
      visible = true;

      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('.cursor-ew-resize, .touch-none-scrub')) {
        // Precision editorial hairline mode on scrubbers and trim handles
        targetScaleX = 0.24;
        targetScaleY = 1.4;
      } else if (el?.closest('button, a, [role="button"], select, input[type="range"]')) {
        // Subtle expanded glass lens on interactive controls
        targetScaleX = 1.48;
        targetScaleY = 1.48;
      } else {
        targetScaleX = 1;
        targetScaleY = 1;
      }
    };

    const onLeave = () => {
      visible = false;
    };

    const tick = () => {
      curX += (targetX - curX) * 0.24;
      curY += (targetY - curY) * 0.24;
      scaleX += (targetScaleX - scaleX) * 0.22;
      scaleY += (targetScaleY - scaleY) * 0.22;

      const node = lensRef.current;
      if (node) {
        node.style.opacity = visible ? '1' : '0';
        node.style.transform = `translate3d(${curX - 11}px, ${curY - 11}px, 0) scale(${scaleX.toFixed(3)}, ${scaleY.toFixed(3)})`;
      }
      rafId = requestAnimationFrame(tick);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('mouseleave', onLeave, { passive: true });
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('mouseleave', onLeave);
    };
  }, [enabled, isDesktopFine]);

  if (!enabled || !isDesktopFine) return null;

  return (
    <div
      ref={lensRef}
      aria-hidden="true"
      data-testid="tactile-cursor-lens"
      style={{
        opacity: 0,
        border: '1px solid rgba(255, 251, 243, 0.22)',
        background:
          'radial-gradient(circle, rgba(255, 251, 243, 0.06) 0%, rgba(255, 251, 243, 0.01) 65%, transparent 100%)',
        boxShadow: '0 0 14px rgba(255, 251, 243, 0.08)',
      }}
      className="pointer-events-none fixed top-0 left-0 w-[22px] h-[22px] rounded-full z-[9999] will-change-transform transition-opacity duration-200"
    />
  );
};
