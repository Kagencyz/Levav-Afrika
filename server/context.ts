import { eq } from 'drizzle-orm';
import { db } from '../db/connection.js';
import { users } from '../db/schema.js';
import { clientIpFrom } from './lib/clientIp.js';
import { AUTH_COOKIE_NAME, verifyToken } from './lib/jwt.js';

function parseCookies(header: string | null): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    try {
      if (key) out[key] = decodeURIComponent(value);
    } catch {
      // A damaged cookie is no cookie; it must not break the whole request.
    }
  }
  return out;
}

/**
 * Mutable per-request signal, written by procedures (auth.register/login/
 * logout) and read back by server/app.ts's responseMeta to issue the
 * Set-Cookie header — tRPC procedures can't set response headers directly,
 * so this is threaded through ctx instead. Only one of setToken/clearToken
 * should ever be set in a given request.
 */
export interface SessionIntent {
  setToken?: string;
  clearToken?: boolean;
}

const clientIpBySession = new WeakMap<SessionIntent, string>();

export function clientIpForSession(session: SessionIntent): string {
  return clientIpBySession.get(session) ?? 'unknown';
}

async function isStillAdmin(userId: string): Promise<boolean> {
  try {
    const [row] = await db.select({ accessLevel: users.accessLevel }).from(users).where(eq(users.id, userId)).limit(1);
    return row?.accessLevel === 'admin';
  } catch {
    return false;
  }
}

export async function createContext(req: Request) {
  const cookies = parseCookies(req.headers.get('cookie'));
  let token: string | null = cookies[AUTH_COOKIE_NAME] ?? null;

  // Bearer header kept only as a fallback for non-browser API clients —
  // the web app itself relies solely on the httpOnly cookie.
  if (!token) {
    const auth = req.headers.get('authorization');
    if (auth?.startsWith('Bearer ')) token = auth.slice(7);
  }

  let user = token ? await verifyToken(token) : null;
  // A sign-in lasts seven days. Admin rights are checked again on every request, so taking them away works at once.
  if (user?.accessLevel === 'admin' && !(await isStillAdmin(user.userId))) user = { ...user, accessLevel: 'standard' };
  const session: SessionIntent = {};
  clientIpBySession.set(session, clientIpFrom(req.headers));

  return { user, session };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
