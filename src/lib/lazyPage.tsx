import { lazy, useState, type ComponentType } from 'react';

type File<P> = { default: ComponentType<P> };
const TRIED = 'levav.page.tried';
/** The files a reload has already been tried for. Unreadable storage counts as tried, so it can never loop. */
const tried = (): string[] | null => { try { return JSON.parse(sessionStorage.getItem(TRIED) ?? '[]') as string[]; } catch { return null; } };
const remember = (files: string[]) => { try { sessionStorage.setItem(TRIED, JSON.stringify(files)); return true; } catch { return false; } };

const failures = new Set<() => void>();
/** Lets a page that could not be fetched be asked for again the next time someone goes there. */
export function forgetFailures(): void {
  for (const again of failures) again();
  failures.clear();
}

/**
 * A page fetched on first use. Once its file is here it renders at once, with no loading state in between.
 * After a release an open tab may ask for a file that no longer exists: one reload brings the new version,
 * and only one for each file, so a file that stays missing can never loop.
 * An `optional` part never reloads and never fails the page: it is simply not there.
 */
export function page<P extends object = object>(load: () => Promise<File<P>>, { optional = false } = {}) {
  // The built code names the file, with its version.
  const name = load.toString();
  let ready: ComponentType<P> | null = null;
  let pending: Promise<File<P>> | null = null;
  const preload = () => (pending ??= load().then(
    (file) => {
      ready = file.default;
      const files = tried();
      if (files?.includes(name)) remember(files.filter((other) => other !== name));
      return file;
    },
    (error: unknown) => { pending = null; throw error; },
  ));
  const fetchOnce = () => lazy(() => preload().catch((error: unknown): Promise<File<P>> | File<P> => {
    failures.add(() => { Waiting = fetchOnce(); });
    if (optional) return { default: () => null };
    const files = tried();
    if (navigator.onLine === false || !files || files.includes(name) || !remember([...files, name])) throw error;
    window.location.reload();
    return new Promise<never>(() => undefined);
  }));
  let Waiting = fetchOnce();
  function Page(props: P) {
    // Decided once for each visit, so a page never remounts when its file arrives.
    const [Shown] = useState<ComponentType<P>>(() => ready ?? Waiting);
    return <Shown {...props} />;
  }
  return Object.assign(Page, { preload });
}
