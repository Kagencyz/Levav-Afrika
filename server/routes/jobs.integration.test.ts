/**
 * Jobs MVP integration tests against a real, fully migrated Postgres,
 * connecting as the restricted `levav_app` role — so grants, RLS policies,
 * check constraints and unique indexes are all exercised for real.
 *
 * Runs only when JOBS_IT_DATABASE_URL (levav_app) and JOBS_IT_ADMIN_URL
 * (superuser, for fixtures) are set. See scripts/jobs-db-test.sh.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const appUrl = process.env.JOBS_IT_DATABASE_URL;
const adminUrl = process.env.JOBS_IT_ADMIN_URL;
const enabled = Boolean(appUrl && adminUrl);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { jobsRouter } from './jobs.js';
// The charging rules stay tested for the day the free pilot ends (PDR-0041); one test covers the pilot.
process.env.LEVAV_FREE_PILOT = 'off';
import { talentRouter } from './talent.js';

type Access = 'standard' | 'admin';
interface Person { userId: string; email: string; accessLevel: Access }

const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;
const people: Record<string, Person> = {};
const orgs: Record<string, string> = {};

function as(person: Person | null) {
  return jobsRouter.createCaller({ user: person, session: {} });
}

async function createPerson(key: string, accessLevel: Access = 'standard') {
  const email = `${key}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ name: `Test ${key}` })],
  );
  const id = rows[0]!.id;
  if (accessLevel === 'admin') await admin!.query(`update public.users set access_level = 'admin' where id = $1`, [id]);
  people[key] = { userId: id, email, accessLevel };
  return people[key]!;
}

async function makeTalent(key: string, vetting: 'draft' | 'pending' | 'vetted' = 'vetted') {
  await admin!.query(
    `insert into public.talents (user_id, name, headline, province, phone, skills, vetting_status, open_to_employers)
     values ($1, $2, 'Test headline', 'Lusaka', '+260 977 000000', '["a","b","c"]', $3, true)`,
    [people[key]!.userId, `Test ${key}`, vetting],
  );
}

async function createOrg(key: string, ownerKey: string, verification: 'pending' | 'verified') {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.organizations (name, organization_type, verification_status)
     values ($1, 'company', $2) returning id`,
    [`${key} Ltd`, verification],
  );
  const orgId = rows[0]!.id;
  await admin!.query(
    `insert into public.organization_members (organization_id, user_id, org_role, status, joined_at)
     values ($1, $2, 'owner', 'active', now())`,
    [orgId, people[ownerKey]!.userId],
  );
  orgs[key] = orgId;
  return orgId;
}

const baseJob = {
  title: 'Senior Accountant',
  description:
    'Prepare monthly management accounts, reconcile ledgers and lead the year-end audit for a growing Lusaka distributor. '
    + 'You will work closely with the finance director.',
  requirements: 'ZICA or ACCA, five years in practice.',
  skills: ['IFRS', 'Pastel', 'Excel'],
  category: 'accounting-finance' as const,
  employmentType: 'full_time' as const,
  workMode: 'on_site' as const,
  seniority: 'senior' as const,
  province: 'Lusaka' as const,
  city: 'Lusaka',
  salaryMin: 18000,
  salaryMax: 25000,
  salaryPeriod: 'month' as const,
  applyMethod: 'levav' as const,
  noFeeAttestation: true as const,
};

describe.runIf(enabled)('jobs router against Postgres as levav_app', () => {
  let pendingJobId = '';
  let verifiedJobId = '';
  let applicationId = '';

  beforeAll(async () => {
    await createPerson('admin', 'admin');
    await createPerson('pendingOwner');
    await createPerson('verifiedOwner');
    await createPerson('seeker');
    await createPerson('stranger');
    await createPerson('unvetted');
    await makeTalent('seeker', 'vetted');
    await makeTalent('unvetted', 'pending');
    await createOrg('Pending', 'pendingOwner', 'pending');
    await createOrg('Verified', 'verifiedOwner', 'verified');
  });

  afterAll(async () => {
    await admin?.end();
  });

  it('refuses to post without an organisation, and requires the no-fee attestation', async () => {
    await expect(as(people.stranger!).create(baseJob)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      as(people.verifiedOwner!).create({ ...baseJob, noFeeAttestation: false as unknown as true }),
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(as(null).create(baseJob)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('holds unverified employers’ posts for review and hides them from the public', async () => {
    const job = await as(people.pendingOwner!).create({ ...baseJob, title: 'Stores Clerk', province: 'Copperbelt', city: 'Kitwe' });
    expect(job?.status).toBe('pending_review');
    pendingJobId = job!.id;

    const results = await as(null).search({ q: 'Stores Clerk' });
    expect(results.items.map((j) => j.id)).not.toContain(pendingJobId);
    await expect(as(null).getById({ id: pendingJobId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(as(people.stranger!).getById({ id: pendingJobId })).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const ownerView = await as(people.pendingOwner!).getById({ id: pendingJobId });
    expect(ownerView.canManage).toBe(true);
    expect(ownerView.isOpen).toBe(false);
  });

  it('publishes verified employers’ posts immediately and lets admins approve pending ones', async () => {
    const job = await as(people.verifiedOwner!).create(baseJob);
    expect(job?.status).toBe('open');
    verifiedJobId = job!.id;

    await expect(as(people.stranger!).adminReviewJob({ id: pendingJobId, decision: 'approve' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    const approved = await as(people.admin!).adminReviewJob({ id: pendingJobId, decision: 'approve' });
    expect(approved.status).toBe('open');
    await expect(as(people.admin!).adminReviewJob({ id: pendingJobId, decision: 'approve' }))
      .rejects.toMatchObject({ code: 'CONFLICT' });

    const results = await as(null).search({ provinces: ['Copperbelt'] });
    expect(results.items.map((j) => j.id)).toContain(pendingJobId);
  });

  it('lists no job that chooses people by who they are, by any route (PDR-0074)', async () => {
    const refused = { code: 'BAD_REQUEST', message: expect.stringMatching(/^JOB_SHUTS_PEOPLE_OUT: ./) };
    await expect(as(people.verifiedOwner!).create({ ...baseJob, skills: ['Female only'] })).rejects.toMatchObject(refused);
    await expect(as(people.verifiedOwner!).create({ ...baseJob, title: 'Pastel Cashier (Female)' })).rejects.toMatchObject(refused);
    await expect(as(people.verifiedOwner!).create({ ...baseJob, requirements: '- Aged between 20 and 35 years' })).rejects.toMatchObject(refused);
    await expect(as(people.verifiedOwner!).update({ id: verifiedJobId, job: { ...baseJob, requirements: '- Must be male' } })).rejects.toMatchObject(refused);
    expect((await admin!.query(`select requirements from public.jobs where id = $1`, [verifiedJobId])).rows[0].requirements ?? '').not.toContain('male');
    await expect(as(people.admin!).adminCreateCurated({ ...baseJob, title: 'Sales Lady', employerName: 'Example Shop', sourceName: 'Example Shop', sourceUrl: 'https://example.com/careers/sales-lady', applyMethod: 'external_url', applyUrl: 'https://example.com/apply' })).rejects.toMatchObject(refused);
    // One that reached the queue some other way cannot be approved, and stays in the queue to be rejected.
    const { rows: [waiting] } = await admin!.query<{ id: string }>(`insert into public.jobs (source, posted_by_user_id, employer_name, title, description, requirements, category, employment_type, work_mode, seniority, apply_method, apply_url, source_name, source_url, status, expires_at)
      values ('curated', $1, 'Example Shop', 'Cashier', 'A shop is hiring.', '- Females only', 'sales', 'full_time', 'on_site', 'entry', 'external_url', 'https://example.com/a', 'Example', 'https://example.com/queue/1', 'pending_review', now() + interval '9 days') returning id`, [people.admin!.userId]);
    await expect(as(people.admin!).adminReviewJob({ id: waiting!.id, decision: 'approve' })).rejects.toMatchObject(refused);
    expect((await as(people.admin!).adminReviewJob({ id: waiting!.id, decision: 'reject' })).status).toBe('rejected');
  });

  it('filters by keyword, salary, work mode and recency, and hides expired listings', async () => {
    const byKeyword = await as(null).search({ q: 'pastel' });
    expect(byKeyword.items.map((j) => j.id)).toContain(verifiedJobId);
    expect(byKeyword.items.find((j) => j.id === verifiedJobId)?.employerVerified).toBe(true);

    expect((await as(null).search({ minMonthlySalary: 30000 })).items.map((j) => j.id)).not.toContain(verifiedJobId);
    expect((await as(null).search({ minMonthlySalary: 20000 })).items.map((j) => j.id)).toContain(verifiedJobId);
    expect((await as(null).search({ workModes: ['remote'] })).items.map((j) => j.id)).not.toContain(verifiedJobId);
    expect((await as(null).search({ postedWithinDays: 1 })).items.map((j) => j.id)).toContain(verifiedJobId);
    // LIKE wildcards in a query are literal, not a match-everything.
    expect((await as(null).search({ q: '%' })).items).toHaveLength(0);

    await admin!.query(`update public.jobs set expires_at = now() - interval '1 day' where id = $1`, [pendingJobId]);
    expect((await as(null).search({})).items.map((j) => j.id)).not.toContain(pendingJobId);
  });

  it('takes one application per person, tracks it, and records the pipeline history', async () => {
    await expect(as(null).submitApplication({ jobId: verifiedJobId, phone: '+260 977 123456', coverNote: 'x'.repeat(40) }))
      .rejects.toMatchObject({ code: 'UNAUTHORIZED' });

    await expect(as(people.unvetted!).submitApplication({
      jobId: verifiedJobId,
      phone: '+260 977 123456',
      coverNote: 'I have run month-end close for three distributors in Lusaka and led two audits.',
    })).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'VETTING_REQUIRED' });

    const application = await as(people.seeker!).submitApplication({
      jobId: verifiedJobId,
      phone: '+260 977 123456',
      coverNote: 'I have run month-end close for three distributors in Lusaka and led two audits.',
    });
    applicationId = application.id;
    await expect(as(people.seeker!).submitApplication({
      jobId: verifiedJobId,
      phone: '+260 977 123456',
      coverNote: 'Trying a second time to see what happens here.',
    })).rejects.toMatchObject({ code: 'CONFLICT' });

    const tracker = await as(people.seeker!).trackerList();
    expect(tracker.find((t) => t.jobId === verifiedJobId)).toMatchObject({ stage: 'applied', applicationStatus: 'submitted' });

    // Another organisation cannot see or move these applicants.
    await expect(as(people.pendingOwner!).applicants({ jobId: verifiedJobId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(as(people.pendingOwner!).setApplicationStatus({ applicationId, status: 'shortlisted' }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });

    const applicants = await as(people.verifiedOwner!).applicants({ jobId: verifiedJobId });
    expect(applicants).toHaveLength(1);
    expect(applicants[0]?.applicantPhone).toBe('+260 977 123456');
    expect(applicants[0]?.cvOpens).toBe(applicants[0]?.talentId !== null);

    await as(people.verifiedOwner!).setApplicationStatus({ applicationId, status: 'shortlisted' });
    const { rows } = await admin!.query(
      `select from_status, to_status from public.job_application_events where application_id = $1 order by created_at`,
      [applicationId],
    );
    expect(rows).toEqual([
      { from_status: null, to_status: 'submitted' },
      { from_status: 'submitted', to_status: 'shortlisted' },
    ]);

    await expect(as(people.stranger!).withdrawApplication({ id: applicationId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const withdrawn = await as(people.seeker!).withdrawApplication({ id: applicationId });
    expect(withdrawn.status).toBe('withdrawn');
    await expect(as(people.verifiedOwner!).setApplicationStatus({ applicationId, status: 'interview' }))
      .rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('keeps applications for external listings on the employer’s own page', async () => {
    const external = await as(people.verifiedOwner!).create({
      ...baseJob,
      title: 'Field Sales Representative',
      applyMethod: 'external_url',
      applyUrl: 'https://careers.example.com/sales-rep',
    });
    // Someone signed out is never sent the way to apply.
    expect((await as(null).getById({ id: external!.id })).applyUrl).toBeNull();
    // PDR-0043: signed in is enough for a job on another website.
    expect((await as(people.unvetted!).getById({ id: external!.id })).applyUrl).toBe('https://careers.example.com/sales-rep');
    // Applying still needs the 18+ confirmation (PDR-0037), and the link waits for it.
    await admin!.query('delete from public.age_confirmations where user_id = $1', [people.unvetted!.userId]);
    expect(await as(people.unvetted!).getById({ id: external!.id })).toMatchObject({ applyUrl: null, applyEmail: null, viewerAdult: false });
    await admin!.query('insert into public.age_confirmations (user_id) values ($1) on conflict do nothing', [people.unvetted!.userId]);
    expect((await as(people.seeker!).getById({ id: external!.id })).applyUrl).toBe('https://careers.example.com/sales-rep');
    expect((await as(people.verifiedOwner!).getById({ id: external!.id })).applyUrl).toBe('https://careers.example.com/sales-rep');

    await expect(as(people.seeker!).submitApplication({
      jobId: external!.id,
      phone: '0977123456',
      coverNote: 'I would like to apply for this sales role please.',
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('sells Featured only once a payee exists, claims each MoMo reference once, and features on admin confirmation', async () => {
    const featuredInput = {
      jobId: verifiedJobId,
      planCode: 'featured_7' as const,
      provider: 'mtn_momo' as const,
      payerPhone: '0961234567',
      transactionRef: `MP${Date.now()}`,
    };
    await expect(as(people.verifiedOwner!).requestFeatured(featuredInput)).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

    vi.stubEnv('JOBS_MOMO_ACCOUNT_NAME', 'Levav Test');
    vi.stubEnv('JOBS_MOMO_MTN_NUMBER', '0960000000');
    try {
      await expect(as(people.pendingOwner!).requestFeatured(featuredInput)).rejects.toMatchObject({ code: 'NOT_FOUND' });
      const boost = await as(people.verifiedOwner!).requestFeatured(featuredInput);
      expect(boost?.status).toBe('pending');
      await expect(as(people.verifiedOwner!).requestFeatured(featuredInput)).rejects.toMatchObject({ code: 'CONFLICT' });

      const queue = await as(people.admin!).adminQueue();
      expect(queue.pendingBoosts.map((b) => b.id)).toContain(boost!.id);

      expect((await as(null).search({})).featured.map((j) => j.id)).not.toContain(verifiedJobId);
      await as(people.admin!).adminReviewBoost({ id: boost!.id, decision: 'confirm' });
      await expect(as(people.admin!).adminReviewBoost({ id: boost!.id, decision: 'confirm' }))
        .rejects.toMatchObject({ code: 'CONFLICT' });

      const results = await as(null).search({});
      expect(results.featured.map((j) => j.id)).toContain(verifiedJobId);
      const featuredUntil = results.featured.find((j) => j.id === verifiedJobId)!.featuredUntil!;
      const days = (featuredUntil.getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(6.9);
      expect(days).toBeLessThan(7.1);

      // A reference cannot be reused on another job either.
      const other = await as(people.verifiedOwner!).create({ ...baseJob, title: 'Credit Controller' });
      await expect(as(people.verifiedOwner!).requestFeatured({ ...featuredInput, jobId: other!.id }))
        .rejects.toMatchObject({ code: 'CONFLICT' });
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('publishes curated vacancies with an outbound route, and shows the source to admins only', async () => {
    const curated = await as(people.admin!).adminCreateCurated({
      ...baseJob,
      title: 'Agronomist',
      category: 'agriculture',
      employerName: 'Example Farms Zambia',
      sourceName: 'Example Farms careers page',
      sourceUrl: 'https://example.com/careers/agronomist',
      applyMethod: 'external_url',
      applyUrl: 'https://example.com/careers/agronomist/apply',
    });
    const detail = await as(null).getById({ id: curated.id });
    expect(detail).toMatchObject({ source: 'curated', sourceName: null, sourceUrl: null, applyOnBoard: false, canManage: false, stats: null });
    expect(JSON.stringify([detail, await as(null).search({ q: 'Agronomist' })])).not.toContain('careers page');
    expect(await as(people.admin!).getById({ id: curated.id })).toMatchObject({ sourceName: 'Example Farms careers page', sourceUrl: 'https://example.com/careers/agronomist' });
    const board = await as(people.admin!).adminCreateCurated({ ...baseJob, title: 'Milker', category: 'agriculture', employerName: 'Example Farms Zambia', sourceName: 'A board', sourceUrl: 'https://www.gozambiajobs.com/job/milker', applyMethod: 'external_url', applyUrl: 'https://www.gozambiajobs.com/job/milker' });
    expect(await as(null).getById({ id: board.id })).toMatchObject({ applyOnBoard: true, sourceName: null, applyUrl: null });

    await expect(as(people.admin!).adminCreateCurated({
      ...baseJob,
      employerName: 'X',
      sourceName: 'Y source',
      sourceUrl: 'https://example.com',
    } as never)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(as(people.verifiedOwner!).adminCreateCurated({} as never)).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('lists employers with open jobs once each, whatever the capitals', async () => {
    const job = await as(people.verifiedOwner!).create({ ...baseJob, title: 'Records Clerk' });
    const [row] = (await admin!.query(`select employer_name from public.jobs where id = $1`, [job!.id])).rows;
    const open = async () => (await as(null).employers()).filter((employer) => employer.name.toLowerCase() === row.employer_name.toLowerCase());
    const before = (await open())[0]!.open;
    const shout = await as(people.verifiedOwner!).create({ ...baseJob, title: 'Stores Clerk' });
    await admin!.query(`update public.jobs set employer_name = upper(employer_name) where id = $1`, [shout!.id]);
    expect(await open()).toEqual([{ name: row.employer_name, open: before + 1 }]);
    await as(people.verifiedOwner!).close({ id: job!.id });
    await as(people.verifiedOwner!).close({ id: shout!.id });
  });

  it('gathers an employer\'s open jobs in one card, without their address, and never a closed job', async () => {
    const ids: string[] = [];
    for (const [title, employer, extra] of [
      ['Clerk One', 'Rowtest Bank', ''], ['Clerk Two', 'ROWTEST BANK', ''], ['Clerk Three', 'Rowtest Bank', ''],
      ['Clerk Gone', 'Rowtest Bank', `, closes_at = now() - interval '3 days'`],
    ] as const) {
      const job = await as(people.verifiedOwner!).create({ ...baseJob, title });
      ids.push(job!.id);
      await admin!.query(`update public.jobs set employer_name = $2, apply_method = 'email', apply_email = 'hr@rowtest.example', status = 'open' ${extra} where id = $1`, [job!.id, employer]);
    }
    const find = async () => (await as(null).employerRows()).find((row) => row.name.toLowerCase() === 'rowtest bank');
    const row = await find();
    expect(row).toMatchObject({ name: 'Rowtest Bank', open: 3 });
    expect(row!.jobs.map((job) => job.title).sort()).toEqual(['Clerk One', 'Clerk Three', 'Clerk Two']);
    expect(JSON.stringify(row)).not.toContain('hr@rowtest.example');
    // A paid advert comes before everything newer, and one that has run out does not.
    await admin!.query(`update public.jobs set featured_until = now() - interval '1 day' where featured_until is not null`);
    await admin!.query(`update public.jobs set featured_until = now() - interval '1 day', published_at = now() - interval '20 days' where id = any($1)`, [ids]);
    expect((await as(null).employerRows())[0]!.name.toLowerCase()).not.toBe('rowtest bank');
    await admin!.query(`update public.jobs set featured_until = now() + interval '1 day', published_at = now() - interval '20 days' where id = $1`, [ids[0]]);
    const first = (await as(null).employerRows())[0]!;
    expect(first.name.toLowerCase()).toBe('rowtest bank');
    expect(first.jobs[0]!.id).toBe(ids[0]);
    await admin!.query(`update public.jobs set status = 'closed' where id = any($1)`, [ids]);
    expect(await find()).toBeUndefined();
  });

  it('allows two free hires, then requires confirmed hire credit', async () => {
    const job = await as(people.verifiedOwner!).create({ ...baseJob, title: 'Driver' });
    const hirees = ['hireA', 'hireB', 'hireC'];
    const appIds: string[] = [];
    for (const key of hirees) {
      await createPerson(key);
      await makeTalent(key, 'vetted');
      const app = await as(people[key]!).submitApplication({
        jobId: job!.id,
        phone: '+260 966 000000',
        coverNote: 'Five years driving for a Lusaka logistics firm, clean licence.',
      });
      appIds.push(app.id);
    }
    // The verified org has made 0 hires so far in this suite.
    await as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[0]!, status: 'hired' });
    await as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[1]!, status: 'hired' });
    await expect(as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[2]!, status: 'hired' }))
      .rejects.toMatchObject({ code: 'PRECONDITION_FAILED', message: 'HIRE_LIMIT' });
    process.env.LEVAV_FREE_PILOT = 'on';
    try {
      expect(await as(people.verifiedOwner!).employerContext()).toMatchObject({ freePilot: true, plans: [], hireCreditPrice: null });
      expect((await as(null).meta()).plans).toEqual([]);
    } finally {
      process.env.LEVAV_FREE_PILOT = 'off';
    }
    const ctx = await as(people.verifiedOwner!).employerContext();
    expect(ctx.hires).toMatchObject({ used: 2, allowance: 2, remaining: 0, freeHires: 2 });

    const creditInput = { credits: 1, provider: 'airtel_money' as const, payerPhone: '0971234567', transactionRef: `AM${Date.now()}` };
    // No price configured: not on sale.
    await expect(as(people.verifiedOwner!).requestHireCredits(creditInput)).rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });
    vi.stubEnv('JOBS_HIRE_CREDIT_PRICE_ZMW', '300');
    vi.stubEnv('JOBS_MOMO_ACCOUNT_NAME', 'Levav Test');
    vi.stubEnv('JOBS_MOMO_AIRTEL_NUMBER', '0970000000');
    try {
      const purchase = await as(people.verifiedOwner!).requestHireCredits(creditInput);
      expect(purchase).toMatchObject({ status: 'pending', amount: 300 });
      // Pending credit does not count yet.
      await expect(as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[2]!, status: 'hired' }))
        .rejects.toMatchObject({ message: 'HIRE_LIMIT' });
      await expect(as(people.verifiedOwner!).adminReviewHireCredit({ id: purchase!.id, decision: 'confirm' }))
        .rejects.toMatchObject({ code: 'FORBIDDEN' });
      await as(people.admin!).adminReviewHireCredit({ id: purchase!.id, decision: 'confirm' });
      const hired = await as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[2]!, status: 'hired' });
      expect(hired.status).toBe('hired');

      // Moving someone out of hired does not give the hire back.
      await as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[0]!, status: 'not_selected' });
      await createPerson('hireD');
      await makeTalent('hireD', 'vetted');
      const appD = await as(people.hireD!).submitApplication({
        jobId: job!.id,
        phone: '+260 966 000001',
        coverNote: 'Three years driving delivery trucks across Lusaka.',
      });
      await expect(as(people.verifiedOwner!).setApplicationStatus({ applicationId: appD.id, status: 'hired' }))
        .rejects.toMatchObject({ message: 'HIRE_LIMIT' });
      // Re-hiring someone already counted costs nothing more.
      await as(people.verifiedOwner!).setApplicationStatus({ applicationId: appIds[0]!, status: 'hired' });
      expect((await as(people.verifiedOwner!).employerContext()).hires).toMatchObject({ used: 3, allowance: 3 });

      // The same MoMo reference cannot then be used for Featured.
      const openJob = await as(people.verifiedOwner!).create({ ...baseJob, title: 'Clerk' });
      await expect(as(people.verifiedOwner!).requestFeatured({
        jobId: openJob!.id, planCode: 'featured_7', provider: 'airtel_money', payerPhone: '0971234567', transactionRef: creditInput.transactionRef,
      })).rejects.toMatchObject({ code: 'CONFLICT', message: 'MOMO_REF_USED' });

      // Claimed by both products at the same moment: exactly one wins.
      vi.stubEnv('JOBS_MOMO_MTN_NUMBER', '0960000000');
      for (let round = 0; round < 5; round += 1) {
        const ref = `RACE${round}${Date.now()}`;
        const results = await Promise.allSettled([
          as(people.verifiedOwner!).requestFeatured({
            jobId: openJob!.id, planCode: 'featured_7', provider: 'mtn_momo', payerPhone: '0961234567', transactionRef: ref,
          }),
          as(people.verifiedOwner!).requestHireCredits({
            credits: 1, provider: 'mtn_momo', payerPhone: '0961234567', transactionRef: ` ${ref.toLowerCase()} `.trim(),
          }),
        ]);
        expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
        // Clear the pending Featured request so the next round can try again.
        await admin!.query(`update public.job_boosts set status = 'rejected' where job_id = $1 and status = 'pending'`, [openJob!.id]);
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('gives the application role no DELETE on jobs tables', async () => {
    const appPool = new Pool({ connectionString: appUrl });
    try {
      await expect(appPool.query(`delete from public.jobs where id = $1`, [verifiedJobId]))
        .rejects.toThrow(/permission denied/);
      await expect(appPool.query(`delete from public.job_application_events`)).rejects.toThrow(/permission denied/);
    } finally {
      await appPool.end();
    }
  });

  it('hides an unconfirmed applicant from the employer, who cannot progress or hire them (PDR-0037)', async () => {
    await createPerson('gated');
    await makeTalent('gated', 'vetted');
    const application = await as(people.gated!).submitApplication({
      jobId: verifiedJobId,
      phone: '+260 977 555666',
      coverNote: 'I have run month-end close for three distributors in Lusaka and led two audits.',
    });
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [people.gated!.userId]);

    const statusBefore = (await admin!.query<{ status: string }>(`select status from public.job_applications where id = $1`, [application.id])).rows[0]!.status;
    expect((await as(people.verifiedOwner!).applicants({ jobId: verifiedJobId })).map((row) => row.id)).not.toContain(application.id);
    await expect(as(people.verifiedOwner!).setApplicationStatus({ applicationId: application.id, status: 'hired' }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    const statusAfter = (await admin!.query<{ status: string }>(`select status from public.job_applications where id = $1`, [application.id])).rows[0]!.status;
    expect(statusAfter).toBe(statusBefore);

    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [people.gated!.userId]);
    expect((await as(people.verifiedOwner!).applicants({ jobId: verifiedJobId })).map((row) => row.id)).toContain(application.id);
    await expect(as(people.verifiedOwner!).setApplicationStatus({ applicationId: application.id, status: 'shortlisted' }))
      .resolves.toMatchObject({ status: 'shortlisted' });
  });

  it('leaves unconfirmed applicants out of the employer’s applicant count, and hides their profile from an employer they applied to (PDR-0037)', async () => {
    await createPerson('counted');
    await makeTalent('counted', 'vetted');
    const talentId = (await admin!.query<{ id: string }>(`select id from public.talents where user_id = $1`, [people.counted!.userId])).rows[0]!.id;
    await as(people.counted!).submitApplication({
      jobId: verifiedJobId,
      phone: '+260 977 777888',
      coverNote: 'I have run month-end close for three distributors in Lusaka and led two audits.',
    });
    const countFor = async () => (await as(people.verifiedOwner!).listMine()).find((row) => row.id === verifiedJobId)!.applicantCount;
    const employer = talentRouter.createCaller({ user: people.verifiedOwner!, session: {} });

    const withConfirmed = await countFor();
    expect(await employer.getForEmployer({ id: talentId })).toMatchObject({ id: talentId });
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [people.counted!.userId]);
    expect(await countFor()).toBe(withConfirmed - 1);
    await expect(employer.getForEmployer({ id: talentId })).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [people.counted!.userId]);
    expect(await countFor()).toBe(withConfirmed);
  });
});