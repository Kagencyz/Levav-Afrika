import { describe, expect, it, vi } from 'vitest';
import { JOBS_PER_REQUEST, findWords, grounded, jobSummary, matchAiConfig, profileVersion, readJobs, workSummary } from './readMatches.js';

const person = {
  names: ['Mutinta Phiri', null], headline: 'Mutinta Phiri, accounts clerk at Kabwata Traders', bio: 'Call 0977123456. I studied at Evelyn Hone College.', seniority: 'mid', skills: ['Reconciliation', 'Microsoft Excel'],
  experience: [{ title: 'Accounts Clerk', organisationName: 'Kabwata Traders', startYear: 2021, endYear: null, isCurrent: true, description: 'Reconcile three bank accounts every week at Kabwata Traders.' }],
  education: [{ qualification: 'Diploma', fieldOfStudy: 'Accountancy', institution: 'Evelyn Hone College' }],
};
const work = workSummary(person);
const job = (id: string, title: string, requirements: string) => jobSummary({ id, version: 'v', title, category: 'accounting-finance', seniority: 'mid', skills: ['Bank reconciliation'], requirements, description: 'Email hr@firm.co.zm' });
const jobs = [job('a', 'Bookkeeper', '- Prepare bank reconciliations\n- ZICA registration'), job('b', 'Nurse', '- Registered with the Nursing Council')];
const pick = { n: 1, fit: 'strong' as const, cv: 'Reconcile three bank accounts', job: 'Prepare bank reconciliations', check: 'ZICA registration' };

