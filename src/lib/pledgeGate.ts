// PDR-0032: where a signed-in member who has not signed the Levav Pledge may
// still go, and where they return to after signing.

/**
 * Pages a member can open before signing: the pledge itself, sign-in, the company pages,
 * and the profile builder. A new talent is never pulled out of building their profile:
 * unconfirmed CV suggestions live only on that page (PDR-0016). The pledge comes up
 * as soon as they leave it.
 */
const OPEN_PATHS = ['/pledge', '/auth', '/about', '/contact', '/profile/create'];

export function pledgeRequiredFor(pathname: string): boolean {
  return !OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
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
  if (url.origin !== PROBE_ORIGIN || url.pathname === '/pledge' || url.pathname.startsWith('/pledge/')) return FALLBACK;
  const path = `${url.pathname}${url.search}${url.hash}`;
  // Dot segments can leave "//host" behind ("/.//evil" → "//evil"): check what we return, not only what came in.
  if (!path.startsWith('/') || path.startsWith('//') || new URL(path, PROBE_ORIGIN).origin !== PROBE_ORIGIN) return FALLBACK;
  return path;
}
