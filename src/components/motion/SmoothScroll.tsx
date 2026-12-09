import { useEffect } from 'react';
import { useLocation } from 'react-router';
import Lenis from 'lenis';

/**
 * Inertial scrolling on mouse and trackpad devices only. Touch devices keep
 * native scrolling (already smooth, cheaper on battery), and anyone who asks
 * their system for reduced motion gets native scrolling everywhere.
 */
export function SmoothScroll() {
  const { pathname } = useLocation();

  useEffect(() => {
    const fine = window.matchMedia('(pointer: fine)').matches;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!fine || reduced) return;

    const lenis = new Lenis({ lerp: 0.1, wheelMultiplier: 0.9 });
    (window as unknown as { __lenis?: Lenis }).__lenis = lenis;
    let frame = requestAnimationFrame(function raf(time) {
      lenis.raf(time);
      frame = requestAnimationFrame(raf);
    });
    return () => {
      cancelAnimationFrame(frame);
      lenis.destroy();
      delete (window as unknown as { __lenis?: Lenis }).__lenis;
    };
  }, []);

  // New page starts at the top, without a smooth glide from the old position.
  useEffect(() => {
    const lenis = (window as unknown as { __lenis?: Lenis }).__lenis;
    if (lenis) lenis.scrollTo(0, { immediate: true });
    else window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
