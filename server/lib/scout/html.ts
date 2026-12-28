// PDR-0028: turns a fetched listing or advert page into what the scout needs:
// readable text (for drafting), candidate links (for picking adverts) and
// every link target on the page (for checking an apply link).
//
// One forward pass with indexOf, no backtracking regular expressions over the
// page: time grows linearly with page size whatever the page contains. When a
// '>' or a closing tag is missing, nothing later can close it either, so the
// scan stops instead of searching again (a hostile page cannot make it slow).

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—',
  rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', bull: '•', middot: '·', copy: '©',
};

/** Bounded entity names keep this linear. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const value = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) && value > 0 && value < 0x110000 ? String.fromCodePoint(value) : ' ';
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

const DROP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'iframe', 'form', 'select', 'textarea']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'main', 'header', 'footer', 'nav', 'aside', 'li', 'ul', 'ol', 'tr', 'table',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'br', 'hr', 'dd', 'dt', 'dl', 'blockquote', 'pre', 'td', 'th']);

export interface PageLink { url: string; text: string }

interface Scan {
  text: string;
  title: string | null;
  anchors: { href: string; text: string; title: string }[];
}

function tagName(tag: string): { name: string; closing: boolean } {
  let i = 1;
  const closing = tag[i] === '/';
  if (closing) i += 1;
  let name = '';
  while (i < tag.length && name.length < 20) {
    const c = tag.charCodeAt(i);
    const isNameChar = (c >= 97 && c <= 122) || (c >= 65 && c <= 90) || (c >= 48 && c <= 57) || c === 45;
    if (!isNameChar) break;
    name += tag[i];
    i += 1;
  }
  return { name: name.toLowerCase(), closing };
}

/** One attribute value from a single tag (bounded by the tag). */
function attribute(tag: string, name: string): string | null {
  const lower = tag.toLowerCase();
  let from = 0;
  while (from < lower.length) {
    const at = lower.indexOf(name, from);
    if (at === -1) return null;
    from = at + name.length;
    const before = lower[at - 1];
    if (before && !/\s/.test(before)) continue;
    let i = from;
    while (i < tag.length && /\s/.test(tag[i]!)) i += 1;
    if (tag[i] !== '=') continue;
    i += 1;
    while (i < tag.length && /\s/.test(tag[i]!)) i += 1;
    const quote = tag[i];
    if (quote === '"' || quote === "'") {
      const end = tag.indexOf(quote, i + 1);
      return end === -1 ? null : tag.slice(i + 1, end);
    }
    let end = i;
    while (end < tag.length && !/[\s>]/.test(tag[end]!)) end += 1;
    return tag.slice(i, end);
  }
  return null;
}

function scan(html: string, maxChars: number): Scan {
  const lower = html.toLowerCase();
  const out: string[] = [];
  let outLength = 0;
  let title: string | null = null;
  const anchors: Scan['anchors'] = [];
  let anchor: { href: string; text: string[]; title: string } | null = null;
  let inTitle: string[] | null = null;
  let i = 0;

  const emit = (piece: string) => {
    if (outLength >= maxChars) return;
    out.push(piece);
    outLength += piece.length;
  };
  const closeAnchor = () => {
    if (anchor) anchors.push({ href: anchor.href, text: anchor.text.join(' '), title: anchor.title });
    anchor = null;
  };

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    const textEnd = lt === -1 ? html.length : lt;
    if (textEnd > i) {
      const piece = html.slice(i, textEnd);
      emit(piece);
      if (anchor && anchor.text.length < 40) anchor.text.push(piece.slice(0, 400));
      if (inTitle && inTitle.length < 40) inTitle.push(piece.slice(0, 400));
    }
    if (lt === -1) break;

    if (lower.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    const gt = html.indexOf('>', lt + 1);
    if (gt === -1) {
      // No tag can close after this point: the rest is plain text.
      emit(html.slice(lt + 1));
      break;
    }
    const tag = html.slice(lt, gt + 1);
    const { name, closing } = tagName(tag);
    i = gt + 1;
    if (!name) {
      emit(' ');
      continue;
    }
    if (!closing && DROP.has(name)) {
      const end = lower.indexOf(`</${name}`, i);
      if (end === -1) break; // unclosed: everything after it belongs to it
      const close = html.indexOf('>', end);
      if (close === -1) break;
      i = close + 1;
      emit(' ');
      continue;
    }
    if (name === 'title') {
      if (closing) {
        if (inTitle && title === null) title = inTitle.join(' ');
        inTitle = null;
      } else {
        inTitle = [];
      }
    }
    if (name === 'a') {
      closeAnchor();
      if (!closing) anchor = { href: attribute(tag, 'href') ?? '', text: [], title: attribute(tag, 'title') ?? '' };
    }
    emit(BLOCK.has(name) ? '\n' : ' ');
  }
  closeAnchor();
  return { text: out.join(''), title, anchors };
}

