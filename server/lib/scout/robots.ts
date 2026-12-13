// PDR-0030: the scout follows each site's robots.txt, as search engines do.
// - Rules for our agent name win over the '*' group; within a group the
//   longest matching Allow/Disallow wins (Allow on a tie), with '*' and '$'.
// - A missing robots.txt (4xx) allows everything. A site error, timeout,
//   rate limit (429) or refusal means "do not visit this site in this run"
//   (the cautious reading, as search engines treat a 5xx).
// - User-agent lines match on the product token only (RFC 9309), so
//   "LevavJobScout/1.0" applies to the scout; percent-encoding is normalised
//   on both sides so "%7E" and "~" compare equal.
import { FetchRefusedError, fetchPage } from './fetchPage.js';

export const SCOUT_AGENT = 'levavjobscout';

interface Rule { allow: boolean; pattern: string }

/** Decodes %XX for unreserved characters and upper-cases the rest, so equal paths compare equal. */
export function normalise(path: string): string {
  // RFC 9309: characters outside ASCII are compared in their UTF-8 percent-encoded form.
  const ascii = path.replace(/[^\x00-\x7F]+/g, (run) => encodeURIComponent(run));
  return ascii.replace(/%[0-9a-fA-F]{2}/g, (escape) => {
    const char = String.fromCharCode(parseInt(escape.slice(1), 16));
    return /[A-Za-z0-9\-._~]/.test(char) ? char : escape.toUpperCase();
  });
}
export type RobotsVerdict = 'allowed' | 'disallowed' | 'unavailable';

/** Parses robots.txt into the rules that apply to the scout. Bounded: 500 kB, 2,000 rules. */
export function rulesFor(robots: string, agent = SCOUT_AGENT): Rule[] {
  const groups: { agents: string[]; rules: Rule[] }[] = [];
  let current: { agents: string[]; rules: Rule[] } | null = null;
  let lastWasAgent = false;
  let count = 0;
  for (const rawLine of robots.slice(0, 500_000).split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    const colon = line.indexOf(':');
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      // RFC 9309: match the product token, ignoring any version ("Name/1.0"). Empty lines name no one.
      const token = value.toLowerCase().split('/')[0]!.trim();
      if (token) current.agents.push(token);
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!current || (key !== 'allow' && key !== 'disallow')) continue;
    if (++count > 2000) break;
    if (key === 'disallow' && value === '') continue; // "Disallow:" with no path allows all
    current.rules.push({ allow: key === 'allow', pattern: normalise(value) });
  }
  const mine = groups.filter((group) => group.agents.some((name) => name === agent));
  const chosen = mine.length > 0 ? mine : groups.filter((group) => group.agents.includes('*'));
  return chosen.flatMap((group) => group.rules);
}

function matches(pattern: string, path: string): boolean {
  const anchored = pattern.endsWith('$');
  const body = anchored ? pattern.slice(0, -1) : pattern;
  const parts = body.split('*');
  let at = 0;
  for (const [index, part] of parts.entries()) {
    if (index === 0) {
      if (!path.startsWith(part)) return false;
      at = part.length;
      continue;
    }
    const found = path.indexOf(part, at);
    if (found === -1) return false;
    at = found + part.length;
  }
  return anchored ? at === path.length || (parts.length > 1 && path.endsWith(parts[parts.length - 1]!)) : true;
}

/** Whether these rules let the scout fetch this path (path plus query, e.g. "/jobs?page=2"). */
export function isAllowed(rules: Rule[], rawPath: string): boolean {
  const path = normalise(rawPath);
  let best: Rule | null = null;
  for (const rule of rules) {
    if (!matches(rule.pattern, path)) continue;
    if (!best || rule.pattern.length > best.pattern.length || (rule.pattern.length === best.pattern.length && rule.allow)) best = rule;
  }
  return best ? best.allow : true;
}

/** One cache per run: each site's robots.txt is fetched once. */
export function robotsChecker(fetcher: typeof fetchPage = fetchPage) {
  const cache = new Map<string, Promise<Rule[] | 'unavailable'>>();
  const load = async (origin: string): Promise<Rule[] | 'unavailable'> => {
    try {
      const page = await fetcher(`${origin}/robots.txt`, { timeoutMs: 6_000 });
      return page.kind === 'text' || page.kind === 'html' ? rulesFor(page.body.toString('utf8')) : [];
    } catch (error) {
      if (error instanceof FetchRefusedError && error.reason === 'http_error' && error.status && error.status >= 400 && error.status < 500 && error.status !== 429 && error.status !== 408) return [];
      if (error instanceof FetchRefusedError && error.reason === 'wrong_type') return [];
      return 'unavailable';
    }
  };
  return async (url: string): Promise<RobotsVerdict> => {
    const parsed = new URL(url);
    const origin = parsed.origin;
    if (!cache.has(origin)) cache.set(origin, load(origin));
    const rules = await cache.get(origin)!;
    if (rules === 'unavailable') return 'unavailable';
    return isAllowed(rules, `${parsed.pathname}${parsed.search}`) ? 'allowed' : 'disallowed';
  };
}
