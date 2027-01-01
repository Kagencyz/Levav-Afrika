/**
 * PDR-0067 against a real, fully migrated Postgres as `levav_app`: pictures of work wait for an admin and are seen
 * only where the person is seen; a review needs a paid booking, comes from its client, once, and cannot be changed.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import sharp from 'sharp';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { quickworkRouter } from './quickwork.js';
import { quickworkBookingRouter } from './quickworkBooking.js';
import { quickworkReviewsRouter, quickworkShowcaseRouter } from './quickworkShowcase.js';
import { sampleForViewer } from '../lib/quickworkShowcase.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';

type Person = { userId: string; email: string; accessLevel: 'standard' | 'admin' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL, max: 1 }) : null;
const app = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);

async function person(key: string, opts: { talent?: boolean; pledged?: boolean; admin?: boolean } = {}): Promise<Person & { talentId: string }> {
  const email = `sh-${key}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
  const id = rows[0]!.id;
  let talentId = '';
  if (opts.talent) talentId = (await admin!.query<{ id: string }>(`insert into public.talents (user_id, name, phone, vetting_status) values ($1, $2, '0977000111', 'vetted') returning id`, [id, `${key} Phiri`])).rows[0]!.id;
  if (opts.pledged !== false) await admin!.query(`insert into public.pledge_signatures (user_id, version, signed_name) values ($1, $2, 'Test Person')`, [id, PLEDGE_VERSION]);
  return { userId: id, email, accessLevel: opts.admin ? 'admin' : 'standard', talentId };
}
const ctx = (user: Person | null) => ({ user, session: {} }) as never;
const show = (who: Person | null) => quickworkShowcaseRouter.createCaller(ctx(who));
const reviews = (who: Person | null) => quickworkReviewsRouter.createCaller(ctx(who));
const bookings = (who: Person) => quickworkBookingRouter.createCaller(ctx(who));
const qw = (who: Person) => quickworkRouter.createCaller(ctx(who));

const jpeg = async (width = 900, height = 600, r = 90) =>
  (await sharp({ create: { width, height, channels: 3, background: { r, g: 120, b: 60 } } }).withExif({ IFD0: { Make: 'SecretCamera' } }).jpeg().toBuffer()).toString('base64');
const listing = (offer: string) => ({
  offer, category: 'administration' as const, skills: [], windows: [{ day: 'sat' as const, from: '09:00', to: '13:00' }],
  rate: 100, rateUnit: 'hour' as const, province: 'Lusaka' as const, onSite: true, remote: false,
});
async function booking(client: Person, talent: Person & { talentId: string }, status = 'paid') {
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.quickwork_bookings (client_user_id, talent_id, talent_user_id, title, details, done_means, starts_at, hours, province, price_ngwee, price_unit, status, paid_at)
     values ($1, $2, $3, 'Private title of the work', 'Details of the work', 'It is finished', now() - interval '3 days', 4, 'Lusaka', 200000, 'job', $4::quickwork_booking_status, now()) returning id`,
    [client.userId, talent.talentId, talent.userId, status]);
  return rows[0]!.id;
}
const answers = { startedOn: 'on_time' as const, completion: 'fully' as const, quality: 5, communication: 4, initiative: 3, bookAgain: true };

describe.runIf(enabled)('QuickWork work and reviews against Postgres as levav_app', () => {
  let talent: Person & { talentId: string };
  let hidden: Person & { talentId: string };
  let client: Person;
  let second: Person;
  let boss: Person;

  beforeAll(async () => {
    talent = await person('Mary', { talent: true });
    hidden = await person('Hidden', { talent: true });
    client = await person('client');
    second = await person('second');
    boss = await person('boss', { admin: true });
    await qw(talent).saveListing(listing(`Tailoring ${tag}`));
  });
  afterAll(async () => { await admin?.end(); await app?.end(); });

  const card = async () => (await qw(client).browseTalent({ page: 1 })).items.find((item) => item.talentId === talent.talentId)!;

  it('keeps a picture of work private until an admin approves it, and clears it when removed', async () => {
    const added = await show(talent).add({ title: 'School uniforms', about: 'Forty pupils', mimeType: 'image/jpeg', base64: await jpeg() });
    expect(added.status).toBe('pending');
    expect(await sampleForViewer(added.id, 'full', client)).toBeNull();
    expect(await sampleForViewer(added.id, 'thumb', null)).toBeNull();
    expect((await show(client).ofTalent({ talentId: talent.talentId })).samples).toEqual([]);
    expect((await card()).samples).toEqual([]);

    const own = await sampleForViewer(added.id, 'full', talent);
    const meta = await sharp(own!.image).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 900, height: 600 });
    expect(meta.exif).toBeUndefined();

    await expect(show(client).adminQueue()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(show(talent).adminReview({ id: added.id, decision: 'approve' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await show(boss).adminQueue()).map((row) => row.id)).toContain(added.id);
    await expect(show(boss).adminReview({ id: added.id, decision: 'reject' })).rejects.toMatchObject({ message: 'WORK_NOTE_REQUIRED' });
    await show(boss).adminReview({ id: added.id, decision: 'approve' });
    await expect(show(boss).adminReview({ id: added.id, decision: 'reject', note: 'Too late' })).rejects.toMatchObject({ code: 'CONFLICT' });

    expect((await sharp((await sampleForViewer(added.id, 'thumb', client))!.image).metadata()).width).toBe(320);
    expect((await card()).samples).toMatchObject([{ id: added.id, title: 'School uniforms' }]);
    await qw(talent).setListingStatus({ status: 'paused' });
    expect(await sampleForViewer(added.id, 'full', client)).toBeNull();
    await expect(show(client).ofTalent({ talentId: talent.talentId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await show(talent).ofTalent({ talentId: talent.talentId })).toMatchObject({ hidden: 'paused', card: { offer: `Tailoring ${tag}` } });
    await qw(talent).setListingStatus({ status: 'active' });

    await expect(show(hidden).remove({ id: added.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await show(talent).remove({ id: added.id });
    expect(await sampleForViewer(added.id, 'full', talent)).toBeNull();
    const { rows } = await admin!.query(`select image, thumb from public.quickwork_work_samples where id = $1`, [added.id]);
    expect(rows[0]).toEqual({ image: null, thumb: null });
  });

  it('refuses contact details, bad files, a seventh picture and people without a profile or the pledge', async () => {
    const base64 = await jpeg(400, 400);
    const add = (title: string, about?: string, file = base64) => show(talent).add({ title, about, mimeType: 'image/jpeg', base64: file });
    await expect(add('Call 0977 123 456')).rejects.toMatchObject({ message: 'QW_OFFER_CONTACT' });
    await expect(add('My site', 'www.example.com')).rejects.toMatchObject({ message: 'QW_OFFER_CONTACT' });
    await expect(add('Not a picture', undefined, Buffer.from('<svg onload=alert(1)></svg>'.repeat(4)).toString('base64'))).rejects.toMatchObject({ message: 'WORK_NOT_AN_IMAGE' });
    await expect(add('Tiny', undefined, await jpeg(200, 900))).rejects.toMatchObject({ message: 'WORK_TOO_SMALL' });
    const input = { title: 'Work', mimeType: 'image/jpeg' as const, base64 };
    await expect(show(client).add(input)).rejects.toMatchObject({ message: 'WORK_NEEDS_PROFILE' });
    await expect(show(await person('unpledged', { talent: true, pledged: false })).add(input)).rejects.toMatchObject({ message: 'PLEDGE_REQUIRED' });
    await expect(show(null).add(input)).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    // Eight at once: six are kept whatever the order.
    const all = await Promise.allSettled(Array.from({ length: 8 }, (_, n) => add(`Piece ${n}`)));
    expect(all.filter((one) => one.status === 'fulfilled')).toHaveLength(6);
    expect(all.filter((one) => one.status === 'rejected').map((one) => (one as PromiseRejectedResult).reason.message)).toEqual(['WORK_FULL', 'WORK_FULL']);
    // One removed earlier today and six kept: five more can be tried today.
    for (let n = 0; n < 5; n += 1) {
      await show(talent).remove({ id: (await show(talent).mine()).samples[0]!.id });
      await add(`Again ${n}`);
    }
    await show(talent).remove({ id: (await show(talent).mine()).samples[0]!.id });
    await expect(add('One too many')).rejects.toMatchObject({ message: 'WORK_DAILY' });
  });

  it('lets only the client of a paid booking review it, once, and counts each client once', async () => {
    expect((await card()).standing).toEqual({ jobs: 0, reviews: 0, rating: null });
    const unpaid = await booking(client, talent, 'completed');
    const paid = await booking(client, talent);
    await expect(reviews(client).give({ bookingId: unpaid, ...answers })).rejects.toMatchObject({ message: 'REVIEW_NOT_PAID' });
    for (const outsider of [talent, second, boss]) await expect(reviews(outsider).give({ bookingId: paid, ...answers })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(reviews(client).give({ bookingId: paid, ...answers, comment: 'Reach her on 0977123456' })).rejects.toMatchObject({ message: 'QW_OFFER_CONTACT' });
    await expect(reviews(client).give({ bookingId: paid, ...answers, quality: 6 })).rejects.toMatchObject({ code: 'BAD_REQUEST' });

    expect((await bookings(client).mine()).asClient.find((row) => row.id === paid)!.can.review).toBe(true);
    const twice = await Promise.allSettled([1, 2].map(() => reviews(client).give({ bookingId: paid, ...answers, comment: 'Neat work' })));
    expect(twice.map((one) => one.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await bookings(client).mine()).asClient.find((row) => row.id === paid)!.can.review).toBe(false);
    expect((await card()).standing).toEqual({ jobs: 1, reviews: 1, rating: 4 });

    // The same client again with ones, then another client with fives: (avg(4, 1) + 5) / 2 = 3.75.
    await reviews(client).give({ bookingId: await booking(client, talent), ...answers, quality: 1, communication: 1, initiative: 1 });
    await reviews(second).give({ bookingId: await booking(second, talent), ...answers, communication: 5, initiative: 5 });
    expect((await card()).standing).toEqual({ jobs: 3, reviews: 3, rating: 3.8 });

    expect((await show(second).ofTalent({ talentId: talent.talentId })).standing).toEqual((await card()).standing);

    const { rows } = await admin!.query(`select kind from public.quickwork_notices where user_id = $1 and booking_id = $2`, [talent.userId, paid]);
    expect(rows).toEqual([{ kind: 'review_received' }]);
    const seen = JSON.stringify(await show(second).ofTalent({ talentId: talent.talentId }));
    expect(seen).toContain('Neat work');
    for (const secret of [client.userId, client.email, 'Private title', paid]) expect(seen).not.toContain(secret);
  });

  it('gives the talent one reply and one check by Levav, and never lets anyone change the answers', async () => {
    const id = await booking(second, talent);
    await reviews(second).give({ bookingId: id, ...answers, comment: 'Did not finish' });
    await expect(reviews(second).reply({ bookingId: id, reply: 'As the client' })).rejects.toMatchObject({ message: 'REVIEW_UNAVAILABLE' });
    await expect(reviews(hidden).report({ bookingId: id, note: 'Not my booking at all' })).rejects.toMatchObject({ message: 'REVIEW_UNAVAILABLE' });
    await reviews(talent).reply({ bookingId: id, reply: 'It was finished on the day.' });
    await expect(reviews(talent).reply({ bookingId: id, reply: 'And another thing' })).rejects.toMatchObject({ message: 'REVIEW_UNAVAILABLE' });
    await reviews(talent).report({ bookingId: id, note: 'The work was finished and accepted.' });

    const asClient = (await bookings(second).mine()).asClient.find((row) => row.id === id)!;
    expect(asClient.review).toMatchObject({ reported: false, decided: false, removed: false });
    await expect(reviews(talent).adminReported()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const row = (await reviews(boss).adminReported()).find((one) => one.comment === 'Did not finish')!;
    await expect(reviews(talent).adminDecide({ id: row.id, decision: 'remove', note: 'I say so' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(reviews({ ...talent, accessLevel: 'admin' }).adminDecide({ id: row.id, decision: 'remove', note: 'About myself' })).rejects.toMatchObject({ message: 'REVIEW_OWN' });
    const before = (await card()).standing;
    await reviews(boss).adminDecide({ id: row.id, decision: 'remove', note: 'The client accepted the work.' });
    await expect(reviews(boss).adminDecide({ id: row.id, decision: 'keep', note: 'Changed my mind' })).rejects.toMatchObject({ code: 'CONFLICT' });
    expect((await card()).standing.reviews).toBe(before.reviews - 1);
    expect(JSON.stringify(await show(client).ofTalent({ talentId: talent.talentId }))).not.toContain('Did not finish');
    // Taken down is not a way to write a second one.
    await expect(reviews(second).give({ bookingId: id, ...answers })).rejects.toMatchObject({ message: 'REVIEW_DONE' });

    for (const change of ['quality = 1', `comment = 'changed'`, 'talent_id = talent_id']) await expect(app!.query(`update public.quickwork_reviews set ${change} where id = $1`, [row.id])).rejects.toThrow(/permission denied/);
    await expect(app!.query(`delete from public.quickwork_reviews where id = $1`, [row.id])).rejects.toThrow(/permission denied/);
    await expect(app!.query(`update public.quickwork_work_samples set title = 'changed'`)).rejects.toThrow(/permission denied/);
  });

  it('does not show a talent nobody can see, or anything to a member without the pledge', async () => {
    await expect(show(client).ofTalent({ talentId: hidden.talentId })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await show(hidden).ofTalent({ talentId: hidden.talentId })).toMatchObject({ hidden: 'none', card: null, photoUrl: null, standing: { rating: null } });
    expect(await show(client).ofTalent({ talentId: talent.talentId })).toMatchObject({ hidden: null, verified: true, card: { offer: `Tailoring ${tag}`, rateNgwee: 10000 } });
    await expect(show(await person('nopledge', { pledged: false })).ofTalent({ talentId: talent.talentId })).rejects.toMatchObject({ message: 'PLEDGE_REQUIRED' });
    await expect(show(null).ofTalent({ talentId: talent.talentId })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('tells the owner the true reason their card is not in Find talent', async () => {
    const mine = async () => (await show(talent).ofTalent({ talentId: talent.talentId })).hidden;
    const set = (change: string) => admin!.query(`update public.quickwork_availability set ${change} where talent_id = $1`, [talent.talentId]);
    expect(await mine()).toBeNull();
    await set(`available_until = current_date - 2`);
    expect(await mine()).toBe('ended');
    await set(`available_until = null`);
    await admin!.query(`create temp table if not exists kept as select * from public.age_confirmations where user_id = '${talent.userId}'`);
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [talent.userId]);
    expect(await mine()).toBe('age');
    await admin!.query(`insert into public.age_confirmations select * from kept`);
    await admin!.query(`update public.talents set vetting_status = 'pending' where id = $1`, [talent.talentId]);
    expect(await mine()).toBe('other');
    await admin!.query(`update public.talents set vetting_status = 'vetted' where id = $1`, [talent.talentId]);
    expect(await mine()).toBeNull();
  });

  it('never shows a paused offer to a client who can see the person through a QuickOffer', async () => {
    await qw(talent).setListingStatus({ status: 'paused' });
    const { rows } = await admin!.query<{ id: string }>(
      `insert into public.quickwork_tasks (client_user_id, title, details, done_means, category, province, starts_on, hours, budget_ngwee, budget_unit)
       values ($1, 'A task', 'Details of the task', 'It is done', 'administration', 'Lusaka', current_date + 7, 4, 500000, 'job') returning id`, [second.userId]);
    await admin!.query(`insert into public.quickwork_offers (task_id, talent_id, talent_user_id, price_ngwee, starts_at, message) values ($1, $2, $3, 400000, now() + interval '7 days', 'I can do this work')`, [rows[0]!.id, talent.talentId, talent.userId]);
    expect(await show(second).ofTalent({ talentId: talent.talentId })).toMatchObject({ card: null, hidden: null, verified: true });
    expect((await show(talent).ofTalent({ talentId: talent.talentId })).hidden).toBe('paused');
    await qw(talent).setListingStatus({ status: 'active' });
  });
});
