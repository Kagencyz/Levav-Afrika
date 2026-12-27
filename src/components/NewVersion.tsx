import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { RefreshCw, X } from 'lucide-react';
import { EDITED } from '@/lib/newVersion';
import { t } from '@/copy';
import { newerVersion, runningEntry } from '@/lib/newVersion';

const TYPES = 'textarea, input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range])';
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
  const [typing, setTyping] = useState(false);
  const [closed, setClosed] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  /** Something was typed on this page, so a reload could lose it. */
  const typed = useRef(false);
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
    const write = (event: Event) => { if (event.target instanceof Element && event.target.matches(`${TYPES}, select`)) typed.current = true; };
    // The bar steps aside while someone types: it would cover the top of what they are writing.
    const look = () => window.setTimeout(() => setTyping(document.activeElement?.matches(TYPES) ?? false), 0);
    const edited = () => { typed.current = true; };
    document.addEventListener('input', write);
    document.addEventListener(EDITED, edited);
    document.addEventListener('focusin', look);
    document.addEventListener('focusout', look);
    return () => { document.removeEventListener('input', write); document.removeEventListener(EDITED, edited); document.removeEventListener('focusin', look); document.removeEventListener('focusout', look); };
  }, []);

  useEffect(() => {
    if (page.current === pathname) return;
    page.current = pathname;
    typed.current = false;
    setAsking(false);
    if (ready && tried.read() !== ready && tried.write(ready)) window.location.reload();
  }, [pathname, ready]);

  if (!ready || typing || closed === ready) return null;
  const update = () => { if (typed.current && !asking) setAsking(true); else window.location.reload(); };
  return (
    <div role="status" className="fixed inset-x-3 top-20 z-[65] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl bg-[#0E5A47] py-2 pl-4 pr-1 text-sm font-medium text-white shadow-lg">
      <span>{t(asking ? 'version.typed' : 'version.ready')}</span>
      <span className="flex shrink-0 items-center gap-1">
        <button type="button" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl bg-white px-4 font-semibold text-[#0E5A47] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" onClick={update}><RefreshCw size={16} aria-hidden="true" /> {t(asking ? 'version.anyway' : 'version.action')}</button>
        <button type="button" aria-label={t('version.close')} className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-white hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white" onClick={() => setClosed(ready)}><X size={18} aria-hidden="true" /></button>
      </span>
    </div>
  );
}
