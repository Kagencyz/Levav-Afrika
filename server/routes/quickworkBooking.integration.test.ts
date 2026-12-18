/**
 * PDR-0036 against a real, fully migrated Postgres as `levav_app`: the phone check, then a booking
 * from request to paid, with every refusal on the direct API path. SMS goes to a fake sender.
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

import { phoneRouter } from './phone.js';
import { quickworkRouter } from './quickwork.js';
import { quickworkBookingRouter } from './quickworkBooking.js';
import { setSmsSender } from '../lib/sms/index.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';

type Person = { userId: string; email: string; accessLevel: 'standard' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
const sent: { to: string; message: string }[] = [];
let smsWorks = true;

async function person(key: string, opts: { talent?: boolean; phone?: string } = {}): Promise<Person & { talentId?: string }> {
  const email = `bk-${key}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{"name":"${key} Banda"}') returning id`, [email]);
  const id = rows[0]!.id;
  await admin!.query(`update public.users set name = $2 where id = $1`, [id, `${key} Banda`]);
  let talentId: string | undefined;
  if (opts.talent) {
    const t = await admin!.query<{ id: string }>(`insert into public.talents (user_id, name, phone, vetting_status) values ($1, $2, $3, 'vetted') returning id`, [id, `${key} Phiri`, opts.phone ?? '0977000111']);
    talentId = t.rows[0]!.id;
    await admin!.query(`insert into public.pledge_signatures (user_id, version, signed_name) values ($1, $2, 'Test Person')`, [id, PLEDGE_VERSION]);
  }
  return { userId: id, email, accessLevel: 'standard', talentId };
}

const phone = (who: Person | null) => phoneRouter.createCaller({ user: who, session: {} });
const booking = (who: Person | null) => quickworkBookingRouter.createCaller({ user: who, session: {} });
const qw = (who: Person) => quickworkRouter.createCaller({ user: who, session: {} });
const lastCode = () => /\b(\d{6})\b/.exec(sent.at(-1)?.message ?? '')?.[1] ?? '';

/** A date and time in Lusaka, hours from now. */
function lusaka(hoursFromNow: number) {
  const at = new Date(Date.now() + hoursFromNow * 3_600_000 + 2 * 3_600_000);
  return { date: at.toISOString().slice(0, 10), time: at.toISOString().slice(11, 16) };
}
const setStart = (id: string, hoursFromNow: number) =>
  admin!.query(`update public.quickwork_bookings set starts_at = now() + make_interval(mins => $2::int) where id = $1`, [id, Math.round(hoursFromNow * 60)]);

const listing = {
  offer: `Bookkeeping ${tag}`,
  category: 'accounting-finance' as const,
  skills: [],
  windows: [{ day: 'sat' as const, from: '09:00', to: '13:00' }],
  rate: 100,
  rateUnit: 'hour' as const,
  minHours: 2,
  maxHours: 8,
  province: 'Lusaka' as const,
  onSite: true,
  remote: false,
};
const request = (talentId: string, hoursFromNow = 48) => ({
  talentId,
  title: 'Balance the November books',
  details: 'Reconcile the cash book and receipts for one month.',
  doneMeans: 'Cash book matches the bank statement.',
  ...lusaka(hoursFromNow),
  hours: 4,
  province: 'Lusaka' as const,
  remote: false,
  price: 400,
  priceUnit: 'job' as const,
});

