import http from 'node:http';
import type { AddressInfo } from 'node:net';
import zlib from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { FETCH_MAX_BYTES, FetchRefusedError, checkUrl, fetchPage, isBlockedAddress } from './fetchPage';
import { extractLinks, htmlToText, linkTargets, pageTitle } from './html';
import { applicationEmail, dateOnPage, numbersOnPage, resolvePicks, salaryEvidence, toDrafts, type AiVacancies } from './vacancy';

describe('isBlockedAddress', () => {
  it.each([
    '127.0.0.1', '10.1.2.3', '172.16.0.1', '172.31.255.255', '192.168.1.1', '169.254.169.254', '100.64.0.1',
    '0.0.0.0', '224.0.0.1', '255.255.255.255', '192.0.2.10', '::1', '::', 'fc00::1', 'fd12::1', 'fe80::1',
    '::ffff:10.0.0.1', '::ffff:127.0.0.1', '64:ff9b::a00:1', 'not-an-ip',
  ])('blocks %s', (address) => expect(isBlockedAddress(address)).toBe(true));

  it.each(['::7f00:1', '::127.0.0.1', '2002:7f00:1::', '2001:0:4136:e378::1', '100::1'])(
    'blocks IPv6 forms that embed or discard IPv4: %s', (address) => expect(isBlockedAddress(address)).toBe(true),
  );

  it.each(['41.72.100.1', '102.68.1.1', '8.8.8.8', '192.0.78.9', '172.32.0.1', '2001:4860:4860::8888'])(
    'allows public %s', (address) => expect(isBlockedAddress(address)).toBe(false),
  );
});

describe('checkUrl', () => {
  it('accepts ordinary public pages and drops the fragment', () => {
    expect(checkUrl('https://www.zaqa.gov.zm/zaqa-vacancies/#top').toString()).toBe('https://www.zaqa.gov.zm/zaqa-vacancies/');
  });
  it.each([
    'ftp://example.com/', 'file:///etc/passwd', 'javascript:alert(1)', 'https://user:pass@example.com/',
    'https://example.com:8080/', 'http://localhost/', 'http://intranet/', 'http://printer.local/', 'http://127.0.0.1/',
    'http://169.254.169.254/latest/meta-data/', 'http://[::1]/', 'http://10.0.0.5/', 'not a url',
  ])('refuses %s', (raw) => expect(() => checkUrl(raw)).toThrow(FetchRefusedError));

  it('never lets loopback through without the Vitest-only switch', () => {
    expect(() => checkUrl('http://127.0.0.1/')).toThrow(FetchRefusedError);
    expect(checkUrl('http://127.0.0.1/', { allowLoopbackForTests: true }).hostname).toBe('127.0.0.1');
  });
});

