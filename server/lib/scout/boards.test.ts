import { describe, expect, it } from 'vitest';
import { boardFor, boardJob, boardJobs } from './boards';
import { checkAdvert } from './freshness';
import { FetchRefusedError, type fetchPage } from './fetchPage';
import { readyToPublish, toDrafts } from './vacancy';

const kobold = {
  id: 4766528005, title: '2027 KoBold Zambia Graduate Internship Programme', company_name: 'KoBold Metals Zambia',
  absolute_url: 'https://job-boards.greenhouse.io/zambold/jobs/4766528005?gh_jid=4766528005', location: { name: 'Lusaka' },
  application_deadline: '2027-01-04T21:59:00Z',
  content: '&lt;h3&gt;About the Internship Program&lt;/h3&gt;&lt;p&gt;A 12-month programme for Zambian graduates.&lt;/p&gt;',
};

describe('hiring systems', () => {
  it('recognises boards and single adverts, and nothing else', () => {
    expect(boardFor('https://job-boards.greenhouse.io/zambold')).toMatchObject({ system: 'greenhouse', jobId: null, dataUrl: 'https://boards-api.greenhouse.io/v1/boards/zambold/jobs' });
    expect(boardFor('https://job-boards.greenhouse.io/zambold/jobs/4766528005')).toMatchObject({ jobId: '4766528005', dataUrl: 'https://boards-api.greenhouse.io/v1/boards/zambold/jobs/4766528005' });
    expect(boardFor('https://jobs.lever.co/apolloagriculture/?commitment=Full+Time')?.dataUrl).toBe('https://api.lever.co/v0/postings/apolloagriculture?mode=json');
    expect(boardFor('https://jobs.smartrecruiters.com/RHG/744000130743435-executive-chef')).toMatchObject({ jobId: '744000130743435', dataUrl: 'https://api.smartrecruiters.com/v1/companies/RHG/postings/744000130743435' });
    expect(boardFor('https://apply.workable.com/topfloor-1/?lng=en')).toMatchObject({ system: 'workable', company: 'topfloor-1', jobId: null });
    expect(boardFor('https://apply.workable.com/access-bank/j/057EC3AA1D/')?.jobId).toBe('057EC3AA1D');
    for (const other of ['https://gozambiajobs.com/', 'http://jobs.lever.co/x', 'https://jobs.lever.co.evil.test/x', 'https://job-boards.greenhouse.io/', 'https://job-boards.greenhouse.io/a%2Fb', 'nonsense']) expect(boardFor(other), other).toBeNull();
  });

  it('reads the KoBold board: only jobs in Zambia, each at one lasting address', () => {
    const board = boardFor('https://job-boards.greenhouse.io/zambold')!;
    const jobs = boardJobs(board, JSON.stringify({ jobs: [kobold, kobold,
      { ...kobold, id: 2, title: 'Data Scientist', location: { name: 'Remote' } },
      { ...kobold, id: 3, title: 'Geologist', location: { name: 'Toronto, Canada' } },
      { ...kobold, id: 4, title: 'Engineer', company_name: 'KoBold Metals', location: { name: 'Remote' } },
    ] }))!;
    expect(jobs.map((j) => [j.title, j.url])).toEqual([
      [kobold.title, 'https://job-boards.greenhouse.io/zambold/jobs/4766528005'],
      ['Data Scientist', 'https://job-boards.greenhouse.io/zambold/jobs/2'],
    ]);
  });

  it('turns one advert into a draft with the employer’s own title, deadline and apply page', () => {
    const board = boardFor('https://job-boards.greenhouse.io/zambold/jobs/4766528005')!;
    const job = boardJob(board, JSON.stringify(kobold))!;
    expect(job.text).toContain('Application deadline: 2027-01-04');
    expect(job.text).toContain('A 12-month programme for Zambian graduates.');
    expect(job.text).not.toContain('<');
    const [draft, ...more] = toDrafts({ vacancies: [
      { title: 'Something the AI wrote', employerName: 'Wrong Ltd', summary: 'x'.repeat(100), skills: [], category: 'engineering', employmentType: 'internship', workMode: 'on_site', seniority: 'entry', province: 'Lusaka', closingDate: '2027-01-04', applyBy: 'email', applyUrl: 'https://elsewhere.test/', salaryMentioned: false },
      { title: 'Second', skills: [] },
    ] } as never, { url: job.url, text: job.text, raw: job.text, sourceName: 'KoBold Metals Zambia', board: job }, new Date('2026-12-26T10:00:00Z'));
    expect(more).toHaveLength(0);
    expect(draft).toMatchObject({ title: kobold.title, employerName: 'KoBold Metals Zambia', closesAt: '2027-01-04', applyMethod: 'external_url', applyUrl: job.url });
    expect(draft!.warnings).not.toContain('employer_not_found');
  });

  it('reads Lever, SmartRecruiters and Workable', () => {
    const lever = boardJobs(boardFor('https://jobs.lever.co/apolloagriculture')!, JSON.stringify([
      { id: '0b7a7f0e-0000-4000-8000-000000000001', text: 'Manager - Credit', hostedUrl: 'https://jobs.lever.co/apolloagriculture/0b7a7f0e-0000-4000-8000-000000000001', categories: { location: 'Lusaka', commitment: 'Full Time' }, descriptionPlain: 'Lead credit.', lists: [{ text: 'You will', content: '<li>Lead</li>' }] },
      { id: '0b7a7f0e-0000-4000-8000-000000000002', text: 'Nairobi role', hostedUrl: 'https://jobs.lever.co/apolloagriculture/0b7a7f0e-0000-4000-8000-000000000002', categories: { location: 'Nairobi' } },
    ]))!;
    expect(lever).toHaveLength(1);
    expect(lever[0]).toMatchObject({ employer: null, title: 'Manager - Credit' });
    expect(lever[0]!.text).toContain('Lead');

    const smart = boardJobs(boardFor('https://careers.smartrecruiters.com/RHG')!, JSON.stringify({ content: [{ id: '744000130743435', name: 'Executive Chef', company: { name: 'Radisson Hotel Group' }, location: { city: 'Lusaka', country: 'zm' } }] }))!;
    expect(smart[0]).toMatchObject({ url: 'https://jobs.smartrecruiters.com/RHG/744000130743435', employer: 'Radisson Hotel Group' });

    const widget = JSON.stringify({ name: 'TopFloor', jobs: [{ title: 'Store Manager', shortcode: 'ABCDEF1234', city: 'Lusaka', country: 'Zambia', description: '<p>Run the store.</p>' }, { title: 'Other', shortcode: 'ABCDEF9999', city: 'Harare', country: 'Zimbabwe' }] });
    const work = boardJobs(boardFor('https://apply.workable.com/topfloor-1/')!, widget)!;
    expect(work.map((j) => j.url)).toEqual(['https://apply.workable.com/topfloor-1/j/ABCDEF1234/']);
    expect(boardJob(boardFor(work[0]!.url)!, widget)).toMatchObject({ title: 'Store Manager', employer: 'TopFloor' });
  });

  it('takes the deadline and employer from the data, never from the AI', () => {
    const board = boardFor('https://job-boards.greenhouse.io/zambold/jobs/4766528005')!;
    const draft = (over: object, closingDate: string | null) => {
      const job = boardJob(board, JSON.stringify({ ...kobold, content: 'Starts 2027-03-01', ...over }))!;
      return toDrafts({ vacancies: [{ title: 'x', employerName: 'Wrong Ltd', summary: 'x'.repeat(100), skills: [], category: 'engineering', employmentType: 'internship', workMode: 'on_site', seniority: 'entry', closingDate, applyBy: 'link', salaryMentioned: false }] } as never,
        { url: job.url, text: job.text, raw: job.text, sourceName: 'Go Zambia Jobs', board: job }, new Date('2026-12-26T10:00:00Z'))[0]!;
    };
    for (const said of [null, '2027-03-01']) expect(draft({ application_deadline: '2026-12-01T21:59:00Z' }, said)).toMatchObject({ closed: true, closesAt: null });
    expect(draft({}, '2027-03-01').closesAt).toBe('2027-01-04');
    expect(draft({ application_deadline: null }, '2027-03-01').warnings).toContain('closing_date_unclear');
    for (const odd of ['31/12/2026', 'soon', 5, '2027-02-30']) expect(draft({ application_deadline: odd }, null).warnings, String(odd)).toContain('closing_date_unclear');
    expect(draft({ company_name: '' }, null)).toMatchObject({ employerName: '', warnings: expect.arrayContaining(['employer_not_found']) });
    expect(draft({ location: { name: 'Toronto' } }, null).warnings).toContain('place_check');
  });

  it('returns only the advert asked for, at an address it builds itself', () => {
    expect(boardJob(boardFor('https://job-boards.greenhouse.io/zambold/jobs/9')!, JSON.stringify(kobold))).toBeNull();
    const id = '0b7a7f0e-0000-4000-8000-000000000001';
    expect(boardJob(boardFor(`https://jobs.eu.lever.co/acme/${id}`)!, JSON.stringify({ id, text: 'Clerk', country: 'ZM', hostedUrl: 'https://user:pw@jobs.lever.co/other/x' }))?.url).toBe(`https://jobs.eu.lever.co/acme/${id}`);
  });

  it('knows Zambian places from places that only sound like them', () => {
    const board = boardFor('https://job-boards.greenhouse.io/x')!;
    const kept = (name: string) => boardJobs(board, JSON.stringify({ jobs: [{ id: 1, title: 'Clerk', company_name: 'Acme', location: { name } }] }))!.length === 1;
    for (const place of ['Lusaka', 'Zambia', 'Lusaka, Zambia', 'Kitwe / Ndola', 'Mansa', 'Lusaka (Hybrid)', 'Kitwe, Copperbelt Province', 'Nairobi, Kenya; Lusaka, Zambia', 'Lusaka Office', 'Greater Lusaka', 'Lusaka, ZM', 'Lusaka-Zambia', 'Anywhere in Zambia']) expect(kept(place), place).toBe(true);
    for (const place of ['Kasama, Ibaraki, Japan', 'Choma, Japan', 'Livingstone, Montana, USA', 'Lusaka Street, Pretoria', 'Remote (not Zambia)', 'Remote', '']) expect(kept(place), place).toBe(false);
  });

  it('says so when a reply is not a job list', () => {
    const board = boardFor('https://job-boards.greenhouse.io/zambold')!;
    for (const bad of ['', 'null', '[]', '{"error":"x"}', '<html>']) expect(boardJobs(board, bad)).toBeNull();
    expect(boardJobs(board, '{"jobs":[null,{"id":"../x","title":"Bad"},{"title":"No id","location":{"name":"Lusaka"}}]}')).toEqual([]);
  });

  it('knows when a job has gone, even though its page still answers', async () => {
    const reply = (body: string) => (async () => ({ url: '', kind: 'json', body: Buffer.from(body) })) as unknown as typeof fetchPage;
    const gone = (async () => { throw new FetchRefusedError('http_error', 'x', 404); }) as unknown as typeof fetchPage;
    expect((await checkAdvert('https://job-boards.greenhouse.io/zambold/jobs/1', gone)).kind).toBe('missing');
    expect((await checkAdvert('https://job-boards.greenhouse.io/zambold/jobs/1', reply('{}'))).kind).toBe('reachable');
    const workable = 'https://apply.workable.com/topfloor-1/j/ABCDEF1234/';
    expect((await checkAdvert(workable, reply('{"jobs":[{"shortcode":"ABCDEF1234","title":"Store Manager"}]}'))).kind).toBe('reachable');
    expect((await checkAdvert(workable, reply('{"jobs":[{"shortcode":"ABCDEF1234","headline":"title field renamed"}]}'))).kind).toBe('reachable');
    expect((await checkAdvert(workable, reply('{"jobs":[{"shortcode":"ABCDEF9999","title":"Another"}]}'))).kind).toBe('missing');
    for (const unclear of ['oops', '{"jobs":[]}', '{"error":"maintenance","jobs":[{"shortcode":"ABCDEF9999"}]}', '{"jobs":[{"code":"ABCDEF1234"}]}']) {
      expect((await checkAdvert(workable, reply(unclear))).kind, unclear).toBe('unreachable');
    }
  });
});

describe('ready to publish', () => {
  const now = new Date('2026-12-26T10:00:00Z');
  const draft = { warnings: [], closed: false, closesAt: null };
  it('needs no warnings, an open deadline and a recent reading', () => {
    expect(readyToPublish(draft, now, now)).toBe(true);
    expect(readyToPublish({ ...draft, warnings: ['salary_check'] }, now, now)).toBe(false);
    expect(readyToPublish({ ...draft, closed: true }, now, now)).toBe(false);
    expect(readyToPublish({ ...draft, closesAt: '2026-12-26' }, now, now)).toBe(true);
    expect(readyToPublish({ ...draft, closesAt: '2026-12-25' }, now, now)).toBe(false);
    expect(readyToPublish(draft, new Date('2026-12-10T10:00:00Z'), now)).toBe(false);
  });
});
