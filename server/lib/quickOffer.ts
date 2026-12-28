/** QuickOffer rules shared by the offer and booking routes (PDR-0063). */
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { quickworkOffers, quickworkTasks, users } from '../../db/schema.js';
import { SEND_FROM, emailReady, escapeHtml, postEmail } from './applications/email.js';
import { FONT, SITE, button, company, footLine, page, table } from './brandMail.js';
import { word } from './cv/words.js';

const HOUR = 60 * 60 * 1000;
/** Work can start from half an hour from now, up to 90 days ahead. */
export const bookableStart = (startsAt: Date, now = Date.now()) => startsAt.getTime() >= now + HOUR / 2 && startsAt.getTime() <= now + 90 * 24 * HOUR;

/** Numbers, emails and links wait until both have signed, for everyone's safety. */
const CONTACT = [
  /(?:\+?\s*2\s*6\s*0[\s().-]*|0[\s().-]*)[79](?:[\s().-]*\d){8}/,
  /[^\s@]+@[^\s@]+\.[^\s@]+/,
  /https?:|www\.|wa\.me|t\.me/i,
];
export const hasContact = (text: string) => CONTACT.some((pattern) => pattern.test(text.normalize('NFKC')));

/** Shares Resend's free allowance with applications and job alerts. */
export const OFFER_EMAILS_PER_DAY = 10;

/** Carries no words that either person typed, so nobody can write to a stranger under Levav's name. */
export function offerMail(to: string, about: 'client' | 'talent') {
  const [heading, body, action] = [word(`offer.mail.${about}.heading`), word(`offer.mail.${about}.body`), word(`offer.mail.${about}.action`)];
  const link = `${SITE}/quickwork?tab=${about === 'client' ? 'post' : 'bookings'}`;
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
 * Tells the client that offers have started on a task (once a day for each task, not once an offer), or
 * the talent that theirs was chosen. Never holds up or undoes what the person just did.
 */
export async function emailAboutOffer(offerId: string, about: 'client' | 'talent'): Promise<void> {
  if (!emailReady() || process.env.QUICKOFFER_EMAILS === 'off') return;
  try {
    const to = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('quickoffer-email'))`);
      const [{ today = 0 } = {}] = await tx.select({
        today: sql<number>`(count(*) filter (where ${quickworkOffers.clientEmailedAt} > now() - interval '1 day') + count(*) filter (where ${quickworkOffers.talentEmailedAt} > now() - interval '1 day'))::int`,
      }).from(quickworkOffers);
      if (today >= OFFER_EMAILS_PER_DAY) return null;
      const [row] = await tx
        .select({ email: users.email, taskId: quickworkOffers.taskId })
        .from(quickworkOffers)
        .innerJoin(quickworkTasks, eq(quickworkTasks.id, quickworkOffers.taskId))
        .innerJoin(users, eq(users.id, about === 'client' ? quickworkTasks.clientUserId : quickworkOffers.talentUserId))
        .where(and(eq(quickworkOffers.id, offerId), about === 'client' ? sql`not exists (select 1 from quickwork_offers o where o.task_id = ${quickworkOffers.taskId} and o.client_emailed_at > now() - interval '1 day')` : sql`(${quickworkOffers.talentEmailedAt} is null or ${quickworkOffers.talentEmailedAt} < now() - interval '1 day')`))
        .limit(1);
      if (!row) return null;
      await tx.update(quickworkOffers).set(about === 'client' ? { clientEmailedAt: new Date() } : { talentEmailedAt: new Date() }).where(eq(quickworkOffers.id, offerId));
      return row.email;
    });
    if (!to) return;
    const outcome = await postEmail(offerMail(to, about), `quickoffer/${about}/${offerId}/${new Date().toISOString().slice(0, 10)}`, 2500, 1);
    console.log(JSON.stringify({ msg: 'quickoffer.email', about, offerId, status: outcome.status }));
  } catch (error) {
    console.error(JSON.stringify({ msg: 'quickoffer.email_failed', about, offerId, reason: error instanceof Error ? error.name : 'unknown' }));
  }
}
