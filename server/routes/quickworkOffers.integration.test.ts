/** PDR-0063 against a migrated Postgres as `levav_app`: who may offer, who sees what, and an offer becoming an agreement. */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  return { db: drizzle(new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' }), { schema }) };
});

import { AGREEMENT_VERSION } from '../lib/quickworkAgreement.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';
import { photoForViewer } from '../lib/talentPhotoServe.js';
import { setSmsSender } from '../lib/sms/index.js';
import { quickworkRouter } from './quickwork.js';
import { quickworkBookingRouter } from './quickworkBooking.js';
import { quickworkOffersRouter } from './quickworkOffers.js';

type Person = { userId: string; email: string; accessLevel: 'standard'; talentId?: string };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
let n = 0;
async function person(opts: { talent?: boolean; vetted?: boolean; pledged?: boolean; adult?: boolean } = {}): Promise<Person> {
  const email = `of-${(n += 1)}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{"name":"Person Banda"}') returning id`, [email]);
  const id = rows[0]!.id;
  let talentId: string | undefined;
  if (opts.talent) {
    talentId = (await admin!.query<{ id: string }>(`insert into talents (user_id, name, phone, vetting_status) values ($1, $2, '0977000111', $3) returning id`, [id, `Talent${n} Phiri`, opts.vetted === false ? 'pending' : 'vetted'])).rows[0]!.id;
    if (opts.pledged !== false) await admin!.query(`insert into pledge_signatures (user_id, version, signed_name) values ($1, $2, 'Test Person')`, [id, PLEDGE_VERSION]);
  }
  // The test database confirms everyone's age as they are created.
  if (opts.adult === false) await admin!.query(`delete from age_confirmations where user_id = $1`, [id]);
  return { userId: id, email, accessLevel: 'standard', talentId };
}
const session = () => ({ setToken: () => {}, clearToken: () => {} });
const ctx = (who: Person | null) => ({ user: who, session: session() }) as never;
const qw = (who: Person | null) => quickworkRouter.createCaller(ctx(who));
const offers = (who: Person | null) => quickworkOffersRouter.createCaller(ctx(who));
const booking = (who: Person | null) => quickworkBookingRouter.createCaller(ctx(who));
const lusaka = (days: number) => new Date(Date.now() + days * 86_400_000 + 2 * 3_600_000).toISOString().slice(0, 10);
const task = { title: 'Balance the books', details: 'One month of sales and stock for a small shop.', doneMeans: 'A balanced ledger', category: 'accounting-finance' as const, province: 'Lusaka' as const, remote: false, startsOn: lusaka(5), hours: 8, budget: 1500, budgetUnit: 'job' as const };
const offer = (taskId: string, price = 1500, message = 'I have kept the books of three shops like this one.') => ({ taskId, price, date: lusaka(6), time: '09:00', message });
const signed = { signedName: 'Client Banda', agreementVersion: AGREEMENT_VERSION, phone: '0966111222' };
const choose = (row: { id: string; priceNgwee: number; startsAt: Date }) => ({ offerId: row.id, priceNgwee: row.priceNgwee, startsAt: row.startsAt, ...signed });

