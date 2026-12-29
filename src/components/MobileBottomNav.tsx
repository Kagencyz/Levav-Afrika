import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { Bookmark, Briefcase, Handshake, Home, User, type LucideIcon } from 'lucide-react';
import { m as motion, useReducedMotion } from 'framer-motion';
import { t } from '@/copy';
import type { CopyKey } from '@/copy';

// Five destinations, every one of them a working page (PDR-0025). Five fit a
// 320 px screen with each label inside its own column; six did not, and the
// longest label spilled past its slot.
const navItems: { icon: LucideIcon; label: CopyKey; to: string }[] = [
  { icon: Home, label: 'nav.home', to: '/' },
  { icon: Briefcase, label: 'nav.jobs', to: '/opportunities' },
  { icon: Bookmark, label: 'jobs.nav.mine', to: '/my-jobs' },
  { icon: Handshake, label: 'nav.quickwork', to: '/quickwork' },
  { icon: User, label: 'nav.account', to: '/dashboard' },
];

function isActivePath(pathname: string, to: string) {
  if (to === '/') return pathname === '/';
  if (to === '/opportunities') return pathname === to || pathname.startsWith('/jobs/') || pathname.startsWith('/apply/');
  return pathname === to || pathname.startsWith(`${to}/`);
}

const TYPES = 'textarea, select, [contenteditable="true"], input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=file])';

/** True while someone is typing. The phone keyboard lifts a fixed bar up over the form, so the bar steps aside. */
function useTyping() {
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    const isTyping = () => document.activeElement?.matches(TYPES) ?? false;
    let timer = 0;
    const check = () => {
      window.clearTimeout(timer);
      if (isTyping()) setTyping(true);
      // The bar waits for the tap that ended the typing. Sooner, it slid under the finger and took the tap.
      else timer = window.setTimeout(() => setTyping(isTyping()), 300);
    };
    // focusout runs before the browser has moved focus.
    const left = () => window.setTimeout(check, 0);
    document.addEventListener('focusin', check);
    document.addEventListener('focusout', left);
    return () => { window.clearTimeout(timer); document.removeEventListener('focusin', check); document.removeEventListener('focusout', left); };
  }, []);
  return typing;
}

export default function MobileBottomNav() {
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const typing = useTyping();

  return (
    <nav
      aria-label={t('nav.mobile.label')}
      className={`fixed inset-x-0 bottom-0 z-50 border-t border-rule bg-paper/95 backdrop-blur-md md:hidden ${typing ? 'hidden' : ''}`}
    >
      <ul className="mx-auto grid max-w-md grid-cols-5 px-2 pt-1.5 bottom-nav-safe-pad">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = isActivePath(pathname, item.to);
          return (
            <li key={item.to} className="flex justify-center">
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className="relative flex h-14 w-full max-w-[4.5rem] flex-col items-center justify-center gap-1 rounded-xl touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-copper"
              >
                {active && (
                  <motion.span
                    layoutId={reduceMotion ? undefined : 'bottom-nav-indicator'}
                    aria-hidden="true"
                    className="absolute inset-x-1 inset-y-1 rounded-lg bg-copper/10"
                    transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  />
                )}
                <Icon
                  size={20}
                  strokeWidth={active ? 2.25 : 1.75}
                  aria-hidden="true"
                  className={`relative ${active ? 'text-copper-deep' : 'text-ink/65'}`}
                />
                <span
                  className={`relative max-w-full truncate px-0.5 text-[11px] font-medium leading-none ${
                    active ? 'text-copper-deep' : 'text-ink/65'
                  }`}
                >
                  {t(item.label)}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
