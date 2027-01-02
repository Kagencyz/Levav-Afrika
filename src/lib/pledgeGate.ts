// PDR-0032: where a signed-in member who has not signed the Levav Pledge may
// still go, and where they return to after signing.

/** Pages a member can open before signing: the pledge itself, sign-in and the company pages. */
const OPEN_PATHS = ['/pledge', '/auth', '/about', '/contact', '/how-we-use-ai', '/privacy', '/terms'];

/** Setting up a talent profile always starts with the pledge, even before someone is talent. */
const PROFILE_PATH = '/profile/create';
/** QuickWork opens only after the pledge, for clients as well as talent (PDR-0064). */
const PLEDGE_FIRST = [PROFILE_PATH, '/quickwork'];

export function pledgeRequiredFor(pathname: string): boolean {
  return !OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Pages where the pledge comes first for everyone, not only for talent. */
export function pledgeFirst(pathname: string): boolean {
  return PLEDGE_FIRST.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Work somebody already agreed to stays open to them, so the pledge never stands between a person and a payment or a cancellation. */
export function agreedWork(pathname: string, search: string): boolean {
  return pathname === '/quickwork' && new URLSearchParams(search).get('tab') === 'bookings';
}

const FALLBACK = '/dashboard';
const PROBE_ORIGIN = 'https://levav.invalid';

/**
 * Only a path on this site: never another site, never back to the pledge.
 * Anything with whitespace, control characters or backslashes is refused
 * (browsers strip tabs and newlines from URLs, so "/\t/evil" means "//evil"),
 * and what remains must resolve to this origin.
 */
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || /[\s\\\u0000-\u001F\u007F]/.test(raw)) return FALLBACK;
  let url: URL;
  try {
    url = new URL(raw, PROBE_ORIGIN);
  } catch {
    return FALLBACK;
  }
  // Never back to the pledge, nor to sign-in, which would only show the form again.
  if (url.origin !== PROBE_ORIGIN || /^\/(pledge|auth)(\/|$)/.test(url.pathname)) return FALLBACK;
  const path = `${url.pathname}${url.search}${url.hash}`;
  // Dot segments can leave "//host" behind ("/.//evil" → "//evil"): check what we return, not only what came in.
  if (!path.startsWith('/') || path.startsWith('//') || new URL(path, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return FALLBACK;
  return path;
}
