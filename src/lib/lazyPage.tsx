import { lazy, useState, type ComponentType } from 'react';

const TRIED = 'levav.page.tried';
const store = { get: () => { try { return sessionStorage.getItem(TRIED); } catch { return 'blocked'; } }, set: () => { try { sessionStorage.setItem(TRIED, '1'); } catch { /* private mode */ } }, clear: () => { try { sessionStorage.removeItem(TRIED); } catch { /* private mode */ } } };

/**
 * A page fetched on first use. Once its file is here it renders at once, with no loading state in between.
 * After a release an open tab may ask for a file that no longer exists: one reload brings the new version,
 * and only one, so a bad connection can never loop.
 */
export function page<P extends object = object>(load: () => Promise<{ default: ComponentType<P> }>) {
  let ready: ComponentType<P> | null = null;
  let pending: Promise<{ default: ComponentType<P> }> | null = null;
  const preload = () => (pending ??= load().then(
    (file) => { ready = file.default; store.clear(); return file; },
    (error: unknown) => { pending = null; throw error; },
  ));
  const Waiting = lazy(() => preload().catch((error: unknown) => {
    if (navigator.onLine === false || store.get()) throw error;
    store.set();
    window.location.reload();
    return new Promise<never>(() => undefined);
  }));
  function Page(props: P) {
    // Decided once for each visit, so a page never remounts when its file arrives.
    const [Ready] = useState(() => ready);
    return Ready ? <Ready {...props} /> : <Waiting {...props} />;
  }
  return Object.assign(Page, { preload });
}
