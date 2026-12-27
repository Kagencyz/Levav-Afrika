import { useEffect, useState } from 'react';
import { useReducedMotion } from 'framer-motion';

export const SLIDE_MS = 6000;

/** Moves to the next picture every few seconds. Stops when paused, and never starts under reduced motion. */
export function useSlideshow(count: number) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const canPlay = !reduceMotion && count > 1;
  const playing = canPlay && !paused;

  useEffect(() => {
    if (!playing) return;
    const timer = setTimeout(() => setIndex((i) => (i + 1) % count), SLIDE_MS);
    return () => clearTimeout(timer);
  }, [playing, index, count]);

  /** Choosing a picture also stops the show, so it does not move on while someone is reading. */
  const show = (next: number) => {
    setIndex(next);
    setPaused(true);
  };

  return { index, show, playing, canPlay, toggle: () => setPaused((p) => !p) };
}