describe.runIf(enabled)('phone check and QuickWork booking against Postgres as levav_app', () => {
  let client: Person;
  let other: Person;
  let talent: Awaited<ReturnType<typeof person>>;

  beforeAll(async () => {
    setSmsSender({ send: async (to, message) => { if (!smsWorks) return { ok: false, reason: 'DOWN' }; sent.push({ to, message }); return { ok: true }; } });
    client = await person('client');
    other = await person('other');
    talent = await person('talent', { talent: true, phone: '+260 977 123456' });
    await qw(talent).saveListing(listing);
  });
  afterAll(async () => {
    setSmsSender(undefined);
    await admin?.end();
  });

  it('verifies a phone with a code, five tries, one account per number', async () => {
    expect(await phone(client).status()).toMatchObject({ verified: false, available: true });
    await expect(phone(client).start({ phone: '0123456789' })).rejects.toMatchObject({ message: 'PHONE_INVALID' });
    expect(await phone(client).start({ phone: '097 1112233' })).toEqual({ sentTo: '097•••2233' });
    expect(sent.at(-1)!.to).toBe('0971112233');
    expect(await phone(client).confirm({ code: lastCode() === '000000' ? '111111' : '000000' })).toEqual({ ok: false, error: 'CODE_WRONG' });
    const { rows } = await admin!.query(`select code_hash from public.phone_challenges where user_id = $1`, [client.userId]);
    expect(rows[0].code_hash).not.toContain(lastCode());
    expect(await phone(client).confirm({ code: lastCode() })).toEqual({ ok: true, phone: '097•••2233' });
    expect(await phone(client).status()).toMatchObject({ verified: true, phone: '097•••2233' });
    await expect(phone(other).start({ phone: '0971112233' })).rejects.toMatchObject({ code: 'CONFLICT', message: 'PHONE_TAKEN' });
  });

  it('locks a code after five wrong tries and limits sends', async () => {
    await phone(other).start({ phone: '0961234000' });
    const wrong = lastCode() === '999999' ? '888888' : '999999';
    for (let n = 0; n < 4; n += 1) expect(await phone(other).confirm({ code: wrong })).toEqual({ ok: false, error: 'CODE_WRONG' });
    expect(await phone(other).confirm({ code: wrong })).toEqual({ ok: false, error: 'CODE_LOCKED' });
    await expect(phone(other).confirm({ code: lastCode() })).rejects.toMatchObject({ message: 'CODE_LOCKED' });
    await phone(other).start({ phone: '0961234000' });
    await phone(other).start({ phone: '0961234000' });
    await expect(phone(other).start({ phone: '0961234000' })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'PHONE_TOO_MANY' });
  });

  it('says so when SMS cannot be sent', async () => {
    smsWorks = false;
    const fresh = await person('nosms');
    await expect(phone(fresh).start({ phone: '0951234567' })).rejects.toMatchObject({ message: 'SMS_FAILED' });
    smsWorks = true;
    setSmsSender(null);
    await expect(phone(fresh).start({ phone: '0951234567' })).rejects.toMatchObject({ message: 'SMS_UNAVAILABLE' });
    setSmsSender({ send: async (to, message) => { sent.push({ to, message }); return { ok: true }; } });
  });

  it('refuses bookings without a verified phone, for the talent themself, or outside the rules', async () => {
    await expect(booking(null).create(request(talent.talentId!))).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(booking(other).create(request(talent.talentId!))).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'PHONE_REQUIRED' });
    await admin!.query(`insert into public.phone_verifications (user_id, phone) values ($1, '0977123456')`, [talent.userId]);
    await expect(booking(talent).create(request(talent.talentId!))).rejects.toMatchObject({ message: 'QW_BOOK_SELF' });
    await expect(booking(client).create({ ...request(talent.talentId!), hours: 1 })).rejects.toMatchObject({ message: 'QW_BOOK_HOURS' });
    await expect(booking(client).create(request(talent.talentId!, 0.1))).rejects.toMatchObject({ message: 'QW_BOOK_TIME' });
    await expect(booking(client).create(request(crypto.randomUUID()))).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('runs a booking from request to paid, sharing numbers only once accepted', async () => {
    const { id } = await booking(client).create(request(talent.talentId!));
    expect(sent.at(-1)).toMatchObject({ to: '0977123456' });
    expect(sent.at(-1)!.message.length).toBeLessThanOrEqual(160);
    await expect(booking(client).create(request(talent.talentId!))).rejects.toMatchObject({ code: 'CONFLICT', message: 'QW_BOOK_PENDING' });

    let mine = await booking(client).mine();
    expect(mine.asClient[0]).toMatchObject({ id, status: 'requested', otherPhone: null, otherName: 'talent Phiri' });
    expect((await booking(talent).mine()).asTalent[0]).toMatchObject({ id, otherPhone: null, can: { respond: true } });
    // Strangers and the wrong side cannot move it.
    await expect(booking(other).respond({ id, accept: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(booking(client).respond({ id, accept: true })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await booking(other).mine()).asClient).toHaveLength(0);

    await booking(talent).respond({ id, accept: true });
    expect(sent.at(-1)).toMatchObject({ to: '0971112233' });
    mine = await booking(client).mine();
    expect(mine.asClient[0]).toMatchObject({ status: 'accepted', otherPhone: '0977123456' });
    expect((await booking(talent).mine()).asTalent[0]!.otherPhone).toBe('0971112233');
    await expect(booking(talent).respond({ id, accept: true })).rejects.toMatchObject({ code: 'CONFLICT', message: 'QW_BOOKING_ACCEPTED' });

    await expect(booking(talent).start({ id })).rejects.toMatchObject({ message: 'QW_CHECKIN_TOO_EARLY' });
    await setStart(id, 0.25);
    await booking(talent).start({ id });
    await booking(client).confirmArrival({ id });
    await booking(talent).done({ id });
    await expect(booking(talent).complete({ id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await booking(client).complete({ id });
    expect(await booking(client).confirmPaid({ id })).toEqual({ status: 'completed' });
    await expect(booking(client).confirmPaid({ id })).rejects.toMatchObject({ message: 'QW_ALREADY_CONFIRMED' });
    expect(await booking(talent).confirmPaid({ id })).toEqual({ status: 'paid' });

    const { rows } = await admin!.query(`select event from public.quickwork_booking_events where booking_id = $1 order by at, id`, [id]);
    expect(rows.map((row) => row.event)).toEqual(
      expect.arrayContaining(['requested', 'accepted', 'started', 'arrival_confirmed', 'done', 'completed', 'payment_confirmed']),
    );
    await expect(admin!.query(`set role levav_app; delete from public.quickwork_booking_events where booking_id = '${id}'`)).rejects.toThrow(/permission denied/);
    await admin!.query('reset role');
  });

  it('records late cancellations and no-shows, and lets one tap win', async () => {
    const first = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: first.id, accept: true });
    expect(await booking(client).cancel({ id: first.id })).toEqual({ status: 'cancelled', late: false });

    const second = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: second.id, accept: true });
    await setStart(second.id, 5);
    expect(await booking(talent).cancel({ id: second.id })).toEqual({ status: 'cancelled', late: true });

    const third = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: third.id, accept: true });
    await expect(booking(client).noShow({ id: third.id })).rejects.toMatchObject({ message: 'QW_NO_SHOW_TOO_EARLY' });
    await setStart(third.id, -3);
    expect(await booking(client).noShow({ id: third.id })).toEqual({ status: 'no_show' });

    const fourth = await booking(client).create(request(talent.talentId!));
    const taps = await Promise.allSettled([booking(talent).respond({ id: fourth.id, accept: true }), booking(client).cancel({ id: fourth.id }), booking(talent).respond({ id: fourth.id, accept: false })]);
    expect(taps.filter((tap) => tap.status === 'fulfilled')).toHaveLength(1);
  });

  it('does not book talent whose card is paused', async () => {
    await qw(talent).setListingStatus({ status: 'paused' });
    await expect(booking(client).create(request(talent.talentId!))).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'QW_BOOK_UNAVAILABLE' });
    await qw(talent).setListingStatus({ status: 'active' });
  });
});
