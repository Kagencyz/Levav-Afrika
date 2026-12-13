// PDR-0030: reads RSS 2.0 and Atom feeds into advert links. One forward pass
// with indexOf, like html.ts: time grows linearly with feed size, and a
// missing closing tag ends the scan instead of searching again.
import { decodeEntities } from './html.js';

export interface FeedItem { url: string; title: string; published: Date | null }

const MAX_ITEMS = 200;

function between(xml: string, lower: string, tag: string, from: number, end: number): string | null {
  const open = lower.indexOf(`<${tag}`, from);
  if (open === -1 || open >= end) return null;
  const openEnd = xml.indexOf('>', open);
  if (openEnd === -1 || openEnd >= end) return null;
  if (xml[openEnd - 1] === '/') return xml.slice(open, openEnd + 1); // self-closing (Atom <link href=… />)
  const close = lower.indexOf(`</${tag}>`, openEnd);
  if (close === -1 || close > end) return null;
  return xml.slice(openEnd + 1, close);
}

function text(raw: string | null): string {
  if (!raw) return '';
  const cdata = raw.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  const inner = cdata ? cdata[1]! : raw;
  return decodeEntities(inner.replace(/<[^>]{0,500}>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function atomLink(entry: string, lowerEntry: string): string {
  let from = 0;
  let fallback = '';
  while (from < entry.length) {
    const at = lowerEntry.indexOf('<link', from);
    if (at === -1) break;
    const end = entry.indexOf('>', at);
    if (end === -1) break;
    const tag = entry.slice(at, end + 1);
    const href = tag.match(/\bhref\s*=\s*["']([^"']{1,1000})["']/i)?.[1] ?? '';
    const rel = tag.match(/\brel\s*=\s*["']([^"']{1,40})["']/i)?.[1]?.toLowerCase() ?? 'alternate';
    if (href && rel === 'alternate') return href;
    if (href && !fallback) fallback = href;
    from = end + 1;
  }
  return fallback;
}

/**
 * An RSS <guid> is a link only when it says so: isPermaLink is not "false" and
 * the value is already a full http(s) address. It is never resolved against
 * the feed's address, so Levav never makes up a link the feed does not contain.
 */
function permalinkGuid(entry: string, lowerEntry: string): string {
  const open = lowerEntry.indexOf('<guid');
  if (open === -1) return '';
  const openEnd = entry.indexOf('>', open);
  if (openEnd === -1) return '';
  const tag = entry.slice(open, openEnd + 1);
  if (/\bispermalink\s*=\s*["']\s*false\s*["']/i.test(tag)) return '';
  const value = text(between(entry, lowerEntry, 'guid', 0, entry.length));
  return /^https?:\/\//i.test(value) ? value : '';
}

function date(raw: string): Date | null {
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Items of an RSS or Atom feed, http(s) links only, de-duplicated. Returns null if this is not a feed. */
export function parseFeed(xml: string, feedUrl: string): FeedItem[] | null {
  const lower = xml.toLowerCase();
  const isRss = lower.includes('<rss') || lower.includes('<rdf:rdf');
  const isAtom = lower.includes('<feed');
  if (!isRss && !isAtom) return null;
  const tag = isRss ? 'item' : 'entry';
  const base = new URL(feedUrl);
  const items: FeedItem[] = [];
  const seen = new Set<string>();
  let from = 0;
  while (items.length < MAX_ITEMS) {
    const open = lower.indexOf(`<${tag}`, from);
    if (open === -1) break;
    const close = lower.indexOf(`</${tag}>`, open);
    if (close === -1) break;
    const entry = xml.slice(open, close);
    const lowerEntry = lower.slice(open, close);
    from = close + tag.length + 3;
    const title = text(between(entry, lowerEntry, 'title', 0, entry.length));
    const rawLink = isRss ? text(between(entry, lowerEntry, 'link', 0, entry.length)) || permalinkGuid(entry, lowerEntry) : atomLink(entry, lowerEntry);
    // No link means no advert: an empty value must never resolve to the feed's own address.
    if (!rawLink.trim()) continue;
    let url: URL;
    try {
      url = new URL(decodeEntities(rawLink.trim()), base);
    } catch {
      continue;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') continue;
    url.hash = '';
    const key = url.toString();
    if (seen.has(key) || title.length < 3) continue;
    seen.add(key);
    const published = date(text(between(entry, lowerEntry, isRss ? 'pubdate' : 'published', 0, entry.length)) || text(between(entry, lowerEntry, 'updated', 0, entry.length)));
    items.push({ url: key, title: title.slice(0, 300), published });
  }
  return items;
}
