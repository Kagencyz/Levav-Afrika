// PDR-0028: turns a fetched listing or advert page into what the scout needs:
// readable text (for drafting) and candidate links (for picking adverts).
// Deliberately small and dependency-free; it only has to be good enough for
// an AI to read and for the server to check drafts against.

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', bull: '•', middot: '·', copy: '©',
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const value = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) && value > 0 && value < 0x110000 ? String.fromCodePoint(value) : ' ';
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

const DROP_BLOCKS = /<(script|style|noscript|template|svg|iframe|head|form|select)\b[\s\S]*?<\/\1\s*>/gi;
const BLOCK_TAGS = /<\/?(p|div|section|article|main|header|footer|nav|aside|li|ul|ol|tr|table|h[1-6]|br|hr|dd|dt|dl|blockquote|pre)\b[^>]*>/gi;

/** Readable text from HTML, with line breaks at block boundaries. Capped. */
export function htmlToText(html: string, maxChars = 40_000): string {
  const text = decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, ' ')
      .replace(DROP_BLOCKS, ' ')
      .replace(BLOCK_TAGS, '\n')
      .replace(/<[^>]+>/g, ' '),
  )
    .replace(/[ \t\f\v ]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}

export function pageTitle(html: string): string | null {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = match ? decodeEntities(match[1]!.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
  return title || null;
}

export interface PageLink { url: string; text: string }

const SKIP_EXTENSIONS = /\.(jpe?g|png|gif|webp|svg|ico|css|js|mp4|mp3|zip|rar|docx?|xlsx?|pptx?)(\?|$)/i;
const SKIP_PATHS = /\/(wp-login|login|signin|sign-in|register|signup|cart|account|privacy|terms|cookie|contact|about|tag|author|feed|category\/[^/]*\/feed)(\/|$|\?)/i;

/** The site a host belongs to, good enough to keep links on the same organisation. */
function siteOf(hostname: string): string {
  const parts = hostname.toLowerCase().replace(/^www\./, '').split('.');
  // Keep three labels for two-letter country second levels: unicef.org.zm, cbu.ac.zm
  const takeThree = parts.length >= 3 && /^(co|ac|gov|org|com|net|edu)$/.test(parts[parts.length - 2]!) && parts[parts.length - 1]!.length === 2;
  return parts.slice(takeThree ? -3 : -2).join('.');
}

/**
 * Links on the page that could be adverts: same site as the page, http(s),
 * not files, navigation or account pages, de-duplicated, with readable text.
 */
export function extractLinks(html: string, pageUrl: string, limit = 200): PageLink[] {
  const base = new URL(pageUrl);
  const site = siteOf(base.hostname);
  const seen = new Set<string>();
  const links: PageLink[] = [];
  const anchor = /<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi;
  for (const match of html.replace(DROP_BLOCKS, ' ').matchAll(anchor)) {
    const href = match[1]!.match(/\bhref\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/i);
    const raw = href ? (href[2] ?? href[3] ?? href[4] ?? '') : '';
    if (!raw || raw.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(raw)) continue;
    let url: URL;
    try {
      url = new URL(decodeEntities(raw), base);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
    if (siteOf(url.hostname) !== site) continue;
    if (SKIP_EXTENSIONS.test(url.pathname) && !url.pathname.toLowerCase().endsWith('.pdf')) continue;
    if (SKIP_PATHS.test(url.pathname)) continue;
    url.hash = '';
    const key = url.toString();
    if (key === base.toString() || seen.has(key)) continue;
    const text = decodeEntities(match[2]!.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    const titled = text || (match[1]!.match(/\btitle\s*=\s*"([^"]+)"/i)?.[1] ?? '');
    if (titled.length < 4) continue;
    seen.add(key);
    links.push({ url: key, text: titled.slice(0, 160) });
    if (links.length >= limit) break;
  }
  return links;
}
