import { useEffect } from 'react';

const SPECULAR_SELECTOR =
  '.liquid-glass, .liquid-glass-elevated, .liquid-pill, .studio-btn-primary';

/**
 * Coalesced rAF pointer tracker that casts realistic specular reflections
 * along frosted glass surfaces and 1px perimeter borders with zero React re-renders.
 */
export function useSpecularPointer() {
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const finePointer = window.matchMedia('(pointer: fine)');
    if (!finePointer.matches) return;

    let rafPending = false;
    let lastX = window.innerWidth * 0.5;
    let lastY = window.innerHeight * 0.5;
    let lastTarget: EventTarget | null = null;
    let activeGlassEl: HTMLElement | null = null;

    const flush = () => {
      rafPending = false;
      const root = document.documentElement;
      root.style.setProperty('--cursor-x', `${lastX}px`);
      root.style.setProperty('--cursor-y', `${lastY}px`);

      const el =
        lastTarget instanceof Element
          ? (lastTarget.closest(SPECULAR_SELECTOR) as HTMLElement | null)
          : null;

      if (activeGlassEl && activeGlassEl !== el) {
        activeGlassEl.style.setProperty('--spec-opacity', '0');
      }

      if (el) {
        const rect = el.getBoundingClientRect();
        el.style.setProperty('--spec-x', `${Math.round(lastX - rect.left)}px`);
        el.style.setProperty('--spec-y', `${Math.round(lastY - rect.top)}px`);
        el.style.setProperty('--spec-opacity', '1');
      }
      activeGlassEl = el;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType && e.pointerType !== 'mouse' && e.pointerType !== 'pen') return;
      lastX = e.clientX;
      lastY = e.clientY;
      lastTarget = e.target;
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(flush);
      }
    };

    const onPointerLeave = () => {
      if (activeGlassEl) {
        activeGlassEl.style.setProperty('--spec-opacity', '0');
        activeGlassEl = null;
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave, { passive: true });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      if (activeGlassEl) {
        activeGlassEl.style.setProperty('--spec-opacity', '0');
      }
    };
  }, []);
}
