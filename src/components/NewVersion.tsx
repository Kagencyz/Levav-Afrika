import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { RefreshCw } from 'lucide-react';
import { t } from '@/copy';
import { newerVersion, runningEntry } from '@/lib/newVersion';

const EVERY_MS = 15 * 60_000;
const TRIED = 'levav.version.tried';
const tried = { read: () => { try { return sessionStorage.getItem(TRIED); } catch { return null; } }, write: (value: string) => { try { sessionStorage.setItem(TRIED, value); return true; } catch { return false; } } };

/**
 * Moves an open tab to the newest Levav. It reloads by itself only when someone goes to another page, so
 * nothing they are typing or sending is lost, and at most once for each version, so it can never loop.
 */
export default function NewVersion() {
  const { pathname } = useLocation();
  const [ready, setReady] = useState<string | null>(null);
  const page = useRef(pathname);
  const checked = useRef(0);

  useEffect(() => {
    const running = runningEntry();
    const check = async () => {
      if (document.visibilityState !== 'visible' || Date.now() - checked.current < EVERY_MS / 5) return;
      checked.current = Date.now();
      setReady(await newerVersion(running));
    };
    const timer = window.setInterval(check, EVERY_MS);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', check);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', check); window.removeEventListener('pageshow', check); };
  }, []);

  useEffect(() => {
    if (page.current === pathname) return;
    page.current = pathname;
    if (ready && tried.read() !== ready && tried.write(ready)) window.location.reload();
  }, [pathname, ready]);

  if (!ready) return null;
  return (
    <div role="status" className="fixed inset-x-3 top-20 z-[65] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-[#0E5A47] py-2 pl-4 pr-2 text-sm font-medium text-white shadow-lg">
      <span>{t('version.ready')}</span>
      <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-white px-4 font-semibold text-[#0E5A47] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" onClick={() => window.location.reload()}><RefreshCw size={16} aria-hidden="true" /> {t('version.action')}</button>
    </div>
  );
}
