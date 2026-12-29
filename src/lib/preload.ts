import { preloadPath } from '@/pages';

type Connection = { saveData?: boolean; effectiveType?: string };
const quiet = (path: string) => void preloadPath(path).catch(() => undefined);

/** Fetches a page as a finger touches its link, or a mouse rests on it, so it is often here before the tap ends. */
export function watchLinks(): void {
  const look = (event: Event) => {
    const link = event.target instanceof Element ? event.target.closest('a') : null;
    if (link && link.origin === window.location.origin) quiet(link.pathname);
  };
  document.addEventListener('pointerover', look, { passive: true });
  document.addEventListener('pointerdown', look, { passive: true });
  document.addEventListener('focusin', look);
}

/** The two pages most people open next, once the phone is idle. Never on a slow line or with data saving on. */
export function warmUp(): void {
  const line = (navigator as Navigator & { connection?: Connection }).connection;
  if (line?.saveData || /2g/.test(line?.effectiveType ?? '')) return;
  const go = () => { quiet('/opportunities'); quiet('/jobs/x'); };
  if ('requestIdleCallback' in window) window.requestIdleCallback(go, { timeout: 5000 });
  else setTimeout(go, 2500);
}
