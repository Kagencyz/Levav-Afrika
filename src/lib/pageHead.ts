// A relative path, because vite.config.ts reads this file too.
import { SITE } from '../../server/lib/publicPages';

/**
 * What search engines and shared links are told about each page (PDR-0060). Pages not in publicPages.ts belong
 * to one person or are a step in a task, so search engines are asked to leave them out.
 */
export interface Head { title: string; description: string; path: string; index: boolean }

const attribute = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** The same head written into a page at build time, for readers that do not run scripts. */
export function writeHead(html: string, head: Head): string {
  const meta = (page: string, name: string, value: string) => page.replace(new RegExp(`(<meta (?:name|property)="${name}" content=")[^"]*"`), (_all, start: string) => `${start}${attribute(value)}"`);
  let page = html.replace(/<title>[^<]*<\/title>/, () => `<title>${attribute(head.title)}</title>`);
  for (const [name, value] of [['description', head.description], ['og:title', head.title], ['og:description', head.description], ['og:url', SITE + head.path]] as const) page = meta(page, name, value);
  return page.replace(/(<link rel="canonical" href=")[^"]*"/, (_all, start: string) => `${start}${SITE}${attribute(head.path)}"`);
}

/** The head without the page's address, for the file that many pages share. */
export function withoutAddress(html: string): string {
  return html.replace(/\s*<link rel="canonical"[^>]*>/, '').replace(/\s*<meta property="og:url"[^>]*>/, '');
}

export function setHead(head: Head): void {
  const element = (tag: 'meta' | 'link', name: string, value: string) => {
    const found = document.querySelector(`${tag}[${name}="${value}"]`);
    if (found) return found;
    const made = document.createElement(tag);
    made.setAttribute(name, value);
    document.head.append(made);
    return made;
  };
  document.title = head.title;
  element('meta', 'name', 'description').setAttribute('content', head.description);
  element('meta', 'property', 'og:title').setAttribute('content', head.title);
  element('meta', 'property', 'og:description').setAttribute('content', head.description);
  element('meta', 'property', 'og:url').setAttribute('content', SITE + head.path);
  element('link', 'rel', 'canonical').setAttribute('href', SITE + head.path);
  if (head.index) document.querySelector('meta[name="robots"]')?.remove();
  else element('meta', 'name', 'robots').setAttribute('content', 'noindex');
}
