// PDR-0032: where a signed-in member who has not signed the Levav Pledge may
// still go, and where they return to after signing.

/** Pages a member can open before signing: the pledge itself, sign-in and the company pages. */
const OPEN_PATHS = ['/pledge', '/auth', '/about', '/contact'];

export function pledgeRequiredFor(pathname: string): boolean {
  return !OPEN_PATHS.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

/** Only a path on this site: never another site, never back to the pledge. */
export function safeNext(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/dashboard';
  if (raw === '/pledge' || raw.startsWith('/pledge?') || raw.startsWith('/pledge#')) return '/dashboard';
  return raw;
}
