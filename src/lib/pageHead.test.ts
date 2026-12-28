import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { enZM } from '@/copy/locales/en-ZM';
import { PUBLIC_PAGES } from '@api/lib/publicPages';
import { withoutAddress, writeHead } from './pageHead';

const shell = readFileSync('index.html', 'utf8');

describe('what search engines are told (PDR-0060)', () => {
  it('gives every public page its own title and description, short enough to be shown', () => {
    const titles = Object.values(PUBLIC_PAGES).map((page) => enZM[`seo.${page}.title`]);
    const descriptions = Object.values(PUBLIC_PAGES).map((page) => enZM[`seo.${page}.description`]);
    expect(new Set(titles).size).toBe(titles.length);
    expect(new Set(descriptions).size).toBe(descriptions.length);
    for (const title of titles) expect(title.length).toBeLessThanOrEqual(60);
    for (const description of descriptions) expect(description.length).toBeLessThanOrEqual(160);
  });
  it('writes them into the page, safely', () => {
    const html = writeHead(shell, { title: 'A "B" <C> & $1', description: 'D "quoted" $&', path: '/about', index: true });
    expect(html).toContain('<title>A &quot;B&quot; &lt;C> &amp; $1</title>');
    expect(html).toContain('<meta name="description" content="D &quot;quoted&quot; $&amp;" />');
    expect(html).toContain('<link rel="canonical" href="https://www.levavtalent.com/about"');
    expect(html).toContain('<meta property="og:url" content="https://www.levavtalent.com/about"');
    expect(html.match(/content=""/g)).toBeNull();
  });
  it('leaves the address off the file many pages share, so a job never claims to be the home page', () => {
    const shared = withoutAddress(shell);
    expect(shared).not.toMatch(/canonical|og:url/);
    expect(shared).toContain('<title>');
  });
  it('leads with what Levav does, not with a list of jobs', () => {
    expect(enZM['seo.home.title']).not.toMatch(/jobs/i);
    expect(enZM['seo.home.description'].indexOf('Levav 28')).toBeLessThan(enZM['seo.home.description'].indexOf('jobs'));
  });
});