describe('matches read by AI', () => {
  it('sends work and nothing that says who the person is', () => {
    expect(JSON.stringify(work)).not.toMatch(/Mutinta|Phiri|Kabwata|Evelyn|0977/);
    expect(work.about).toBe('');
    expect(work.work[0]).toMatchObject({ title: 'Accounts Clerk', years: '2021 to now' });
    expect(JSON.stringify(jobs)).not.toContain('hr@firm');
  });
  it('keeps a pick only when both quotes are really there', () => {
    expect(grounded([pick], work, jobs)).toEqual([{ jobId: 'a', fit: 'strong', cv: pick.cv, job: pick.job, check: pick.check }, { jobId: 'b', fit: 'none' }]);
    for (const bad of [{ ...pick, cv: 'Chartered accountant' }, { ...pick, job: 'Ten years of audit' }, { ...pick, cv: 'Microsoft Excel' }, { ...pick, n: 9 }, { ...pick, cv: 'at (left out)' }, { ...pick, cv: 'to', job: 'to' }, { ...pick, job: 'reconciliations ZICA' }]) expect(grounded([bad], work, jobs).every((one) => one.fit === 'none')).toBe(true);
    // A gap that is not in the advert is dropped, and the match stays.
    expect(grounded([{ ...pick, check: 'A driving licence' }], work, jobs)[0]).toMatchObject({ fit: 'strong', check: null });
  });
  it('takes out employers, schools and contacts however they are written, and leaves ordinary words alone', () => {
    const sent = JSON.stringify(workSummary({
      ...person, headline: 'Field agent at MTN', bio: 'I am 34 years old, married and Catholic. I sew uniforms. Write to m at gmail dot com or www.mphiriworks.co.zm', skills: ['MTN mobile money', 'Banking'],
      experience: [], education: [{ qualification: 'BSc (CBU)', fieldOfStudy: null, institution: 'Copperbelt University' }, { qualification: 'Diploma', fieldOfStudy: null, institution: 'CBU' }, { qualification: 'Certificate', fieldOfStudy: null, institution: 'MTN' }],
    }));
    expect(sent).not.toMatch(/MTN|CBU|34|married|Catholic|gmail|mphiri/);
    expect(sent).toContain('I sew uniforms.');
    const jobs = [['Zambeef Products Plc', 'Packed meat at Zambeef'], ['Kabwata Traders', 'Sold for Kabwata   Traders'], ['Bank', 'Did banking and bankruptcy files'], ['University Teaching Hospital', 'Nursed at UTH']].map(([organisationName, description]) => ({ title: 'Worker', organisationName: organisationName!, startYear: 2020, endYear: null, isCurrent: true, description: description! }));
    const did = workSummary({ ...person, experience: jobs }).work.map((job) => job.did);
    expect(did).toEqual(['Packed meat at (left out)', 'Sold for (left out)', 'Did banking and bankruptcy files', 'Nursed at (left out)']);
  });
  it('quotes only what stands together, says something, and is not denied', () => {
    const fields = ['I can not drive heavy trucks. I repair brakes', 'Driver', 'Manager', '- ZICA registration\n- Able to travel'];
    expect(findWords('driver', fields)).toBe('Driver');
    expect(findWords('REPAIR, brakes!!', fields)).toBe('repair brakes');
    for (const bad of ['Driver Manager', 'drive heavy trucks', 'brakes', 'to', 'registration able', 'Excel', 'held since']) expect(findWords(bad, [...fields, 'Excel', 'Licence held since 2019'])).toBeNull();
  });
  it('keeps work with children, health, faith or passports in it, and drops only what is about the person', () => {
    const role = (title: string, description: string, organisationName = 'Mwansa') => ({ title, organisationName, startYear: 2020, endYear: null, isCurrent: true, description });
    const own = workSummary({ ...person, headline: 'Christian counsellor', skills: ['HIV counselling', 'Disability support', 'Caring for children'],
      education: [{ qualification: 'Diploma', fieldOfStudy: 'Christian Education', institution: 'X' }],
      experience: [role("Children's Nurse", 'Cared for 40 children a day. Ran HIV testing.'), role('HIV Counsellor', 'IT support and passport processing', 'Ipusukilo Traders'), role('Teacher', 'Health education in schools. Taught children aged 5 to 9. Single-handedly ran the female ward', 'Health Partners'),
        role('Clerk', 'Filed returns. I am 34 years old. Married with two children. Nationality: Zambian. I am a committed Christian. Mother of two. I have three children. Kept the stores.')] });
    expect(own.headline).toBe('Christian counsellor');
    expect(own.skills).toEqual(['HIV counselling', 'Disability support', 'Caring for children']);
    expect(own.studies).toEqual(['Diploma, Christian Education']);
    expect(own.work.map((job) => job.title)).toEqual(["Children's Nurse", 'HIV Counsellor', 'Teacher', 'Clerk']);
    expect(own.work.map((job) => job.did)).toEqual(['Cared for 40 children a day. Ran HIV testing.', 'IT support and passport processing', 'Health education in schools. Taught children aged 5 to 9. Single-handedly ran the female ward', 'Filed returns. Kept the stores.']);
  });
  const sent = (description: string) => workSummary({ ...person, experience: [{ title: 'Worker', organisationName: 'Mwansa', startYear: 2020, endYear: null, isCurrent: true, description }] }).work[0]!.did;
  it.each(['Gender-based violence counselling', 'Gender - based violence counselling', 'Faith-based outreach to schools', 'Age-appropriate lesson planning', 'Passport-control checks', 'Mother to child HIV transmission prevention', 'Parent to teacher meetings', 'Male and female ward care',
    'I am 12 years in mining', 'I have 40 children in my class', 'I have 3 children in my class with special needs', 'I am a Zambian qualified nurse with ICU experience', 'Supported people living with HIV', 'I am a Christian Education teacher', 'Age 5 to 9 class teaching', 'Passport processing', 'Access control and Excel reporting', 'Single point of contact for suppliers', 'Trained 10 year old pupils to swim'])('keeps the work in "%s"', (duty) => expect(sent(duty)).toBe(duty));
  it.each(['I am HIV positive', 'I suffer from epilepsy', 'I use a wheelchair', 'I have a physical disability', 'I am a born again Christian', 'I belong to the Bemba tribe', 'Religion Christian', 'I worship at a Catholic church', 'Date of birth 12 March 1990', 'DOB 12/03/1990', 'Gender female', 'Gender: Female', 'Nationality Zambian', 'Tribe: Bemba',
    'A 29-year-old graduate', 'Hardworking Christian lady, 27 years', 'I am 34', 'I am a 34 year old mother', 'I am Zambian', 'Mother of two', 'I have two children', 'Married', 'I am single and hardworking', 'Female, 34 years'])('leaves out "%s"', (line) => expect(sent(`Kept the stores. ${line}. Filed returns.`)).toBe('Kept the stores. Filed returns.'));
  it('never calls something missing when the profile has it', () => {
    const holder = workSummary({ ...person, skills: ['ZICA registration'] });
    expect(grounded([pick], holder, jobs)[0]).toMatchObject({ fit: 'strong', check: null });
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