describe('fetchPage against a local server', () => {
  let server: http.Server;
  let base = '';
  beforeAll(async () => {
    server = http.createServer((req, res) => {
      const path = req.url ?? '/';
      if (path === '/page') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        return res.end('<html><title>Jobs</title><body><a href="/job/1">Accountant</a></body></html>');
      }
      if (path === '/gzip') {
        res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
        return res.end(zlib.gzipSync('<p>Compressed vacancy text</p>'));
      }
      if (path === '/bomb') {
        res.writeHead(200, { 'content-type': 'text/html', 'content-encoding': 'gzip' });
        return res.end(zlib.gzipSync(Buffer.alloc(FETCH_MAX_BYTES + 1024, 0x61)));
      }
      if (path === '/big') {
        res.writeHead(200, { 'content-type': 'text/html' });
        return res.end(Buffer.alloc(FETCH_MAX_BYTES + 10, 0x61));
      }
      if (path === '/to-metadata') {
        res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
        return res.end();
      }
      if (path === '/to-private-name') {
        res.writeHead(302, { location: 'http://localhost/secret' });
        return res.end();
      }
      if (path.startsWith('/loop')) {
        res.writeHead(302, { location: `/loop${path.length}` });
        return res.end();
      }
      if (path === '/image') {
        res.writeHead(200, { 'content-type': 'image/png' });
        return res.end(Buffer.from([1, 2, 3]));
      }
      if (path === '/slow') return setTimeout(() => res.end('late'), 2_000);
      if (path === '/drip') {
        res.writeHead(200, { 'content-type': 'text/html' });
        const timer = setInterval(() => res.write('<p>x</p>'), 100);
        res.on('close', () => clearInterval(timer));
        return undefined;
      }
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

  const get = (path: string, timeoutMs?: number) => fetchPage(`${base}${path}`, { allowLoopbackForTests: true, timeoutMs });

  it('is refused for loopback when the switch is off', async () => {
    await expect(fetchPage(`${base}/page`)).rejects.toMatchObject({ reason: expect.stringMatching(/bad_url|blocked_host/) });
  });

  it('reads HTML and gzip pages', async () => {
    const page = await get('/page');
    expect(page.kind).toBe('html');
    expect(page.body.toString()).toContain('Accountant');
    expect((await get('/gzip')).body.toString()).toContain('Compressed vacancy text');
  });

  it('stops oversized bodies, compressed or not', async () => {
    await expect(get('/big')).rejects.toMatchObject({ reason: 'too_large' });
    await expect(get('/bomb')).rejects.toMatchObject({ reason: 'too_large' });
  });

  it('re-checks every redirect and refuses private targets', async () => {
    await expect(get('/to-metadata')).rejects.toMatchObject({ reason: 'blocked_host' });
    await expect(get('/to-private-name')).rejects.toMatchObject({ reason: 'blocked_host' });
  });

  it('gives up after three redirects', async () => {
    await expect(get('/loop')).rejects.toMatchObject({ reason: 'too_many_redirects' });
  });

  it('refuses other content types, error statuses and slow pages', async () => {
    await expect(get('/image')).rejects.toMatchObject({ reason: 'wrong_type' });
    await expect(get('/missing')).rejects.toMatchObject({ reason: 'http_error' });
    await expect(get('/slow', 300)).rejects.toMatchObject({ reason: 'timeout' });
  });

  it('ends at the deadline even while the body keeps trickling in', async () => {
    const started = Date.now();
    await expect(get('/drip', 600)).rejects.toMatchObject({ reason: 'timeout' });
    expect(Date.now() - started).toBeLessThan(1_500);
  });
});

describe('html helpers stay fast on hostile pages (defect 2)', () => {
  it.each([
    ['many "<"', '<'.repeat(800_000)],
    ['unclosed scripts', '<script>'.repeat(100_000)],
    ['unclosed anchors', '<a href="/x">'.repeat(60_000)],
    ['unclosed comments', '<!--'.repeat(200_000)],
    ['unclosed titles', '<title>'.repeat(100_000)],
    ['entity-like runs', `&${'a'.repeat(800_000)}`],
    ['one giant tag', `<a ${'href '.repeat(150_000)}>`],
  ])('handles %s in well under a second', (_name, html) => {
    const started = Date.now();
    htmlToText(html);
    extractLinks(html, 'https://www.example.zm/');
    linkTargets(html, 'https://www.example.zm/');
    pageTitle(html);
    expect(Date.now() - started).toBeLessThan(1_000);
  });

  it('finds emails in a long page in linear time', () => {
    const started = Date.now();
    expect(applicationEmail(`${'a'.repeat(40_000)} hr@zaqa.gov.zm`).email).toBe('hr@zaqa.gov.zm');
    expect(Date.now() - started).toBeLessThan(500);
  });
});

describe('html helpers', () => {
  const html = `<html><head><title>Vacancies &amp; careers</title><script>var x = "<a href='/evil'>x</a>";</script></head>
    <body><nav><a href="/about">About us</a><a href="/login">Sign in</a></nav>
    <h1>Current vacancies</h1><p>Closing date: 4th December, 2026</p>
    <a href="/jobs/accountant-123">Senior Accountant &ndash; Lusaka</a>
    <a href="https://jobs.zaqa.gov.zm/apply/9">Legal Officer</a>
    <a href="https://facebook.com/share">Share on Facebook</a>
    <a href="/jobs/accountant-123#apply">Senior Accountant (again)</a>
    <a href="/files/advert.pdf">Download advert (PDF)</a>
    <a href="/logo.png">Logo</a><a href="mailto:hr@zaqa.gov.zm">Email HR</a></body></html>`;

  it('extracts readable text without scripts', () => {
    const text = htmlToText(html);
    expect(text).toContain('Senior Accountant – Lusaka');
    expect(text).toContain('Closing date: 4th December, 2026');
    expect(text).not.toContain('evil');
    expect(pageTitle(html)).toBe('Vacancies & careers');
  });

  it('keeps same-site advert links and drops navigation, files, other sites and repeats', () => {
    const links = extractLinks(html, 'https://www.zaqa.gov.zm/vacancies/');
    expect(links.map((link) => link.url)).toEqual([
      'https://www.zaqa.gov.zm/jobs/accountant-123',
      'https://jobs.zaqa.gov.zm/apply/9',
      'https://www.zaqa.gov.zm/files/advert.pdf',
    ]);
  });
});

describe('vacancy drafting checks', () => {
  const pageText = `ZAMBIA QUALIFICATIONS AUTHORITY
EMPLOYMENT OPPORTUNITY: LEGAL OFFICER (Permanent and Pensionable), Lusaka.
Salary: K12,500 - K15,000 per month.
Send applications to recruitments@zaqa.gov.zm or info@zaqa.gov.zm. Apply online at https://jobs.zaqa.gov.zm/apply/9
Closing date: 2026-12-20`;
  const base = {
    title: 'Legal Officer',
    employerName: 'Zambia Qualifications Authority',
    summary: 'You will advise the Authority on legal matters, draft and review contracts, and support compliance with the ZAQA Act across its work in Lusaka.',
    requirements: '- Law degree\n- Admitted to the bar',
    skills: ['Contract drafting', 'Compliance', 'Contract drafting'],
    category: 'legal',
    employmentType: 'full_time',
    workMode: 'on_site',
    seniority: 'mid',
    province: 'Lusaka',
    city: 'Lusaka',
    salaryMin: 12500,
    salaryMax: 15000,
    salaryPeriod: 'month',
    closingDate: '2026-12-20',
    applyBy: 'link' as 'link' | 'email' | 'unknown',
    applyUrl: 'https://jobs.zaqa.gov.zm/apply/9' as string | null,
  };
  const page = { url: 'https://www.zaqa.gov.zm/zaqa-vacancies/', text: pageText, raw: pageText, sourceName: 'ZAQA' };
  const now = new Date('2026-12-12T10:00:00Z');
  const draft = (overrides: Partial<typeof base> & Record<string, unknown>) => toDrafts({ vacancies: [{ ...base, ...overrides }] } as AiVacancies, page, now)[0]!;

  it('keeps facts the page states', () => {
    const result = draft({});
    expect(result).toMatchObject({
      employerName: 'Zambia Qualifications Authority', salaryMin: 12500, salaryMax: 15000, salaryPeriod: 'month',
      category: 'legal', province: 'Lusaka', applyMethod: 'external_url', applyUrl: 'https://jobs.zaqa.gov.zm/apply/9',
      closesAt: '2026-12-20', closed: false, skills: ['Contract drafting', 'Compliance'],
    });
    expect(result.warnings).toEqual([]);
  });

  it('removes a salary whose figures are not on the page (COMP-003)', () => {
    const result = draft({ salaryMin: 20000, salaryMax: 25000 });
    expect(result.salaryMin).toBeNull();
    expect(result.salaryMax).toBeNull();
    expect(result.salaryPeriod).toBeNull();
    expect(result.warnings).toContain('salary_removed');
  });

  it('uses the advert page when the stated link is not on it', () => {
    const result = draft({ applyUrl: 'https://phishing.example/apply' });
    expect(result.applyUrl).toBe(page.url);
  });

  it('chooses the application email from the page, never from the AI', () => {
    const result = draft({ applyBy: 'email', applyUrl: null });
    expect(result.applyMethod).toBe('email');
    expect(result.applyEmail).toBe('recruitments@zaqa.gov.zm');
    expect(result.applyUrl).toBeNull();
  });

  it('flags an employer the page does not name, and a closed advert', () => {
    const closedPage = { ...page, text: `${pageText}\nApplications for the earlier round closed on 30th November, 2026.` };
    const result = toDrafts({ vacancies: [{ ...base, employerName: 'Invented Holdings', closingDate: '2026-11-30' }] } as AiVacancies, closedPage, now)[0]!;
    expect(result.warnings).toContain('employer_not_found');
    expect(result.closed).toBe(true);
    expect(result.closesAt).toBeNull();
  });

  it('defaults unknown categories and flags them', () => {
    const result = draft({ category: 'astronaut', seniority: 'wizard' });
    expect(result.category).toBe('other');
    expect(result.seniority).toBe('mid');
    expect(result.warnings).toContain('fields_defaulted');
  });

  it('reads numbers with thousand separators', () => {
    expect(numbersOnPage('K12,500 or 1 200 000 and 2.5')).toEqual(new Set([12500, 1200000, 3]));
  });

  // Reviewer attack cases (DEFECTS_FOUND on 18bbdbb, defect 4): a number on the page is not a salary.
  it.each([
    ['a dollar salary', 'Salary: USD 4,500 per month.', 4500, null],
    ['a reference number', 'Vacancy ref 15000. Apply now.', 15000, null],
    ['a year and a head count', '2026 intake. 12 positions.', 12, 2026],
    ['phone digits', 'Call 0977 123 456 for details.', 123456, null],
  ])('removes %s', (_name, text, min, max) => {
    const result = toDrafts({ vacancies: [{ ...base, salaryMin: min, salaryMax: max }] } as AiVacancies, { ...page, text, raw: text }, now)[0]!;
    expect(result.salaryMin).toBeNull();
    expect(result.salaryMax).toBeNull();
    expect(result.warnings).toContain('salary_removed');
  });

  it('removes a Kwacha salary when the page states no pay period', () => {
    const text = 'Remuneration: K8,000 negotiable.';
    const result = toDrafts({ vacancies: [{ ...base, salaryMin: 8000, salaryMax: null, salaryPeriod: 'year' }] } as AiVacancies, { ...page, text, raw: text }, now)[0]!;
    expect(result.salaryMin).toBeNull();
    expect(result.salaryPeriod).toBeNull();
  });

  it('takes the pay period from the page, not from the AI', () => {
    const text = 'Salary ZMW 96,000 per annum.';
    expect(salaryEvidence(text, 96000)).toEqual({ kwacha: true, period: 'year' });
    expect(salaryEvidence('Pay: K 450 per day', 450)).toEqual({ kwacha: true, period: 'day' });
    expect(salaryEvidence('Pay: 3,500 kwacha monthly', 3500)).toEqual({ kwacha: true, period: 'month' });
    expect(salaryEvidence('Workshop 2026 for 3,500 people', 3500).kwacha).toBe(false);
  });

  // Re-review on a891343, defect 1: the period written closest to the figure wins.
  it.each([
    ['Salary: K96,000 per annum, paid monthly.', 'year'],
    ['Salary: K96,000 per annum. Prepare reports each month.', 'year'],
    ['Salary: K96,000 per annum (K8,000 per month).', 'year'],
    ['Monthly pay of K8,000 (K96,000 per annum).', 'month'],
  ])('reads the period nearest the figure in "%s"', (text, period) => {
    const value = text.includes('Monthly pay') ? 8000 : 96000;
    expect(salaryEvidence(text, value)).toEqual({ kwacha: true, period });
  });

  // Re-review on 8db545d: the period and the pay must be written in the figure's own sentence.
  it.each([
    ['annual leave in the next sentence', 'Basic salary: K9,500. Benefits: 24 days annual leave, medical cover.', 9500],
    ['monthly reports in the next sentence', 'Salary: K120,000. Prepare monthly management reports.', 120000],
    ['daily duties in the next sentence', 'Salary: K96,000. Daily stock reconciliations.', 96000],
    ['a monthly allowance in the next sentence', 'Salary: K96,000 (negotiable). Monthly transport allowance provided.', 96000],
    ['a housing allowance', 'Housing allowance K2,500 per month. Basic salary negotiable.', 2500],
    ['an application fee', 'Application fee: K150 per applicant. Paid monthly salary.', 150],
    ['a lunch allowance', 'Lunch allowance K50 per day. Salary as per scale.', 50],
    ['an allowance after the salary', 'Basic salary K10,000 plus housing allowance K2,000 per month.', 2000],
    ['a Malawi office figure', 'Salary: 450,000 kwacha per month (Malawi office).', 450000],
  ])('does not invent a salary from %s', (_name, text, value) => {
    expect(salaryEvidence(text, value).kwacha).toBe(false);
  });

  it.each([
    ['Salary range 12,500 to 15,000 kwacha monthly.', 12500, 'month'],
    ['Salary range 12,500 to 15,000 kwacha monthly.', 15000, 'month'],
    ['Salary: K12,500 to 15,000 per month', 15000, 'month'],
    ['Salary: K12,500 – K15,000 per month.', 12500, 'month'],
    ['Basic salary K10,000 per month plus housing allowance K2,000.', 10000, 'month'],
    ['Gross pay K12,500/month', 12500, 'month'],
    ['Remuneration: ZMW 180,000 p.a. Allowances payable.', 180000, 'year'],
  ])('keeps the real salary in "%s"', (text, value, period) => {
    expect(salaryEvidence(text, value)).toEqual({ kwacha: true, period });
  });

  it('stays fast when a figure repeats thousands of times', () => {
    const started = Date.now();
    for (const text of ['Salary K12500 '.repeat(3000), `Salary ${'K12,500 per month, '.repeat(2000)}`, '. '.repeat(20000)]) {
      salaryEvidence(text.slice(0, 40_000), 12500);
    }
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('removes a salary when the AI period disagrees with the page', () => {
    const text = 'Salary: K96,000 per annum.';
    const result = toDrafts({ vacancies: [{ ...base, salaryMin: 96000, salaryMax: null, salaryPeriod: 'month' }] } as AiVacancies, { ...page, text, raw: text }, now)[0]!;
    expect(result.salaryMin).toBeNull();
    expect(result.warnings).toContain('salary_removed');
  });

  // Re-review on a891343, defect 2: being near a currency word is not enough.
  it.each([
    ['a head count', 'Number of posts: 2. Salary: ZMW 15,000 per month', 2],
    ['years of experience', 'ZMW 8,500 per month. 3 years experience', 3],
    ['a year', 'Salary in kwacha per month on the 2026 Government scale', 2026],
    ['a grade', 'Salary ZMW per month, grade 12', 12],
    ['a reference number', 'Vacancy Ref: K 15000. Allowances paid monthly', 15000],
    ['a tender ID', 'Tender ZK-2026-0045. 45 days per month', 45],
    ['a phone number', 'Call 0977 123 456 for salary in kwacha per month', 123456],
  ])('does not take %s as a salary', (_name, text, value) => {
    expect(salaryEvidence(text, value).kwacha).toBe(false);
  });

  it('keeps a closing date only when the page writes it (invariant 9)', () => {
    const result = draft({ closingDate: '2027-03-01' });
    expect(result.closesAt).toBeNull();
    expect(result.warnings).toContain('closing_date_unclear');
    const at = new Date('2026-12-04T23:59:59Z');
    expect(dateOnPage('The closing date is 4th December, 2026.', at)).toBe(true);
    expect(dateOnPage('Closing: December 4, 2026', at)).toBe(true);
    expect(dateOnPage('Deadline 04/12/2026', at)).toBe(true);
    expect(dateOnPage('Closing date: 2026 12 04', at)).toBe(true);
    expect(dateOnPage('Posted 14 December 2026', at)).toBe(false);
  });

  it('accepts only a real link from the page as the apply link (defect 5)', () => {
    const html = '<script src="https://tracker.evil.example/p"></script><p>Details at https://www.unicef.org/zambia/careers today.</p><a href="https://careers.unicef.org/job/42">Apply</a>';
    const links = linkTargets(html, 'https://www.unicef.org/zambia/');
    const withHtml = (applyUrl: string) => toDrafts(
      { vacancies: [{ ...base, applyBy: 'link', applyUrl }] } as AiVacancies,
      { ...page, url: 'https://www.unicef.org/zambia/', text: htmlToText(html), raw: html, links },
      now,
    )[0]!.applyUrl;
    expect(withHtml('https://careers.unicef.org/job/42')).toBe('https://careers.unicef.org/job/42');
    expect(withHtml('https://tracker.evil.example/p')).toBe('https://www.unicef.org/zambia/');
    expect(withHtml('https://www.uni')).toBe('https://www.unicef.org/zambia/');
    expect(withHtml('https://')).toBe('https://www.unicef.org/zambia/');
  });

  it('prefers a recruitment address when several emails appear', () => {
    expect(applicationEmail('info@a.zm hr@a.zm')).toEqual({ email: 'hr@a.zm', certain: true });
    expect(applicationEmail('info@a.zm sales@a.zm')).toEqual({ email: 'info@a.zm', certain: false });
    expect(applicationEmail('no address')).toEqual({ email: null, certain: false });
  });

  it('keeps only picks that point at real links', () => {
    const links = [{ url: 'https://a.zm/1', text: 'Driver' }, { url: 'https://a.zm/2', text: 'Nurse' }];
    expect(resolvePicks({ adverts: [{ index: 1, title: 'Nurse' }, { index: 7, title: 'Ghost' }, { index: 1, title: 'Nurse' }] }, links))
      .toEqual([{ url: 'https://a.zm/2', title: 'Nurse' }]);
  });
});
