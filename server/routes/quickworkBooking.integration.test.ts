/**
 * PDR-0036 against a real, fully migrated Postgres as `levav_app`: the phone check, then a booking
 * from request to paid, with every refusal on the direct API path. SMS goes to a fake sender.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
const AGE_REQUIRED = 'AGE_CONFIRMATION_REQUIRED';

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
import { SMS_TEXT } from '../lib/sms/messages.js';
import { AGREEMENT_VERSION } from '../lib/quickworkAgreement.js';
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
/** Moves the clock, not the agreement: the trigger that protects signed terms is stepped around for this alone. */
const setStart = async (id: string, hoursFromNow: number) => {
  const db = await admin!.connect();
  try {
    await db.query('set session_replication_role = replica');
    await db.query(`update public.quickwork_bookings set starts_at = now() + make_interval(mins => $2::int) where id = $1`, [id, Math.round(hoursFromNow * 60)]);
  } finally {
    await db.query('set session_replication_role = origin');
    db.release();
  }
};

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
const signed = { signedName: 'Talent Phiri', agreementVersion: AGREEMENT_VERSION };
const request = (talentId: string, hoursFromNow = 48) => ({
  talentId,
  title: 'Balance the November books',
  details: 'Reconcile the cash book and receipts for one month.',
  doneMeans: 'Cash book matches the bank statement.',
  ...lusaka(hoursFromNow),
  hours: 4,
  province: 'Lusaka' as const,
  remote: false,
  price: 4000,
  signedName: 'Client Banda',
  agreementVersion: AGREEMENT_VERSION,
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
  // Each test starts on a fresh day, so the daily limits only bite in the test about them.
  beforeEach(async () => {
    await admin!.query(`update public.quickwork_bookings set created_at = created_at - interval '2 days' where talent_user_id = $1`, [talent.userId]);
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
    // Three sends an hour per account; the earlier check on a taken number counted as one.
    await phone(other).start({ phone: '0961234000' });
    await expect(phone(other).start({ phone: '0961234000' })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'PHONE_TOO_MANY' });
  });

  it('counts checks on a number already taken, so numbers cannot be tested in bulk', async () => {
    const prober = await person('prober');
    await expect(phone(prober).start({ phone: '0971112233' })).rejects.toMatchObject({ message: 'PHONE_TAKEN' });
    await expect(phone(prober).start({ phone: '0971112233' })).rejects.toMatchObject({ message: 'PHONE_TAKEN' });
    await expect(phone(prober).start({ phone: '0971112233' })).rejects.toMatchObject({ message: 'PHONE_TAKEN' });
    await expect(phone(prober).start({ phone: '0971112233' })).rejects.toMatchObject({ message: 'PHONE_TOO_MANY' });
    await expect(phone(prober).start({ phone: '0961999888' })).rejects.toMatchObject({ message: 'PHONE_TOO_MANY' });
  });

  it('holds the per-number daily limit when many accounts ask at once', async () => {
    const callers = await Promise.all(Array.from({ length: 8 }, (_, n) => person(`many${n}`)));
    const before = sent.length;
    const results = await Promise.allSettled(callers.map((who) => phone(who).start({ phone: '0955000111' })));
    expect(results.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(5);
    expect(sent.slice(before).filter((message) => message.to === '0955000111')).toHaveLength(5);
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
    // A fixed, approved text: nothing the client typed reaches the talent's phone.
    expect(sent.at(-1)).toEqual({ to: '0977123456', message: SMS_TEXT.bookingRequested });
    await expect(booking(client).create(request(talent.talentId!))).rejects.toMatchObject({ code: 'CONFLICT', message: 'QW_BOOK_PENDING' });

    let mine = await booking(client).mine();
    expect(mine.asClient[0]).toMatchObject({ id, status: 'requested', otherPhone: null, otherName: 'talent Phiri' });
    expect((await booking(talent).mine()).asTalent[0]).toMatchObject({ id, otherPhone: null, can: { respond: true } });
    // Strangers and the wrong side cannot move it.
    await expect(booking(other).respond({ id, accept: true, ...signed })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(booking(client).respond({ id, accept: true, ...signed })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect((await booking(other).mine()).asClient).toHaveLength(0);

    await booking(talent).respond({ id, accept: true, ...signed });
    expect(sent.at(-1)).toEqual({ to: '0971112233', message: SMS_TEXT.bookingAccepted });
    mine = await booking(client).mine();
    expect(mine.asClient[0]).toMatchObject({ status: 'accepted', otherPhone: '0977123456' });
    expect((await booking(talent).mine()).asTalent[0]!.otherPhone).toBe('0971112233');
    await expect(booking(talent).respond({ id, accept: true, ...signed })).rejects.toMatchObject({ code: 'CONFLICT', message: 'QW_BOOKING_ACCEPTED' });

    await expect(booking(talent).start({ id })).rejects.toMatchObject({ message: 'QW_DEPOSIT_FIRST' });
    await setStart(id, 0.25);
    // No work before the down payment, and only the talent can say that it arrived.
    await expect(booking(talent).start({ id })).rejects.toMatchObject({ message: 'QW_DEPOSIT_FIRST' });
    expect((await booking(talent).mine()).asTalent[0]).toMatchObject({ can: { start: false, confirmDeposit: true }, agreement: { depositNgwee: 120_000, balanceNgwee: 280_000, clientSignedName: 'Client Banda', talentSignedName: 'Talent Phiri', version: AGREEMENT_VERSION } });
    await expect(booking(other).confirmDeposit({ id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await booking(client).confirmDeposit({ id });
    await expect(booking(client).confirmDeposit({ id })).rejects.toMatchObject({ message: 'QW_ALREADY_CONFIRMED' });
    await expect(booking(talent).start({ id })).rejects.toMatchObject({ message: 'QW_DEPOSIT_FIRST' });
    await booking(talent).confirmDeposit({ id });
    await setStart(id, 30);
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
      expect.arrayContaining(['requested', 'accepted', 'deposit_confirmed', 'started', 'arrival_confirmed', 'done', 'completed', 'payment_confirmed']),
    );
    await expect(admin!.query(`set role levav_app; delete from public.quickwork_booking_events where booking_id = '${id}'`)).rejects.toThrow(/permission denied/);
    await admin!.query('reset role');
  });

  it('records late cancellations and no-shows, and lets one tap win', async () => {
    const first = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: first.id, accept: true, ...signed });
    expect(await booking(client).cancel({ id: first.id })).toEqual({ status: 'cancelled', late: false });

    const second = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: second.id, accept: true, ...signed });
    await booking(talent).confirmDeposit({ id: second.id });
    await setStart(second.id, 5);
    expect(await booking(talent).cancel({ id: second.id })).toEqual({ status: 'cancelled', late: true });

    const third = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: third.id, accept: true, ...signed });
    await expect(booking(client).noShow({ id: third.id })).rejects.toMatchObject({ message: 'QW_DEPOSIT_FIRST' });
    await booking(talent).confirmDeposit({ id: third.id });
    await expect(booking(client).noShow({ id: third.id })).rejects.toMatchObject({ message: 'QW_NO_SHOW_TOO_EARLY' });
    await setStart(third.id, -3);
    await admin!.query(`update public.quickwork_bookings set deposit_received_at = now() - interval '9 hours' where id = $1`, [third.id]);
    // After the start a no-show cannot be turned into a cancellation by either side.
    await expect(booking(talent).cancel({ id: third.id })).rejects.toMatchObject({ message: 'QW_CANCEL_TOO_LATE' });
    expect((await booking(talent).mine()).asTalent.find((item) => item.id === third.id)!.can.cancel).toBe(false);
    expect(await booking(client).noShow({ id: third.id })).toEqual({ status: 'no_show' });

    // Accept and cancel race: either order is legal, so the test checks the outcome, not the order.
    const raced = await booking(client).create(request(talent.talentId!, 72));
    const race = await Promise.allSettled([booking(talent).respond({ id: raced.id, accept: true, ...signed }), booking(client).cancel({ id: raced.id })]);
    for (const outcome of race) {
      if (outcome.status === 'rejected') expect(outcome.reason).toMatchObject({ code: 'CONFLICT' });
    }
    const [finalRow] = (await admin!.query<{ status: string }>(`select status from public.quickwork_bookings where id = $1`, [raced.id])).rows;
    expect(['accepted', 'cancelled']).toContain(finalRow!.status);
    await booking(client).cancel({ id: raced.id }).catch(() => undefined);

    // Accept and decline on the same request: exactly one can win, whichever runs first.
    const contested = await booking(client).create(request(talent.talentId!, 120));
    const decide = await Promise.allSettled([booking(talent).respond({ id: contested.id, accept: true, ...signed }), booking(talent).respond({ id: contested.id, accept: false })]);
    expect(decide.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
    await booking(client).cancel({ id: contested.id }).catch(() => undefined);

    const fourth = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: fourth.id, accept: true, ...signed });
    // Two cancels at once: exactly one can succeed, whichever runs first.
    const taps = await Promise.allSettled([booking(client).cancel({ id: fourth.id }), booking(client).cancel({ id: fourth.id })]);
    expect(taps.filter((tap) => tap.status === 'fulfilled')).toHaveLength(1);
  });

  it('sends one request text per client and talent a day, however often they cancel', async () => {
    const pest = await person('pest');
    await admin!.query(`insert into public.phone_verifications (user_id, phone) values ($1, '0966000999')`, [pest.userId]);
    const before = sent.filter((message) => message.to === '0977123456').length;
    for (let n = 0; n < 4; n += 1) {
      const { id } = await booking(pest).create(request(talent.talentId!));
      await booking(pest).cancel({ id });
    }
    expect(sent.filter((message) => message.to === '0977123456').length - before).toBe(1);
    await admin!.query(`update public.quickwork_bookings set created_at = now() - interval '2 hours' where client_user_id = $1`, [pest.userId]);
    await admin!.query(
      `insert into public.quickwork_bookings (client_user_id, talent_id, talent_user_id, title, details, done_means, starts_at, hours, province, price_ngwee, price_unit, status)
       select $1, $2, $3, 'x', 'x', 'x', now() + interval '2 days', 4, 'Lusaka', 100, 'job', 'cancelled' from generate_series(1, 16)`,
      [pest.userId, talent.talentId, talent.userId],
    );
    await expect(booking(pest).create(request(talent.talentId!))).rejects.toMatchObject({ message: 'QW_BOOK_DAILY' });
  });

  it('needs both signatures, on the terms each person saw', async () => {
    await expect(booking(client).create({ ...request(talent.talentId!), signedName: ' ' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    await expect(booking(client).create({ ...request(talent.talentId!), agreementVersion: 'old' })).rejects.toMatchObject({ message: 'QW_TERMS_CHANGED' });
    const { id } = await booking(client).create(request(talent.talentId!));
    await expect(booking(talent).respond({ id, accept: true })).rejects.toMatchObject({ message: 'QW_SIGN_FIRST' });
    await expect(booking(talent).respond({ id, accept: true, signedName: 'Talent Phiri', agreementVersion: 'old' })).rejects.toMatchObject({ message: 'QW_TERMS_CHANGED' });
    await expect(booking(client).confirmDeposit({ id })).rejects.toMatchObject({ code: 'CONFLICT' });
    await booking(talent).respond({ id, accept: false });
    await expect(admin!.query(
      `insert into public.quickwork_bookings (client_user_id, talent_id, talent_user_id, title, details, done_means, starts_at, hours, province, price_ngwee, price_unit, deposit_ngwee)
       values ($1, $2, $3, 'x', 'x', 'x', now() + interval '2 days', 4, 'Lusaka', 100, 'job', 101)`, [client.userId, talent.talentId, talent.userId])).rejects.toThrow(/deposit_range/);
  });

  it('marks nobody late while the down payment waits on the other person', async () => {
    const agreed = async () => {
      const { id } = await booking(client).create(request(talent.talentId!));
      await booking(talent).respond({ id, accept: true, ...signed });
      return id;
    };
    const unpaid = await agreed();
    await setStart(unpaid, -1); // Still open to close after the start, because no work could begin.
    expect(await booking(talent).cancel({ id: unpaid })).toEqual({ status: 'cancelled', late: false });
    const neverSent = await agreed();
    await setStart(neverSent, 5);
    expect(await booking(client).cancel({ id: neverSent })).toEqual({ status: 'cancelled', late: true });
    const unconfirmed = await agreed();
    await booking(client).confirmDeposit({ id: unconfirmed });
    await setStart(unconfirmed, 5);
    expect(await booking(client).cancel({ id: unconfirmed })).toEqual({ status: 'cancelled', late: false });
  });

  it('never lets a late down payment become a no-show or trap the talent', async () => {
    const { id } = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id, accept: true, ...signed });
    await setStart(id, -5); // A four-hour job whose time has already passed.
    await booking(client).confirmDeposit({ id });
    await booking(talent).confirmDeposit({ id });
    await expect(booking(client).noShow({ id })).rejects.toMatchObject({ message: 'QW_TIME_LAPSED' });
    expect((await booking(talent).mine()).asTalent.find((item) => item.id === id)!.can).toMatchObject({ start: true, cancel: true, cancelIsLate: false });
    expect((await booking(client).mine()).asClient.find((item) => item.id === id)!.can).toMatchObject({ noShow: false, cancel: true, cancelIsLate: false });
    expect(await booking(talent).cancel({ id })).toEqual({ status: 'cancelled', late: false });
    // Money moved, so each can still reach the other, and the signed rule is stated.
    expect((await booking(client).mine()).asClient.find((item) => item.id === id)).toMatchObject({ otherPhone: '0977123456', depositAfterEnding: 'return' });

    const second = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: second.id, accept: true, ...signed });
    await setStart(second.id, -5);
    await booking(talent).confirmDeposit({ id: second.id });
    expect(await booking(talent).start({ id: second.id })).toEqual({ status: 'started' });
    await booking(talent).done({ id: second.id });
  });

  it('says who keeps the down payment, and hides numbers when no money moved', async () => {
    const make = async () => {
      const { id } = await booking(client).create(request(talent.talentId!));
      await booking(talent).respond({ id, accept: true, ...signed });
      return id;
    };
    const seen = async (id: string) => (await booking(client).mine()).asClient.find((item) => item.id === id);
    const unpaid = await make();
    await booking(client).cancel({ id: unpaid });
    expect(await seen(unpaid)).toMatchObject({ otherPhone: null, depositAfterEnding: null });
    const late = await make();
    await booking(talent).confirmDeposit({ id: late });
    await setStart(late, 5);
    await booking(client).cancel({ id: late });
    expect(await seen(late)).toMatchObject({ depositAfterEnding: 'keep', cancelledLate: true });
    // Cancelled five hours before the start with the talent yet to confirm: no mark, but the signed money rule still holds.
    const unconfirmed = await make();
    await booking(client).confirmDeposit({ id: unconfirmed });
    await setStart(unconfirmed, 5);
    expect(await booking(client).cancel({ id: unconfirmed })).toMatchObject({ late: false });
    expect(await seen(unconfirmed)).toMatchObject({ depositAfterEnding: 'keep' });
    // The talent never confirmed and the start passed: the money goes back.
    const silent = await make();
    await booking(client).confirmDeposit({ id: silent });
    await setStart(silent, -1);
    await booking(client).cancel({ id: silent });
    expect(await seen(silent)).toMatchObject({ depositAfterEnding: 'return' });
    const disputed = await make();
    await booking(client).confirmDeposit({ id: disputed });
    await booking(client).cancel({ id: disputed });
    const { rows } = await admin!.query(`select detail from public.quickwork_booking_events where booking_id = $1 and event = 'cancelled'`, [disputed]);
    expect(rows[0].detail).toMatchObject({ depositDisputed: true });
  });

  it('lets the client say nobody came after a false check-in, and takes neither side at their word', async () => {
    const { id } = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id, accept: true, ...signed });
    await booking(talent).confirmDeposit({ id });
    await setStart(id, 0.5);
    await booking(talent).start({ id });
    await expect(booking(client).noShow({ id })).rejects.toMatchObject({ message: 'QW_NO_SHOW_TOO_EARLY' });
    await setStart(id, -3);
    await admin!.query(`update public.quickwork_bookings set deposit_received_at = now() - interval '9 hours' where id = $1`, [id]);
    expect(await booking(client).noShow({ id })).toEqual({ status: 'no_show' });
    expect((await booking(talent).mine()).asTalent.find((item) => item.id === id)).toMatchObject({ disputed: true, depositAfterEnding: 'disputed', otherPhone: '0971112233' });

    // Taken back, the booking carries on and the same report cannot be made again.
    await expect(booking(talent).withdrawNoShow({ id })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    expect(await booking(client).withdrawNoShow({ id })).toEqual({ status: 'started' });
    await expect(booking(client).noShow({ id })).rejects.toMatchObject({ message: 'QW_ALREADY_CONFIRMED' });
    await booking(talent).done({ id });

    // Work marked done cannot be called a no-show days later.
    const old = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: old.id, accept: true, ...signed });
    await booking(talent).confirmDeposit({ id: old.id });
    await setStart(old.id, 0.5);
    await booking(talent).start({ id: old.id });
    await booking(talent).done({ id: old.id });
    await admin!.query(`update public.quickwork_bookings set deposit_received_at = now() - interval '9 days' where id = $1`, [old.id]);
    await setStart(old.id, -48);
    await expect(booking(client).noShow({ id: old.id })).rejects.toMatchObject({ message: 'QW_NO_SHOW_TOO_LATE' });

    const met = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id: met.id, accept: true, ...signed });
    await booking(talent).confirmDeposit({ id: met.id });
    await setStart(met.id, 0.5);
    await booking(talent).start({ id: met.id });
    await booking(client).confirmArrival({ id: met.id });
    await expect(booking(client).noShow({ id: met.id })).rejects.toMatchObject({ message: 'QW_ALREADY_CONFIRMED' });
    await booking(talent).done({ id: met.id });
  });

  it('keeps what was signed as it was signed', async () => {
    await expect(booking(client).create({ ...request(talent.talentId!), price: 999 })).rejects.toMatchObject({ message: 'QW_PRICE_MIN' });
    await expect(booking(client).create({ ...request(talent.talentId!), signedName: '\u200b\u200b' })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    const { id } = await booking(client).create(request(talent.talentId!));
    await booking(talent).respond({ id, accept: true, ...signed });
    for (const change of [`price_ngwee = 500000`, `client_signed_name = 'Someone Else'`, `talent_signed_name = null`, `done_means = 'x'`, `starts_at = now()`, `hours = 1`]) {
      await expect(admin!.query(`update public.quickwork_bookings set ${change} where id = $1`, [id])).rejects.toThrow(/signed agreement cannot be changed/);
    }
    const { rows } = await admin!.query(`select event, detail from public.quickwork_booking_events where booking_id = $1 order by at, id`, [id]);
    expect(rows.map((row) => row.detail.signedName)).toEqual(['Client Banda', 'Talent Phiri']);
    await booking(client).cancel({ id });
  });

  it('accepts an unchecked number only while SMS is off, and says so to the talent', async () => {
    const newcomer = await person('newcomer');
    await expect(booking(newcomer).create({ ...request(talent.talentId!), phone: '0977888999' })).rejects.toMatchObject({ message: 'PHONE_REQUIRED' });
    setSmsSender(null);
    try {
      await expect(booking(newcomer).create(request(talent.talentId!))).rejects.toMatchObject({ message: 'PHONE_INVALID' });
      await expect(booking(newcomer).create({ ...request(talent.talentId!), phone: '12345' })).rejects.toMatchObject({ message: 'PHONE_INVALID' });
      const { id } = await booking(newcomer).create({ ...request(talent.talentId!), phone: '+260 977 888999' });
      const seen = async () => (await booking(talent).mine()).asTalent.find((item) => item.id === id)!;
      expect(await seen()).toMatchObject({ otherPhone: null, otherPhoneUnchecked: false });
      await booking(talent).respond({ id, accept: true, ...signed });
      expect(await seen()).toMatchObject({ otherPhone: '0977888999', otherPhoneUnchecked: true });
      await booking(newcomer).cancel({ id });
    } finally {
      setSmsSender({ send: async (to, message) => { sent.push({ to, message }); return { ok: true }; } });
    }
  });

  it('does not book talent whose card is paused', async () => {
    await qw(talent).setListingStatus({ status: 'paused' });
    await expect(booking(client).create(request(talent.talentId!))).rejects.toMatchObject({ code: 'NOT_FOUND', message: 'QW_BOOK_UNAVAILABLE' });
    await qw(talent).setListingStatus({ status: 'active' });
  });

  it('hides a booking from an unconfirmed talent, and blocks steps while the other member is unconfirmed', async () => {
    const lapsed = await person('lapsed', { talent: true, phone: '+260 977 300300' });
    await qw(lapsed).saveListing(listing);

    const hidden = await booking(client).create(request(lapsed.talentId!));
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [lapsed.userId]);
    expect((await booking(client).mine()).asClient.map((item) => item.id)).not.toContain(hidden.id);
    await expect(booking(client).create(request(lapsed.talentId!))).rejects.toMatchObject({ message: 'QW_BOOK_UNAVAILABLE' });
    await expect(booking(lapsed).respond({ id: hidden.id, accept: true, ...signed })).rejects.toMatchObject({ message: AGE_REQUIRED });
    expect(await booking(client).cancel({ id: hidden.id })).toMatchObject({ status: 'cancelled' });
    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [lapsed.userId]);

    // The client is unconfirmed after the booking exists: the talent (confirmed) cannot act on it.
    const pending = await booking(client).create(request(lapsed.talentId!));
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [client.userId]);
    await expect(booking(lapsed).respond({ id: pending.id, accept: true, ...signed })).rejects.toMatchObject({ message: 'QW_BOOKING_UNAVAILABLE' });
    // Cancelling stays open for everyone, so a member can always leave a booking.
    expect(await booking(client).cancel({ id: pending.id })).toMatchObject({ status: 'cancelled' });
  });

  it('hides a booking from the talent when its client has not confirmed their age (PDR-0037)', async () => {
    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [client.userId]);
    const provider = await person('provider', { talent: true, phone: '+260 977 400400' });
    await qw(provider).saveListing(listing);
    const booked = await booking(client).create(request(provider.talentId!, 96));
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [client.userId]);
    expect((await booking(provider).mine()).asTalent.map((item) => item.id)).not.toContain(booked.id);
    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [client.userId]);
    expect((await booking(provider).mine()).asTalent.map((item) => item.id)).toContain(booked.id);
    await booking(client).cancel({ id: booked.id });
  });
});