/**
 * PDR-0033 step 1 against a real, fully migrated Postgres as `levav_app`:
 * only vetted talent who signed the current pledge list time or see tasks;
 * any signed-in member posts tasks and browses cards; visitors see nothing;
 * paused, expired or no-longer-vetted listings disappear; cards carry no
 * contact details; members change only their own rows.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { quickworkRouter } from './quickwork.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';

type Person = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);

async function person(key: string, opts: { talent?: 'vetted' | 'pending'; pledged?: boolean } = {}): Promise<Person> {
  const email = `qw-${key}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
  const id = rows[0]!.id;
  if (opts.talent) {
    await admin!.query(`insert into public.talents (user_id, name, phone, vetting_status) values ($1, $2, '+260 977 000111', $3)`, [id, `Talent ${key}`, opts.talent]);
  }
  if (opts.pledged ?? !opts.talent) await admin!.query(`insert into public.pledge_signatures (user_id, version, signed_name) values ($1, $2, 'Test Person')`, [id, PLEDGE_VERSION]);
  return { userId: id, email, accessLevel: 'standard' };
}
const as = (who: Person | null) => quickworkRouter.createCaller({ user: who, session: {} });

const listing = {
  offer: `Bookkeeping for small businesses ${tag}`,
  category: 'accounting-finance' as const,
  skills: ['Excel', 'Pastel', 'Excel'],
  windows: [{ day: 'sat' as const, from: '09:00', to: '13:00' }],
  rate: 150.5,
  rateUnit: 'hour' as const,
  minHours: 2,
  maxHours: 8,
  province: 'Lusaka' as const,
  town: 'Kabulonga',
  onSite: true,
  remote: true,
};
const inAWeek = () => new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10);
const task = () => ({
  title: `Balance a restaurant's books ${tag}`,
  details: 'Reconcile last month of receipts and the bank statement for a small restaurant.',
  doneMeans: 'A balanced ledger for November and a one-page summary.',
  category: 'accounting-finance' as const,
  province: 'Lusaka' as const,
  town: 'Rhodes Park',
  remote: false,
  startsOn: inAWeek(),
  hours: 6,
  budget: 6000,
  budgetUnit: 'job' as const,
});

describe.runIf(enabled)('quickwork step 1 against Postgres as levav_app', () => {
  let ready: Person;
  let unvetted: Person;
  let unpledged: Person;
  let client: Person;
  let stranger: Person;

  beforeAll(async () => {
    ready = await person('ready', { talent: 'vetted', pledged: true });
    unvetted = await person('unvetted', { talent: 'pending', pledged: true });
    unpledged = await person('unpledged', { talent: 'vetted' });
    client = await person('client');
    stranger = await person('stranger');
  });
  afterAll(async () => {
    await admin?.end();
  });

  it('shuts visitors out of everything', async () => {
    for (const call of [() => as(null).browseTalent({}), () => as(null).myListing(), () => as(null).createTask(task())]) {
      await expect(call()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    }
  });

  it('lets only vetted talent who signed the pledge list their time, and says why not', async () => {
    expect(await as(client).myListing()).toMatchObject({ eligible: false, reason: 'QW_NEEDS_PROFILE' });
    expect(await as(unvetted).myListing()).toMatchObject({ eligible: false, reason: 'QW_NEEDS_VETTING' });
    expect(await as(unpledged).myListing()).toMatchObject({ eligible: false, reason: 'PLEDGE_REQUIRED' });
    for (const who of [client, unvetted, unpledged]) {
      await expect(as(who).saveListing(listing)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    }
    const saved = await as(ready).saveListing(listing);
    expect(saved).toMatchObject({ rateNgwee: 15050, skills: ['Excel', 'Pastel'], status: 'active' });
    expect(await as(ready).myListing()).toMatchObject({ eligible: true, listing: { offer: listing.offer } });
    // Saving again updates the same listing.
    await as(ready).saveListing({ ...listing, rate: 175 });
    const { rows } = await admin!.query(`select count(*)::int as n, max(rate_ngwee) as rate from public.quickwork_availability where user_id = $1`, [ready.userId]);
    expect(rows[0]).toMatchObject({ n: 1, rate: 17500 });
  });

  it('refuses nonsense listings', async () => {
    const bad = [
      { ...listing, windows: [] },
      { ...listing, windows: [{ day: 'sat' as const, from: '13:00', to: '09:00' }] },
      { ...listing, rate: 10.555 },
      { ...listing, onSite: false, remote: false },
      { ...listing, minHours: 8, maxHours: 2 },
      { ...listing, onSite: true, province: null },
    ];
    for (const input of bad) await expect(as(ready).saveListing(input as never)).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('shows signed-in members verified cards with no contact details, and hides paused or unvetted ones', async () => {
    const mine = (items: Array<{ offer: string }>) => items.filter((item) => item.offer.endsWith(tag));
    const cards = await as(stranger).browseTalent({ category: 'accounting-finance' });
    const card = mine(cards.items)[0]!;
    expect(card).toMatchObject({ name: 'Talent ready', verified: true, standing: { jobs: 0, reviews: 0, rating: null }, samples: [], rateNgwee: 17500 });
    const json = JSON.stringify(cards);
    expect(json).not.toContain('+260');
    expect(json).not.toContain(ready.email);
    expect(json).not.toContain(ready.userId);
    await as(ready).setListingStatus({ status: 'paused' });
    expect(mine((await as(stranger).browseTalent({})).items)).toHaveLength(0);
    await as(ready).setListingStatus({ status: 'active' });
    await admin!.query(`update public.talents set vetting_status = 'pending' where user_id = $1`, [ready.userId]);
    expect(mine((await as(stranger).browseTalent({})).items)).toHaveLength(0);
    await expect(as(ready).setListingStatus({ status: 'active' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await admin!.query(`update public.talents set vetting_status = 'vetted' where user_id = $1`, [ready.userId]);
    expect(mine((await as(stranger).browseTalent({})).items)).toHaveLength(1);
  });

  it('lets any member post and close their own tasks, and only verified talent browse them', async () => {
    const posted = await as(client).createTask(task());
    expect(posted).toMatchObject({ budgetNgwee: 600000, status: 'open' });
    await expect(as(client).createTask({ ...task(), startsOn: '2020-01-01' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(as(client).createTask({ ...task(), remote: false, province: null })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(as(stranger).browseTasks({})).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'QW_NEEDS_PROFILE' });
    await expect(as(unpledged).browseTasks({})).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'PLEDGE_REQUIRED' });
    const open = await as(ready).browseTasks({ category: 'accounting-finance' });
    expect(open.items.some((item) => item.id === posted.id)).toBe(true);
    expect(JSON.stringify(open)).not.toContain(client.userId);
    await expect(as(stranger).closeTask({ id: posted.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(as(client).closeTask({ id: posted.id })).resolves.toMatchObject({ status: 'closed' });
    expect((await as(ready).browseTasks({})).items.some((item) => item.id === posted.id)).toBe(false);
  });

  it('asks what "other" work is, shows it, and finds it in every type of work (PDR-0068)', async () => {
    const other = { category: 'other' as const };
    await expect(as(ready).saveListing({ ...listing, ...other })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(as(ready).saveListing({ ...listing, ...other, categoryDetail: 'Call 0977123456' })).rejects.toMatchObject({ message: 'QW_OFFER_CONTACT' });
    await expect(as(client).createTask({ ...task(), ...other, categoryDetail: ' ' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await as(ready).saveListing({ ...listing, ...other, categoryDetail: 'Wedding_tailoring 100%' });
    const find = async (work?: string, category: 'other' | 'ict' = 'other') => (await as(client).browseTalent({ category, work })).items.filter((item) => item.isMine === false && item.categoryDetail === 'Wedding_tailoring 100%').length;
    expect(await find()).toBe(1);
    expect(await find('TAILORING wedding')).toBe(1);
    expect(await find('tailoring, wedding')).toBe(1);
    expect(await find('[')).toBe(0);
    expect(await find('tailoring plumbing')).toBe(0);
    // % and _ are letters here, not wildcards.
    expect(await find('100%')).toBe(1);
    expect(await find('wedding%tailoring')).toBe(0);
    expect(await find('tailorin_')).toBe(0);
    expect(await find("' or 1=1 --")).toBe(0);
    expect(await find('tailoring', 'ict')).toBe(0);

    // The same work under a named type is found too, and old words never stay behind.
    const named = await as(ready).saveListing({ ...listing, category: 'skilled-trades', offer: 'School uniform sewing', categoryDetail: 'Left over' });
    expect(named.categoryDetail).toBeNull();
    expect((await as(client).browseTalent({ category: 'other', work: 'uniform sewing' })).items.map((item) => item.id)).toContain(named.id);
    expect((await as(client).browseTalent({ category: 'other' })).items.map((item) => item.id)).not.toContain(named.id);

    const made = await as(client).createTask({ ...task(), ...other, categoryDetail: 'Beekeeping' });
    expect((await as(ready).browseTasks({ category: 'other', work: 'beekeep' })).items.map((item) => item.id)).toEqual([made.id]);
    await as(client).closeTask({ id: made.id });
    await as(ready).saveListing(listing);
  });

  it('caps open tasks per member, even when requests arrive together', async () => {
    const busy = await person('busy');
    const results = await Promise.allSettled(Array.from({ length: 30 }, () => as(busy).createTask(task())));
    expect(results.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(20);
    const { rows } = await admin!.query(`select count(*)::int as n from public.quickwork_tasks where client_user_id = $1 and status = 'open'`, [busy.userId]);
    expect(rows[0].n).toBe(20);
    await expect(as(busy).createTask(task())).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'QW_TOO_MANY_TASKS' });
  });

  it('refuses impossible dates and extra decimals with a clear error, never a server error', async () => {
    for (const date of ['2026-02-30', '0000-01-01', '2027-02-30']) {
      await expect(as(ready).saveListing({ ...listing, availableFrom: date })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
      await expect(as(client).createTask({ ...task(), startsOn: date })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    }
    await expect(as(ready).saveListing({ ...listing, rate: 10.0000000001 })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(as(client).createTask({ ...task(), title: 'Nul\u0000title' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('accepts every two-decimal amount, including large ones', async () => {
    await expect(as(client).createTask({ ...task(), budget: 999 })).rejects.toMatchObject({ message: 'QW_TASK_MIN' });
    await expect(as(client).createTask({ ...task(), details: `${task().details} Females only please.` })).rejects.toMatchObject({ message: 'QW_SHUTS_PEOPLE_OUT: Females only please' });
    await expect(as(client).createTask({ ...task(), category: 'other', categoryDetail: 'Female cleaners only' })).rejects.toMatchObject({ message: 'QW_SHUTS_PEOPLE_OUT: Female cleaners only' });
    const created = await as(client).createTask({ ...task(), budget: 131072.02 });
    expect(created.budgetNgwee).toBe(13107202);
    await as(client).closeTask({ id: created.id });
  });

  it('hides the card of talent who have not signed the current pledge', async () => {
    const lapsed = await person('lapsed', { talent: 'vetted', pledged: true });
    await as(lapsed).saveListing({ ...listing, offer: `Lapsed ${tag}` });
    const visible = async () => (await as(stranger).browseTalent({})).items.some((item) => item.offer === `Lapsed ${tag}`);
    expect(await visible()).toBe(true);
    await admin!.query(`delete from public.pledge_signatures where user_id = $1`, [lapsed.userId]);
    expect(await visible()).toBe(false);
  });

  it('hides unconfirmed talent cards and unconfirmed posters from every other member (PDR-0037)', async () => {
    const viewer = await person(`viewer${tag}`, { talent: 'vetted', pledged: true });
    await as(viewer).saveListing(listing);
    const lapsed = await person(`lapsedcard${tag}`, { talent: 'vetted', pledged: true });
    await as(lapsed).saveListing({ ...listing, offer: `Gated card ${tag}` });
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [lapsed.userId]);
    const offers = async () => (await as(viewer).browseTalent({})).items.map((item) => item.offer);
    expect(await offers()).not.toContain(`Gated card ${tag}`);
    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [lapsed.userId]);
    expect(await offers()).toContain(`Gated card ${tag}`);

    const poster = await person(`poster${tag}`);
    const posted = await as(poster).createTask(task());
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [poster.userId]);
    expect((await as(viewer).browseTasks({})).items.some((item) => item.id === posted.id)).toBe(false);
    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [poster.userId]);
    expect((await as(viewer).browseTasks({})).items.some((item) => item.id === posted.id)).toBe(true);
  });
});