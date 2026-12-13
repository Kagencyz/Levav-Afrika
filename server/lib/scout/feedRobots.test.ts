import { describe, expect, it } from 'vitest';
import { parseFeed } from './feed';
import { isAllowed, rulesFor } from './robots';

describe('parseFeed', () => {
  it('reads a WP Job Manager RSS job feed', () => {
    const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Job Search Zambia</title>
      <item><title>Universal Banker</title><link>https://jobsearchzm.com/job/universal-banker/</link>
        <pubDate>Sat, 12 Dec 2026 13:58:26 +0000</pubDate><description><![CDATA[<p>Bank</p>]]></description></item>
      <item><title><![CDATA[Accountant &amp; Finance Officer]]></title><link>https://jobsearchzm.com/job/accountant/</link></item>
      <item><title>Universal Banker</title><link>https://jobsearchzm.com/job/universal-banker/</link></item>
      <item><title>Bad link</title><link>javascript:alert(1)</link></item>
    </channel></rss>`;
    expect(parseFeed(xml, 'https://jobsearchzm.com/?feed=job_feed')).toEqual([
      { url: 'https://jobsearchzm.com/job/universal-banker/', title: 'Universal Banker', published: new Date('2026-12-12T13:58:26Z') },
      { url: 'https://jobsearchzm.com/job/accountant/', title: 'Accountant & Finance Officer', published: null },
    ]);
  });

  it('reads an Atom feed, preferring the alternate link', () => {
    const xml = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Legal Officer</title>
      <link rel="self" href="https://x.zm/self"/><link rel="alternate" href="/vacancies/legal-officer"/>
      <published>2026-12-10T08:00:00Z</published></entry></feed>`;
    expect(parseFeed(xml, 'https://x.zm/feed')).toEqual([
      { url: 'https://x.zm/vacancies/legal-officer', title: 'Legal Officer', published: new Date('2026-12-10T08:00:00Z') },
    ]);
  });

  it('says when a document is not a feed', () => {
    expect(parseFeed('<html><body>Jobs</body></html>', 'https://x.zm/')).toBeNull();
  });

  it('stays fast on hostile feeds', () => {
    const started = Date.now();
    parseFeed(`<rss>${'<item>'.repeat(200_000)}`, 'https://x.zm/feed');
    parseFeed(`<rss>${'<item><title>'.repeat(100_000)}</item>`, 'https://x.zm/feed');
    parseFeed(`<feed>${'<entry><link '.repeat(100_000)}</entry>`, 'https://x.zm/feed');
    expect(Date.now() - started).toBeLessThan(1_500);
  });
});

describe('robots.txt', () => {
  const robots = `
User-agent: *
Disallow: /private/
Disallow: /*?print=
Allow: /private/jobs/

User-agent: GPTBot
Disallow: /
`;
  it('follows the * group when nothing names the scout', () => {
    const rules = rulesFor(robots);
    expect(isAllowed(rules, '/jobs/accountant')).toBe(true);
    expect(isAllowed(rules, '/private/hr')).toBe(false);
    expect(isAllowed(rules, '/private/jobs/clerk')).toBe(true); // longer Allow wins
    expect(isAllowed(rules, '/jobs/clerk?print=1')).toBe(false); // wildcard
  });

  it('uses rules that name the scout over the * group', () => {
    const rules = rulesFor(`${robots}\nUser-agent: LevavJobScout\nDisallow: /jobs/\n`);
    expect(isAllowed(rules, '/jobs/accountant')).toBe(false);
    expect(isAllowed(rules, '/private/hr')).toBe(true);
  });

  it('treats an empty Disallow as allow-all and honours $', () => {
    expect(isAllowed(rulesFor('User-agent: *\nDisallow:\n'), '/anything')).toBe(true);
    const rules = rulesFor('User-agent: *\nDisallow: /*.pdf$\n');
    expect(isAllowed(rules, '/advert.pdf')).toBe(false);
    expect(isAllowed(rules, '/advert.pdf?x=1')).toBe(true);
  });

  it('refuses everything for a site that disallows all bots', () => {
    expect(isAllowed(rulesFor('User-agent: *\nDisallow: /\n'), '/countries/zambia')).toBe(false);
  });
});

describe('review fixes: feeds never invent links; robots matching (RFC 9309)', () => {
  it('uses an RSS guid only when it is a full permalink', () => {
    const xml = `<rss><channel>
      <item><title>Accountant</title><guid isPermaLink="false">12345</guid></item>
      <item><title>Clerk</title><guid isPermaLink='false'>https://jobs.example.zm/clerk</guid></item>
      <item><title>Driver</title><guid>/job/driver</guid></item>
      <item><title>Nurse</title><guid>https://jobs.example.zm/nurse</guid></item>
    </channel></rss>`;
    expect(parseFeed(xml, 'https://jobs.example.zm/feed')?.map((item) => item.url)).toEqual(['https://jobs.example.zm/nurse']);
  });

  it('matches the scout by product token, ignoring a version', () => {
    const rules = rulesFor('User-agent: LevavJobScout/1.0\nDisallow: /\n\nUser-agent: *\nAllow: /\n');
    expect(isAllowed(rules, '/jobs')).toBe(false);
  });

  it('does not treat another bot\'s group, or an empty agent line, as the scout\'s', () => {
    expect(isAllowed(rulesFor('User-agent: Levav\nDisallow: /\n'), '/jobs')).toBe(true);
    expect(isAllowed(rulesFor('User-agent:\nDisallow: /\n'), '/jobs')).toBe(true);
  });

  it('matches rules written with non-ASCII characters against encoded paths', () => {
    expect(isAllowed(rulesFor('User-agent: *\nDisallow: /emplois/é\n'), '/emplois/%C3%A9')).toBe(false);
  });

  it('compares percent-encoded and plain paths as equal', () => {
    const rules = rulesFor('User-agent: *\nDisallow: /vacancies/%7Eold\n');
    expect(isAllowed(rules, '/vacancies/~old')).toBe(false);
    expect(isAllowed(rulesFor('User-agent: *\nDisallow: /vacancies/~old\n'), '/vacancies/%7eold')).toBe(false);
  });

  it('treats a rate-limited robots.txt (429) as "not this run", not as allow-all', async () => {
    const { robotsChecker } = await import('./robots');
    const { FetchRefusedError } = await import('./fetchPage');
    const check = robotsChecker((async () => { throw new FetchRefusedError('http_error', 'busy', 429); }) as never);
    expect(await check('https://x.zm/jobs')).toBe('unavailable');
    const missing = robotsChecker((async () => { throw new FetchRefusedError('http_error', 'gone', 404); }) as never);
    expect(await missing('https://x.zm/jobs')).toBe('allowed');
  });
});
