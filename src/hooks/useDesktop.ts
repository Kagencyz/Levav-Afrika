import { useSyncExternalStore } from 'react';

const query = () => window.matchMedia('(min-width: 768px)');
export const isDesktop = () => query().matches;

/** True where the wide header is shown (Tailwind's md). */
export const useDesktop = () => useSyncExternalStore((changed) => { const media = query(); media.addEventListener('change', changed); return () => media.removeEventListener('change', changed); }, isDesktop);
