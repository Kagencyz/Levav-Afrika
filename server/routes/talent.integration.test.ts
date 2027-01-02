/**
 * WP-0701 Be found (PDR-0021) against a real, fully migrated Postgres as the
 * restricted `levav_app` role. Covers the privacy rules: who can see talent,
 * and when contact details leave the server.
 *
 * Runs only when JOBS_IT_DATABASE_URL and JOBS_IT_ADMIN_URL are set
 * (scripts/jobs-db-test.sh).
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

import { talentRouter } from './talent.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';
import { jobsRouter } from './jobs.js';

type Access = 'standard' | 'admin';
interface Person { userId: string; email: string; accessLevel: Access }

const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;
const people: Record<string, Person> = {};

function as(person: Person | null) {
  return talentRouter.createCaller({ user: person, session: {} });
}

async function createPerson(key: string, accessLevel: Access = 'standard') {
  const email = `${key}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(
    `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
    [email, JSON.stringify({ name: `Test ${key}` })],
  );
  const id = rows[0]!.id;
  if (accessLevel === 'admin') await admin!.query(`update public.users set access_level = 'admin' where id = $1`, [id]);
  // PDR-0032: a talent profile can only be set up after the pledge.
  await admin!.query(`insert into public.pledge_signatures (user_id, version, signed_name) values ($1, $2, $3)`, [id, PLEDGE_VERSION, `Test ${key}`]);
  people[key] = { userId: id, email, accessLevel };
  return people[key]!;
}

async function createOrg(key: string, ownerKey: string, verification: 'pending' | 'verified') {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.organizations (name, organization_type, verification_status)
     values ($1, 'company', $2) returning id`,
    [`${key} Ltd`, verification],
  );
  await admin!.query(
    `insert into public.organization_members (organization_id, user_id, org_role, status, joined_at)
     values ($1, $2, 'owner', 'active', now())`,
    [rows[0]!.id, people[ownerKey]!.userId],
  );
  return rows[0]!.id;
}

const profile = {
  name: 'Mwila Banda',
  headline: 'Electrician, industrial wiring',
  bio: 'Eight years on mine sites in Solwezi and Kitwe.',
  province: 'North-Western' as const,
  town: 'Solwezi',
  skills: ['Industrial wiring', 'PLC', 'Fault finding'],
  languages: ['English' as const, 'Bemba' as const],
  availability: 'now' as const,
  phone: '+260 977 555111',
  openToEmployers: true,
};

describe.runIf(enabled)('talent router against Postgres as levav_app', () => {
  let talentId = '';
  let pendingOrgId = '';
  let requestId = '';

  beforeAll(async () => {
    await createPerson('admin', 'admin');
    await createPerson('mwila');
    await createPerson('verifiedEmployer');
    await createPerson('pendingEmployer');
    await createPerson('stranger');
    await createOrg('Verified', 'verifiedEmployer', 'verified');
    pendingOrgId = await createOrg('Pending', 'pendingEmployer', 'pending');
  });

  afterAll(async () => {
    await admin?.end();
  });

  it('lets a member build a profile and refuses vetting until it is complete', async () => {
    await expect(as(null).getOwnProfile()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(await as(people.mwila!).getOwnProfile()).toBeNull();

    const saved = await as(people.mwila!).saveOwnProfile(profile);
    expect(saved?.vettingStatus).toBe('draft');
    talentId = saved!.id;

    await expect(as(people.mwila!).submitForVetting()).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
      message: 'INCOMPLETE:experience',
    });
    await as(people.mwila!).saveExperience({
      title: 'Electrician',
      organisationName: 'Kansanshi contractor',
      startYear: 2018,
      isCurrent: true,
    });
    // Someone else cannot edit or archive another person's entries.
    const own = await as(people.mwila!).getOwnProfile();
    expect(own?.experience).toHaveLength(1);
    expect(own?.experience[0]?.selfDeclared).toBe(true);
    await expect(as(people.stranger!).archiveExperience({ id: own!.experience[0]!.id }))
      .rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

    expect(await as(people.mwila!).submitForVetting()).toEqual({ status: 'pending' });
  });

  it('hides pending profiles from employers, and talent from anyone not a verified employer', async () => {
    await expect(as(null).search({})).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(as(people.stranger!).search({})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(as(people.pendingEmployer!).search({})).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(as(people.pendingEmployer!).getForEmployer({ id: talentId })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    const before = await as(people.verifiedEmployer!).search({});
    expect(before.items.map((t) => t.id)).not.toContain(talentId);
    await expect(as(people.verifiedEmployer!).getForEmployer({ id: talentId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('lets only admins vet, and records the decision', async () => {
    await expect(as(people.verifiedEmployer!).adminVettingQueue()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const queue = await as(people.admin!).adminVettingQueue();
    expect(queue.map((t) => t.id)).toContain(talentId);

    await as(people.admin!).adminVetTalent({ talentId, decision: 'vet' });
    await expect(as(people.admin!).adminVetTalent({ talentId, decision: 'vet' })).rejects.toMatchObject({ code: 'CONFLICT' });
    const { rows } = await admin!.query(
      `select action from public.admin_audit_log where entity_id = $1`,
      [talentId],
    );
    expect(rows.map((r) => r.action)).toContain('talent.vet');
  });

  it('shows vetted talent to verified employers without phone, email or user id', async () => {
    const results = await as(people.verifiedEmployer!).search({ provinces: ['North-Western'], languages: ['Bemba'] });
    const card = results.items.find((t) => t.id === talentId);
    expect(card).toBeDefined();
    const keys = Object.keys(card!);
    for (const secret of ['phone', 'email', 'userId', 'vettedByUserId']) expect(keys).not.toContain(secret);

    expect((await as(people.verifiedEmployer!).search({ q: 'PLC' })).items.map((t) => t.id)).toContain(talentId);
    expect((await as(people.verifiedEmployer!).search({ languages: ['Lozi'] })).items.map((t) => t.id)).not.toContain(talentId);
    // LIKE wildcards are matched literally.
    expect((await as(people.verifiedEmployer!).search({ q: '%' })).items).toHaveLength(0);

    const view = await as(people.verifiedEmployer!).getForEmployer({ id: talentId });
    expect(view.contact).toBeNull();
    expect(JSON.stringify(view)).not.toContain('977 555111');
    expect(JSON.stringify(view)).not.toContain(people.mwila!.email);
  });

  it('matches a description against checked profiles only, and sends AI nobody’s profile (PDR-0072)', async () => {
    const reply = { titles: ['Electrician'], needs: [{ words: 'PLC', also: [], must: true }, { words: 'welding', also: [], must: false }], years: 5, level: null, province: 'Copperbelt' };
    const provider = vi.fn(async (_url: string, _init: { body: string }) => new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(reply) }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 } }), { status: 200 }));
    vi.stubGlobal('fetch', provider); vi.stubEnv('ANTHROPIC_API_KEY', 'test'); vi.stubEnv('ANTHROPIC_BASE_URL', '');
    const text = 'A young man, electrician in Kitwe with PLC. 5 years of experience. welding helps.';
    const employer = as(people.verifiedEmployer!);
    const message = (promise: Promise<unknown>) => promise.then(() => null, (error: { message: string }) => error.message);
    try {
      vi.stubEnv('EMPLOYER_AI', 'admin');
      expect(await employer.briefStatus()).toEqual({ available: false, open: false });
      expect(await as(null).briefStatus()).toEqual({ available: false, open: false });
      expect(await message(employer.readBrief({ text }))).toBe('AI_UNAVAILABLE');
      expect(await as(people.admin!).briefStatus()).toEqual({ available: true, open: false });
      vi.stubEnv('EMPLOYER_AI', 'on');
      const list = { titles: ['Electrician'], needs: [{ words: 'PLC', also: [], must: true }], years: null, level: null, province: null };
      expect(await employer.briefStatus()).toEqual({ available: true, open: true });
      expect(await as(people.pendingEmployer!).briefStatus()).toEqual({ available: false, open: true });
      for (const who of ['pendingEmployer', 'stranger'] as const) {
        expect(await message(as(people[who]!).readBrief({ text }))).toBe('VERIFIED_EMPLOYER_ONLY');
        expect(await message(as(people[who]!).matchBrief(list))).toBe('VERIFIED_EMPLOYER_ONLY');
      }
      await expect(as(null).matchBrief(list)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
      expect(provider).not.toHaveBeenCalled();

      const read = await employer.readBrief({ text });
      expect(read.leftOut.sort().map((one) => one.toLowerCase())).toEqual(['man', 'young']);
      expect(read.needs).toMatchObject({ titles: ['Electrician'], years: 5, province: 'Copperbelt' });
      const sent = provider.mock.calls[0]![1].body;
      expect(sent).not.toMatch(/young man|Mwila|Banda|Solwezi|Kansanshi/);

      const found = await employer.matchBrief(read.needs);
      const mine = found.people.find((one) => one.id === talentId)!;
      expect(mine).toMatchObject({ fit: 'strong', missing: ['welding'], elsewhere: 'North-Western' });
      expect(mine.met).toContainEqual({ need: 'PLC', says: 'PLC' });
      for (const secret of ['phone', 'email', 'userId', 'weight', 'bio']) expect(Object.keys(mine)).not.toContain(secret);
      expect(JSON.stringify(found)).not.toContain('977 555111');
      expect(provider).toHaveBeenCalledTimes(1);

      // The server holds the fairness rule, not the page.
      await expect(employer.matchBrief({ ...list, needs: [{ words: 'female', also: [], must: true }] })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      await expect(employer.matchBrief({ ...list, titles: [], needs: [] })).rejects.toMatchObject({ code: 'BAD_REQUEST' });

      // Closed to employers means not compared at all.
      await admin!.query(`update public.talents set open_to_employers = false where id = $1`, [talentId]);
      expect((await employer.matchBrief(list)).people.map((one) => one.id)).not.toContain(talentId);
      await admin!.query(`update public.talents set open_to_employers = true where id = $1`, [talentId]);
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });

  it('releases contact details only after the person accepts', async () => {
    const request = await as(people.verifiedEmployer!).requestContact({
      talentId,
      message: 'We have a shutdown at our Solwezi plant next month and need an industrial electrician.',
    });
    requestId = request!.id;
    await expect(as(people.verifiedEmployer!).requestContact({
      talentId,
      message: 'Following up on our earlier message about the Solwezi shutdown.',
    })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(as(people.pendingEmployer!).requestContact({
      talentId,
      message: 'We would like to talk to you about a role at our company.',
    })).rejects.toMatchObject({ code: 'FORBIDDEN' });

    expect((await as(people.verifiedEmployer!).sentContactRequests())[0]?.contact).toBeNull();

    const incoming = await as(people.mwila!).incomingContactRequests();
    expect(incoming.map((r) => r.id)).toContain(requestId);
    await expect(as(people.stranger!).respondToContactRequest({ id: requestId, accept: true }))
      .rejects.toMatchObject({ code: 'PRECONDITION_FAILED' });

    await as(people.mwila!).respondToContactRequest({ id: requestId, accept: true });
    await expect(as(people.mwila!).respondToContactRequest({ id: requestId, accept: false }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });

    const view = await as(people.verifiedEmployer!).getForEmployer({ id: talentId });
    expect(view.contact).toEqual({ phone: '+260 977 555111', email: people.mwila!.email });
    const sent = await as(people.verifiedEmployer!).sentContactRequests();
    expect(sent.find((r) => r.id === requestId)?.contact?.phone).toBe('+260 977 555111');
  });

  it('removes a profile from search when the person closes it to employers', async () => {
    await as(people.mwila!).saveOwnProfile({ ...profile, openToEmployers: false });
    expect((await as(people.verifiedEmployer!).search({})).items.map((t) => t.id)).not.toContain(talentId);
    await expect(as(people.verifiedEmployer!).getForEmployer({ id: talentId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Admins still see it.
    expect((await as(people.admin!).getForEmployer({ id: talentId })).id).toBe(talentId);
  });

  it('lets admins verify a waiting organisation, which then gains talent access', async () => {
    const queue = await as(people.admin!).adminOrganizationQueue();
    expect(queue.map((o) => o.id)).toContain(pendingOrgId);
    await expect(as(people.pendingEmployer!).adminReviewOrganization({ organizationId: pendingOrgId, decision: 'verify' }))
      .rejects.toMatchObject({ code: 'FORBIDDEN' });
    await as(people.admin!).adminReviewOrganization({ organizationId: pendingOrgId, decision: 'verify' });
    await expect(as(people.pendingEmployer!).search({})).resolves.toMatchObject({ page: 1 });
  });

  it('sends a vetted profile back for vetting when the name or phone changes', async () => {
    await createPerson('chanda');
    const saved = await as(people.chanda!).saveOwnProfile({ ...profile, name: 'Chanda Mulenga', phone: '+260 966 111222' });
    await admin!.query(`update public.talents set vetting_status = 'vetted' where id = $1`, [saved!.id]);
    // Editing other fields keeps the vetting.
    const same = await as(people.chanda!).saveOwnProfile({ ...profile, name: 'Chanda Mulenga', phone: '+260 966 111222', headline: 'Senior electrician' });
    expect(same?.vettingStatus).toBe('vetted');
    const changed = await as(people.chanda!).saveOwnProfile({ ...profile, name: 'Someone Else', phone: '+260 966 111222' });
    expect(changed?.vettingStatus).toBe('pending');
  });

  it('shows an applicant to the employer they applied to, even when hidden from search', async () => {
    await createPerson('hidden');
    const saved = await as(people.hidden!).saveOwnProfile({ ...profile, name: 'Hidden Applicant', openToEmployers: false });
    await admin!.query(`update public.talents set vetting_status = 'vetted' where id = $1`, [saved!.id]);
    await expect(as(people.verifiedEmployer!).getForEmployer({ id: saved!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    const asJobs = (p: Person) => jobsRouter.createCaller({ user: p, session: {} });
    const job = await asJobs(people.verifiedEmployer!).create({
      title: 'Electrician',
      description: 'Maintain and repair electrical systems at our Lusaka plant. Shift work, safety-first site with a long-serving team.',
      skills: ['Wiring'],
      category: 'skilled-trades',
      employmentType: 'full_time',
      workMode: 'on_site',
      seniority: 'mid',
      province: 'Lusaka',
      city: 'Lusaka',
      applyMethod: 'levav',
      noFeeAttestation: true,
    });
    const hiddenApplication = await asJobs(people.hidden!).submitApplication({
      jobId: job!.id,
      phone: '+260 977 555111',
      coverNote: 'Eight years as an industrial electrician on mine sites.',
    });
    const view = await as(people.verifiedEmployer!).getForEmployer({ id: saved!.id });
    expect(view.appliedToYou).toBe(true);
    expect(view.contact?.email).toBe(people.hidden!.email);
    // The phone released is the one given in the application, not the private profile phone.
    expect(view.contact?.phone).toBe('+260 977 555111');
    // Another verified employer still cannot see them.
    await createPerson('otherEmployer');
    await createOrg('Other', 'otherEmployer', 'verified');
    await expect(as(people.otherEmployer!).getForEmployer({ id: saved!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });

    // Withdrawing ends what the application shared.
    await asJobs(people.hidden!).withdrawApplication({ id: hiddenApplication.id });
    await expect(as(people.verifiedEmployer!).getForEmployer({ id: saved!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('acts for the verified organisation when someone belongs to several', async () => {
    await createPerson('multi');
    await createOrg('MultiPending', 'multi', 'pending');
    const { rows: [verified] } = await admin!.query(
      `select organization_id from public.organization_members where user_id = $1`, [people.verifiedEmployer!.userId],
    );
    await admin!.query(
      `insert into public.organization_members (organization_id, user_id, org_role, status, joined_at)
       values ($1, $2, 'recruiter', 'active', now())`,
      [verified.organization_id, people.multi!.userId],
    );
    for (let i = 0; i < 3; i += 1) {
      await expect(as(people.multi!).search({})).resolves.toMatchObject({ page: 1 });
    }
  });

  it('gives the application role no DELETE on the new tables', async () => {
    const { rows } = await admin!.query(
      `select table_name from information_schema.role_table_grants
       where grantee = 'levav_app' and privilege_type = 'DELETE'
         and table_name in ('talent_experience','talent_education','contact_requests','hire_credit_purchases','admin_audit_log')`,
    );
    expect(rows).toHaveLength(0);
    const { rows: audit } = await admin!.query(
      `select privilege_type from information_schema.role_table_grants
       where grantee = 'levav_app' and table_name = 'admin_audit_log' order by 1`,
    );
    expect(audit.map((r) => r.privilege_type)).toEqual(['INSERT', 'SELECT']);
  });

  it('hides an unconfirmed member from employers: search, profile, contact and sent requests (PDR-0037)', async () => {
    const who = await createPerson('lapsed');
    const name = `Lapsed${crypto.randomUUID().slice(0, 6)} Mwape`;
    const { rows } = await admin!.query<{ id: string }>(
      `insert into public.talents (user_id, name, province, vetting_status, open_to_employers) values ($1, $2, 'Lusaka', 'vetted', true) returning id`,
      [who.userId, name],
    );
    const lapsedId = rows[0]!.id;
    const employer = as(people.verifiedEmployer!);
    // A request made while the member was still confirmed, before the gate was in place.
    const earlier = await employer.requestContact({ talentId: lapsedId, message: 'We would like to talk about a short bookkeeping contract for our office this month.' });
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [who.userId]);

    const found = await employer.search({ q: name });
    expect(found.items.map((t) => t.id)).not.toContain(lapsedId);
    expect(found.total).toBe(0);
    await expect(employer.getForEmployer({ id: lapsedId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(employer.requestContact({ talentId: lapsedId, message: 'A second message to the same person, which should not be sent at all.' })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await employer.sentContactRequests()).map((r) => r.id)).not.toContain(earlier!.id);
  });

  it('keeps one main letter for the member alone', async () => {
    const letter = 'I have wired crushers and pumps on mine sites for eight years, and I train apprentices as I work.';
    await expect(as(null).saveMainLetter({ text: letter })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(as(people.stranger!).saveMainLetter({ text: letter })).rejects.toMatchObject({ message: 'PROFILE_REQUIRED' });
    await expect(as(people.mwila!).saveMainLetter({ text: 'Too short.' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    const { rows: [was] } = await admin!.query(`select vetting_status, updated_at from public.talents where user_id = $1`, [people.mwila!.userId]);
    expect(await as(people.mwila!).saveMainLetter({ text: `  ${letter}\u0007 ` })).toEqual({ mainLetter: letter });
    expect((await as(people.mwila!).getOwnProfile())!.mainLetter).toBe(letter);
    expect((await admin!.query(`select vetting_status, updated_at from public.talents where user_id = $1`, [people.mwila!.userId])).rows[0]).toEqual(was);
    // Profile edits leave it alone, and no employer view carries it.
    await as(people.mwila!).saveOwnProfile(profile);
    expect((await as(people.mwila!).getOwnProfile())!.mainLetter).toBe(letter);
    await admin!.query(`update public.talents set vetting_status = 'vetted', open_to_employers = true where user_id = $1`, [people.mwila!.userId]);
    const seen = [await as(people.verifiedEmployer!).search({}), await as(people.verifiedEmployer!).getForEmployer({ id: talentId })];
    expect(JSON.stringify(seen)).toContain('Mwila Banda');
    expect(JSON.stringify(seen)).not.toContain('wired crushers');
    expect(await as(people.mwila!).saveMainLetter({ text: '' })).toEqual({ mainLetter: null });
  });
});