describe.runIf(enabled)('QuickOffer (PDR-0063)', () => {
  let client: Person; let mary: Person; let john: Person; let taskId: string;
  beforeAll(() => { setSmsSender(null); });
  beforeEach(async () => {
    client = await person(); mary = await person({ talent: true }); john = await person({ talent: true });
    taskId = (await qw(client).createTask(task)).id;
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  afterAll(async () => { setSmsSender(undefined); await admin?.end(); });

  it('is for checked, pledged adults, on somebody else’s open task', async () => {
    await expect(offers(null).send(offer(taskId))).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(offers(await person()).send(offer(taskId))).rejects.toMatchObject({ message: 'QW_NEEDS_PROFILE' });
    await expect(offers(await person({ talent: true, vetted: false })).send(offer(taskId))).rejects.toMatchObject({ message: 'QW_NEEDS_VETTING' });
    await expect(offers(await person({ talent: true, pledged: false })).send(offer(taskId))).rejects.toMatchObject({ message: 'PLEDGE_REQUIRED' });
    await expect(offers(await person({ talent: true, adult: false })).send(offer(taskId))).rejects.toMatchObject({ message: 'AGE_CONFIRMATION_REQUIRED' });
    const own = (await qw(mary).createTask(task)).id;
    await expect(offers(mary).send(offer(own))).rejects.toMatchObject({ message: 'QW_OFFER_SELF' });
    await expect(offers(mary).send(offer(taskId, 999))).rejects.toMatchObject({ message: 'QW_PRICE_MIN' });
    await expect(offers(mary).send({ ...offer(taskId), date: lusaka(-1) })).rejects.toMatchObject({ message: 'QW_BOOK_TIME' });
    await expect(offers(mary).send(offer(taskId, 1500, 'Call me on 0977 123 456 to agree.'))).rejects.toMatchObject({ message: 'QW_OFFER_CONTACT' });
    await qw(client).closeTask({ id: taskId });
    await expect(offers(mary).send(offer(taskId))).rejects.toMatchObject({ message: 'QW_OFFER_TASK' });
  });

  it('shows the client every offer and each talent only their own', async () => {
    await offers(mary).send(offer(taskId, 1200));
    await offers(john).send(offer(taskId, 1800));
    const seen = await offers(client).onMyTasks();
    // The earlier offer first: neither the cheaper nor the dearer is favoured.
    expect(seen.map((row) => row.priceNgwee)).toEqual([120_000, 180_000]);
    expect(Object.keys(seen[0]!)).not.toEqual(expect.arrayContaining(['phone']));
    expect((await offers(mary).mine()).map((row) => row.priceNgwee)).toEqual([120_000]);
    expect(await offers(mary).onMyTasks()).toEqual([]);
    expect(await offers(await person()).onMyTasks()).toEqual([]);
    // Nothing in the open task tells one talent about another.
    expect(JSON.stringify((await qw(mary).browseTasks({ page: 1 })).items.find((item) => item.id === taskId))).not.toMatch(/offer/i);
    await expect(offers(john).withdraw({ id: seen[0]!.id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('puts experience before price', async () => {
    await offers(mary).send(offer(taskId, 1000));
    await offers(john).send(offer(taskId, 3000));
    await admin!.query(`insert into quickwork_bookings (client_user_id, talent_id, talent_user_id, title, details, done_means, starts_at, hours, remote, price_ngwee, price_unit, status) values ($1,$2,$3,'Past work','Past work done well','Done',now() - interval '9 days',4,true,100000,'job','paid')`, [client.userId, john.talentId, john.userId]);
    expect((await offers(client).onMyTasks()).map((row) => [row.talentId, row.completed])).toEqual([[john.talentId, 1], [mary.talentId, 0]]);
  });

  it('keeps one offer each, which can be changed and withdrawn', async () => {
    const sent = await Promise.all([offers(mary).send(offer(taskId, 1500)), offers(mary).send(offer(taskId, 1600))]);
    expect(sent[0]!.id).toBe(sent[1]!.id);
    await offers(mary).send(offer(taskId, 2000));
    expect((await offers(client).onMyTasks()).map((row) => row.priceNgwee)).toEqual([200_000]);
    await offers(mary).withdraw({ id: sent[0]!.id });
    expect(await offers(client).onMyTasks()).toEqual([]);
    expect((await offers(mary).mine())[0]!.state).toBe('withdrawn');
    await offers(mary).send(offer(taskId, 1700));
    expect((await offers(mary).mine())[0]).toMatchObject({ state: 'sent', priceNgwee: 170_000 });
  });

  it('becomes an agreement on the server’s figures, and closes the task when both have signed', async () => {
    await offers(mary).send(offer(taskId, 1700));
    await offers(john).send(offer(taskId, 1600));
    const [first, second] = await offers(client).onMyTasks();
    await expect(booking(await person()).chooseOffer(choose(first!))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(booking(john).chooseOffer(choose(first!))).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(booking(client).chooseOffer({ ...choose(first!), priceNgwee: 100_000 })).rejects.toMatchObject({ message: 'QW_OFFER_CHANGED' });
    await expect(booking(client).chooseOffer({ ...choose(first!), signedName: '..' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(booking(client).chooseOffer({ ...choose(first!), agreementVersion: 'old' })).rejects.toMatchObject({ message: 'QW_TERMS_CHANGED' });
    const both = await Promise.allSettled([booking(client).chooseOffer(choose(first!)), booking(client).chooseOffer(choose(second!))]);
    expect(both.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const winner = both[0]!.status === 'fulfilled' ? { who: mary, price: 170_000 } : { who: john, price: 160_000 };
    const mine = (await booking(winner.who).mine()).asTalent[0]!;
    expect(mine).toMatchObject({ title: task.title, details: task.details, hours: 8, priceNgwee: winner.price, status: 'requested', otherPhone: null, agreement: { clientSignedName: 'Client Banda', talentSignedName: null } });
    expect((await offers(winner.who).mine())[0]!.state).toBe('chosen');
    await expect(offers(winner.who).send(offer(taskId, 9000))).rejects.toMatchObject({ message: 'QW_OFFER_CHOSEN' });
    await expect(offers(winner.who).withdraw({ id: (await offers(winner.who).mine())[0]!.id })).rejects.toMatchObject({ message: 'QW_OFFER_CHOSEN' });
    expect((await qw(client).myTasks())[0]!.status).toBe('open');
    await booking(winner.who).respond({ id: mine.id, accept: true, signedName: 'Talent Phiri', agreementVersion: AGREEMENT_VERSION });
    expect((await qw(client).myTasks())[0]!.status).toBe('closed');
    const loser = winner.who === mary ? john : mary;
    expect((await offers(loser).mine())[0]!.state).toBe('closed');
    expect((await offers(winner.who).mine())[0]!.state).toBe('agreed');
  });

  it('lets the client choose someone else when the first says no', async () => {
    await offers(mary).send(offer(taskId));
    await offers(john).send(offer(taskId));
    const [first, second] = await offers(client).onMyTasks();
    const { id } = await booking(client).chooseOffer(choose(first!));
    await expect(booking(client).chooseOffer(choose(second!))).rejects.toMatchObject({ message: 'QW_OFFER_WAITING' });
    await booking(mary).respond({ id, accept: false });
    expect((await offers(mary).mine())[0]!.state).toBe('declined');
    await expect(booking(client).chooseOffer(choose(first!))).rejects.toMatchObject({ message: 'QW_OFFER_GONE' });
    await booking(client).chooseOffer(choose(second!));
  });

  it('does not let a talent who is no longer checked be chosen', async () => {
    await offers(mary).send(offer(taskId));
    const [first] = await offers(client).onMyTasks();
    await admin!.query(`update talents set vetting_status = 'pending' where id = $1`, [mary.talentId]);
    expect(await offers(client).onMyTasks()).toEqual([]);
    await expect(booking(client).chooseOffer(choose(first!))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('shows the photo of someone who made an offer to that client only, while the task is open', async () => {
    await admin!.query(`insert into talent_photos (talent_id, user_id, image, sha256, bytes, status) values ($1, $2, 'x', repeat('a', 64), 1, 'approved')`, [mary.talentId, mary.userId]);
    const viewer = (who: Person) => ({ userId: who.userId, email: who.email, accessLevel: 'standard' as const });
    expect(await photoForViewer(mary.talentId!, viewer(client))).toBeNull();
    await offers(mary).send(offer(taskId));
    expect(await photoForViewer(mary.talentId!, viewer(client))).not.toBeNull();
    expect(await photoForViewer(mary.talentId!, viewer(john))).toBeNull();
    await qw(client).closeTask({ id: taskId });
    expect(await photoForViewer(mary.talentId!, viewer(client))).toBeNull();
  });

  it('emails each side once, within the daily limit, and never loses an offer over an email', async () => {
    await admin!.query(`update quickwork_offers set client_emailed_at = null, talent_emailed_at = null`);
    vi.stubEnv('RESEND_API_KEY', 'test');
    const posted: { to: string[] }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => { posted.push(JSON.parse(init.body)); return new Response('{"id":"x"}', { status: 200 }); });
    await offers(mary).send(offer(taskId));
    await offers(mary).send(offer(taskId, 1900));
    await offers(john).send(offer(taskId));
    expect(posted.map((mail) => mail.to[0])).toEqual([client.email]);
    const [first] = await offers(client).onMyTasks();
    await booking(client).chooseOffer(choose(first!));
    expect(posted.map((mail) => mail.to[0])).toEqual([client.email, mary.email]);
    await admin!.query(`update quickwork_offers set client_emailed_at = now(), talent_emailed_at = now()`);
    for (let i = 0; i < 5; i += 1) { const t = (await qw(await person()).createTask(task)).id; await offers(await person({ talent: true })).send(offer(t)); }
    // The day's allowance is used up, so these offers arrive without an email.
    expect(posted).toHaveLength(2);
    const before = posted.length;
    vi.stubGlobal('fetch', async () => { throw new Error('down'); });
    await admin!.query(`update quickwork_offers set client_emailed_at = null, talent_emailed_at = null`);
    const t = (await qw(client).createTask(task)).id;
    await offers(john).send(offer(t));
    expect(await offers(client).onMyTasks()).toHaveLength(3);
    expect(posted.length).toBe(before);
  });

  it('gives browsers no way to the table', async () => {
    const { rows } = await admin!.query(`select 1 from information_schema.role_table_grants where table_name = 'quickwork_offers' and grantee in ('anon', 'authenticated', 'PUBLIC')`);
    expect(rows).toEqual([]);
  });
});
