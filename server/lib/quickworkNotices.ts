/**
 * Telling people about QuickWork (PDR-0064). Every step that the other person should know about writes one
 * notice in the same transaction. Levav shows it on screen, keeps it on the notifications page and, within
 * the daily limits, emails it once the step is saved.
 */
import { waitUntil } from '@vercel/functions';
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { quickworkNotices, users } from '../../db/schema.js';
import { SEND_FROM, emailReady, escapeHtml, postEmail } from './applications/email.js';
import { FONT, SITE, button, company, footLine, page, table } from './brandMail.js';
import { word } from './cv/words.js';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
export type NoticeKind = typeof quickworkNotices.$inferSelect.kind;

/** Shares Resend's free allowance (100 a day) with applications, job alerts and sign-up emails. */
export const QUICKWORK_EMAILS_PER_DAY = 15;
/** Offers can be many; the rest is kept for agreements and money, where somebody is waiting for an answer. */
export const OFFER_EMAILS_PER_DAY = 5;
/** So nobody can use up everyone's emails, or fill one person's inbox. */
const PER_ACTOR = 6;
const PER_RECIPIENT = 6;
/** Booking requests, and cancellations, one person can announce to another in a day. */
const REPEATS_PER_DAY = 5;
/** Shown on Levav only: the two are usually standing next to each other. */
const NO_EMAIL: readonly NoticeKind[] = ['work_started', 'no_show_withdrawn'];

export const noticeTab = (kind: NoticeKind): 'post' | 'bookings' => (kind === 'offer_received' || kind === 'booking_declined' ? 'post' : 'bookings');

export async function tell(tx: Tx, notice: { userId: string; actorUserId: string; kind: NoticeKind; taskId?: string; bookingId?: string }): Promise<string | null> {
  if (notice.kind === 'offer_received') {
    // One unread notice for a task is enough, and withdrawing and sending again is not news.
    const [told] = await tx.select({ id: quickworkNotices.id }).from(quickworkNotices)
      .where(and(eq(quickworkNotices.userId, notice.userId), eq(quickworkNotices.taskId, notice.taskId!), eq(quickworkNotices.kind, 'offer_received'),
        or(isNull(quickworkNotices.seenAt), and(eq(quickworkNotices.actorUserId, notice.actorUserId), sql`${quickworkNotices.createdAt} > now() - interval '1 day'`)))).limit(1);
    if (told) return null;
  }
  if (notice.kind === 'booking_requested' || notice.kind === 'booking_cancelled') {
    // Asking and cancelling over and over must not bury what matters. Bookings still lists them all.
    const [today] = await tx.select({ n: sql<number>`count(*)::int` }).from(quickworkNotices)
      .where(and(eq(quickworkNotices.userId, notice.userId), eq(quickworkNotices.actorUserId, notice.actorUserId), eq(quickworkNotices.kind, notice.kind), sql`${quickworkNotices.createdAt} > now() - interval '1 day'`,
        // Never for work that both have signed: somebody may be about to travel.
        sql`exists (select 1 from quickwork_bookings b where b.id = ${notice.bookingId} and b.talent_signed_at is null)`));
    if (today && today.n >= REPEATS_PER_DAY) return null;
  }
  const [row] = await tx.insert(quickworkNotices).values(notice).returning({ id: quickworkNotices.id });
  return row!.id;
}

/** Carries no words that a member typed, so nobody can write to a stranger under Levav's name. */
export function noticeMail(to: string, kind: NoticeKind) {
  const [heading, body, action] = [word(`notice.${kind}.heading`), word(`notice.${kind}.body`), word(`notice.${kind}.action`)];
  const link = `${SITE}/quickwork?tab=${noticeTab(kind)}`;
  return {
    from: `"${word('jobAlerts.mail.from')}" <${SEND_FROM}>`,
    to: [to],
    subject: heading,
    text: `${body}\n\n${action}: ${link}\n\n${company()}\n`,
    html: page({
      heading, under: word('quickwork.title'), preview: body,
      body: table('background:#ffffff;border-radius:20px', `<tr><td style="padding:24px 20px;${FONT};font-size:16px;line-height:1.55;color:#14120F"><p style="margin:0 0 22px">${escapeHtml(body)}</p>${button(escapeHtml(link), action)}</td></tr>`),
      foot: footLine(escapeHtml(company())),
    }),
  };
}

/**
 * Runs after the reply has gone, so it never holds up or undoes what the person did, and how long the reply
 * takes says nothing about whether others have made offers.
 */
export function emailNotice(id: string | null): void {
  if (id) waitUntil(send(id));
}

async function send(id: string): Promise<void> {
  if (!emailReady() || process.env.QUICKWORK_EMAILS === 'off') return;
  try {
    const mail = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('quickwork-email'))`);
      const [notice] = await tx.select({ kind: quickworkNotices.kind, userId: quickworkNotices.userId, actorUserId: quickworkNotices.actorUserId, taskId: quickworkNotices.taskId, email: users.email })
        .from(quickworkNotices).innerJoin(users, eq(users.id, quickworkNotices.userId))
        .where(and(eq(quickworkNotices.id, id), isNull(quickworkNotices.emailedAt), isNull(quickworkNotices.seenAt))).limit(1);
      if (!notice || NO_EMAIL.includes(notice.kind)) return null;
      const offer = notice.kind === 'offer_received';
      const [sent] = await tx.select({
        all: sql<number>`count(*)::int`,
        offers: sql<number>`(count(*) filter (where ${quickworkNotices.kind} = 'offer_received'))::int`,
        byActor: sql<number>`(count(*) filter (where ${quickworkNotices.actorUserId} = ${notice.actorUserId}))::int`,
        offersByActor: sql<number>`(count(*) filter (where ${quickworkNotices.actorUserId} = ${notice.actorUserId} and ${quickworkNotices.kind} = 'offer_received'))::int`,
        toPerson: sql<number>`(count(*) filter (where ${quickworkNotices.userId} = ${notice.userId}))::int`,
        onTask: sql<number>`(count(*) filter (where ${quickworkNotices.kind} = 'offer_received' and ${quickworkNotices.taskId} = ${notice.taskId}))::int`,
      }).from(quickworkNotices).where(sql`${quickworkNotices.emailedAt} > now() - interval '1 day'`);
      if (!sent || sent.all >= QUICKWORK_EMAILS_PER_DAY || sent.byActor >= PER_ACTOR || sent.toPerson >= PER_RECIPIENT) return null;
      // Once a day for each task, not once for each offer.
      if (offer && (sent.offers >= OFFER_EMAILS_PER_DAY || sent.offersByActor >= PER_ACTOR / 2 || sent.onTask > 0)) return null;
      await tx.update(quickworkNotices).set({ emailedAt: new Date() }).where(eq(quickworkNotices.id, id));
      return { to: notice.email, kind: notice.kind };
    });
    if (!mail) return;
    const outcome = await postEmail(noticeMail(mail.to, mail.kind), `quickwork-notice/${id}`, 2500, 1);
    console.log(JSON.stringify({ msg: 'quickwork.email', kind: mail.kind, id, status: outcome.status }));
  } catch (error) {
    console.error(JSON.stringify({ msg: 'quickwork.email_failed', id, reason: error instanceof Error ? error.name : 'unknown' }));
  }
}