const tidy = (text: string) => decodeEntities(text).replace(/\s+/g, ' ').trim();

function tidyText(raw: string, maxChars: number) {
  const text = decodeEntities(raw)
    .replace(/[ \t\f\v\r ]+/g, ' ')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return text.length > maxChars ? text.slice(0, maxChars) : text;
}

/** Readable text from HTML, with line breaks at block boundaries. Capped. */
/** Decodes one Cloudflare email-protection string: the first byte is the key, the rest are XORed with it. */
export function decodeCloudflareEmail(hex: string): string | null {
  if (!/^(?:[0-9a-f]{2}){4,160}$/i.test(hex)) return null;
  const key = parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16) ^ key);
  return /^[A-Za-z0-9._%+-]{1,64}@[A-Za-z0-9.-]{1,253}\.[A-Za-z]{2,24}$/.test(out) ? out : null;
}

/**
 * Many Zambian job boards sit behind Cloudflare, which hides email addresses as
 * "[email protected]" with the address encoded in the link or a data-cfemail attribute. The address
 * is public to every visitor; decoding it lets the scout offer the employer's own application
 * email instead of sending applicants through the board.
 */
export function revealProtectedEmails(html: string): string {
  return html
    .replace(/<a\b[^>]*href=["'][^"']*\/cdn-cgi\/l\/email-protection#([0-9a-f]+)["'][^>]*>[\s\S]{0,400}?<\/a>/gi, (whole, hex: string) => decodeCloudflareEmail(hex) ?? whole)
    .replace(/<(span|a)\b[^>]*data-cfemail=["']([0-9a-f]+)["'][^>]*>[\s\S]{0,400}?<\/\1>/gi, (whole, _tag: string, hex: string) => decodeCloudflareEmail(hex) ?? whole);
}

export function htmlToText(html: string, maxChars = 40_000): string {
  return tidyText(scan(revealProtectedEmails(html), maxChars * 2).text, maxChars);
}

export function pageTitle(html: string): string | null {
  const title = scan(html, 0).title;
  const clean = title ? tidy(title) : '';
  return clean || null;
}

const SKIP_EXTENSIONS = /\.(jpe?g|png|gif|webp|svg|ico|css|js|mp4|mp3|zip|rar|docx?|xlsx?|pptx?)$/i;
const SKIP_PATHS = /\/(wp-login|login|signin|sign-in|register|signup|cart|account|privacy|terms|cookie|contact|about|tag|author|feed)(\/|$)/i;

/** The site a host belongs to, good enough to keep links on the same organisation. */
export function siteOf(hostname: string): string {
  const parts = hostname.toLowerCase().replace(/^www\./, '').split('.');
  // Keep three labels for two-letter country second levels: unicef.org.zm, cbu.ac.zm
  const takeThree = parts.length >= 3 && /^(co|ac|gov|org|com|net|edu)$/.test(parts[parts.length - 2]!) && parts[parts.length - 1]!.length === 2;
  return parts.slice(takeThree ? -3 : -2).join('.');
}

function resolve(raw: string, base: URL): URL | null {
  const href = decodeEntities(raw.trim());
  if (!href || href.startsWith('#') || /^(mailto|tel|javascript|data):/i.test(href)) return null;
  try {
    const url = new URL(href, base);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    url.hash = '';
    return url;
  } catch {
    return null;
  }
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
  for (const anchor of scan(html, 0).anchors) {
    const url = resolve(anchor.href, base);
    if (!url || siteOf(url.hostname) !== site) continue;
    if (SKIP_EXTENSIONS.test(url.pathname) || SKIP_PATHS.test(url.pathname)) continue;
    const key = url.toString();
    if (key === base.toString() || seen.has(key)) continue;
    const text = tidy(anchor.text) || tidy(anchor.title);
    if (text.length < 4) continue;
    seen.add(key);
    links.push({ url: key, text: text.slice(0, 160) });
    if (links.length >= limit) break;
  }
  return links;
}

/** Every http(s) link target written as an <a href> on the page, any site (for checking apply links). */
export function linkTargets(html: string, pageUrl: string): Set<string> {
  const base = new URL(pageUrl);
  const targets = new Set<string>();
  for (const anchor of scan(html, 0).anchors) {
    const url = resolve(anchor.href, base);
    if (url) targets.add(url.toString());
  }
  return targets;
}
