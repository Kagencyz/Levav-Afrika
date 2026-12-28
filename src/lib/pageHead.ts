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

export function setHead(head: Head): void {
  const put = (selector: string, value: string) => document.querySelector(selector)?.setAttribute('content', value);
  document.title = head.title;
  put('meta[name="description"]', head.description);
  put('meta[property="og:title"]', head.title);
  put('meta[property="og:description"]', head.description);
  put('meta[property="og:url"]', SITE + head.path);
  document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE + head.path);
  let robots = document.querySelector('meta[name="robots"]');
  if (head.index) robots?.remove();
  else {
    if (!robots) { robots = document.createElement('meta'); robots.setAttribute('name', 'robots'); document.head.append(robots); }
    robots.setAttribute('content', 'noindex');
  }
}
