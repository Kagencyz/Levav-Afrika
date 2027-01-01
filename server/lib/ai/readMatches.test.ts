import { describe, expect, it, vi } from 'vitest';
import { JOBS_PER_REQUEST, grounded, jobSummary, matchAiConfig, profileVersion, readJobs, workSummary } from './readMatches.js';

const person = {
  names: ['Mutinta Phiri', null], headline: 'Mutinta Phiri, accounts clerk at Kabwata Traders', bio: 'Call 0977123456. I studied at Evelyn Hone College.', seniority: 'mid', skills: ['Reconciliation', 'Microsoft Excel'],
  experience: [{ title: 'Accounts Clerk', organisationName: 'Kabwata Traders', startYear: 2021, endYear: null, isCurrent: true, description: 'Reconcile three bank accounts every week at Kabwata Traders.' }],
  education: [{ qualification: 'Diploma', fieldOfStudy: 'Accountancy', institution: 'Evelyn Hone College' }],
};
const work = workSummary(person);
const job = (id: string, title: string, requirements: string) => jobSummary({ id, title, category: 'accounting-finance', seniority: 'mid', skills: ['Bank reconciliation'], requirements, description: 'Email hr@firm.co.zm' });
const jobs = [job('a', 'Bookkeeper', '- Prepare bank reconciliations\n- ZICA registration'), job('b', 'Nurse', '- Registered with the Nursing Council')];
const pick = { n: 1, fit: 'strong' as const, cv: 'Reconcile three bank accounts', job: 'Prepare bank reconciliations', check: 'ZICA registration' };

describe('matches read by AI', () => {
  it('sends work and nothing that says who the person is', () => {
    expect(JSON.stringify(work)).not.toMatch(/Mutinta|Phiri|Kabwata|Evelyn|0977/);
    expect(work.work[0]).toMatchObject({ title: 'Accounts Clerk', years: '2021 to now' });
    expect(JSON.stringify(jobs)).not.toContain('hr@firm');
  });
  it('keeps a pick only when both quotes are really there', () => {
    expect(grounded([pick], work, jobs)).toEqual([{ jobId: 'a', fit: 'strong', cv: pick.cv, job: pick.job, check: pick.check }, { jobId: 'b', fit: 'none' }]);
    for (const bad of [{ ...pick, cv: 'Chartered accountant' }, { ...pick, job: 'Ten years of audit' }, { ...pick, cv: 'Microsoft Excel' }, { ...pick, n: 9 }, { ...pick, cv: 'at an employer' }]) expect(grounded([bad], work, jobs).every((one) => one.fit === 'none')).toBe(true);
    // A gap that is not in the advert is dropped, and the match stays.
    expect(grounded([{ ...pick, check: 'A driving licence' }], work, jobs)[0]).toMatchObject({ fit: 'strong', check: null });
  });
  it('changes version with the work, not with the name', () => {
    expect(profileVersion(workSummary({ ...person, names: ['Someone Else', 'Mutinta Phiri'] }))).toBe(profileVersion(work));
    expect(profileVersion(workSummary({ ...person, skills: ['Payroll'] }))).not.toBe(profileVersion(work));
  });
  it('reads in groups, and one failed group does not lose the others', async () => {
    const many = Array.from({ length: JOBS_PER_REQUEST + 5 }, (_, i) => job(`j${i}`, 'Bookkeeper', '- Prepare bank reconciliations'));
    const answer = (status: number) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ picks: [pick] }) }], stop_reason: 'end_turn', usage: { input_tokens: 1, output_tokens: 1 } }), { status });
    const config = matchAiConfig({ ANTHROPIC_API_KEY: 'x' });
    const fetchImpl = vi.fn(async (_url: string, init: { body: string }) => answer(JSON.parse(JSON.parse(init.body).messages[0].content).jobs.length === 5 ? 500 : 200));
    const read = await readJobs(work, many, { config, fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(read).toHaveLength(JOBS_PER_REQUEST);
    expect(read.filter((one) => one.fit !== 'none')).toHaveLength(1);
    await expect(readJobs(work, many, { config, fetchImpl: (async () => answer(500)) as unknown as typeof fetch })).rejects.toThrow();
  });
});
