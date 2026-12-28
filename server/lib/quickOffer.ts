/** QuickOffer rules shared by the offer and booking routes (PDR-0063). */
import { waitUntil } from '@vercel/functions';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { quickworkOffers, quickworkTasks, users } from '../../db/schema.js';
import { SEND_FROM, emailReady, escapeHtml, postEmail } from './applications/email.js';
import { FONT, SITE, button, company, footLine, page, table } from './brandMail.js';
import { word } from './cv/words.js';

const HOUR = 60 * 60 * 1000;
/** Someone has been asked and may still sign, or has signed, for this task: it has its person. */
export const taskTaken = (taskId: unknown) =>
  sql`exists (select 1 from quickwork_bookings b where b.task_id = ${taskId} and (b.status in ('accepted', 'started', 'done', 'completed', 'paid') or (b.status = 'requested' and b.starts_at > now())))`;

/** Work can start from half an hour from now, up to 90 days ahead. */
export const bookableStart = (startsAt: Date, now = Date.now()) => startsAt.getTime() >= now + HOUR / 2 && startsAt.getTime() <= now + 90 * 24 * HOUR;

/**
 * Numbers, emails and links wait until both have signed, for everyone's safety. This catches the ordinary
 * ways of writing them. A number in words, or a bare @name, still gets through (PDR-0063, known limits).
 */
const GAP = String.raw`[\s().,/_*\u2010-\u2015-]*`;
const spaced = (digits: string) => digits.split(' ').join(GAP);
const CONTACT = [
  // Zambian mobiles, with or without 0 or 260 in front; then landlines; then any number written with a +.
  new RegExp(String.raw`(?<![\dK])(?:(?:\+${GAP})?${spaced('2 6 0')}${GAP}|0${GAP})?[79]${GAP}[5-7](?:${GAP}\d){7}(?!\d)`, 'i'),
  new RegExp(String.raw`(?<!\d)(?:0|${spaced('2 6 0')})${GAP}${spaced('2 1')}(?:${GAP}\d){7}(?!\d)`),
  new RegExp(String.raw`\+${GAP}\d(?:${GAP}\d){7,}`),
  /(?:@|[([]\s*at\s*[)\]])\s*[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}/i,
  /https?:|\bwww\.|\bwa\.me\b|\bt\.me\b/i,
  /\b[a-z0-9-]{2,}\.(?:com|org|net|africa|biz|xyz|(?:co|ac|com|org|gov)\.[a-z]{2})\b/i,
  // Everyday words, so only as an address is written: "books.Online" is a missing space.
  /\b[A-Za-z0-9-]{2,}\.(?:info|app|site|online|shop)\b/,
  /\b[a-z0-9-]{2,}\.(?:ly|me|gl|io|co|zm)\/\w/i,
];
export const hasContact = (text: string) => {
  const plain = text.normalize('NFKC').replace(/\p{Cf}/gu, '')
    // Amounts of money and Microsoft's .NET are not ways to reach somebody.
    .replace(/(?:\bK|\bZMW|\$)\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?(?!\d)/gi, ' ')
    .replace(/\b(?:asp|vb|ado)\.net\b/gi, ' ');
  return CONTACT.some((pattern) => pattern.test(plain));
};

/** Shares Resend's free allowance (100 a day) with applications, job alerts and sign-up emails. */
export const OFFER_EMAILS_PER_DAY = 10;
/** The rest is kept for telling talent they were chosen, because they must sign before the start time. */
export const CLIENT_EMAILS_PER_DAY = 6;
/** So one talent answering many tasks cannot use up everyone's. */
const CLIENT_EMAILS_PER_TALENT = 3;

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
 * the talent that theirs was chosen. It runs after the reply has gone, so it never holds up or undoes what
 * the person did, and how long the reply takes says nothing about whether others have offered.
 */
export function emailAboutOffer(offerId: string, about: 'client' | 'talent'): void {
  waitUntil(sendAboutOffer(offerId, about));
}

async function sendAboutOffer(offerId: string, about: 'client' | 'talent'): Promise<void> {
  if (!emailReady() || process.env.QUICKOFFER_EMAILS === 'off') return;
  try {
    const to = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('quickoffer-email'))`);
      const toClient = sql`${quickworkOffers.clientEmailedAt} > now() - interval '1 day'`;
      const [{ clients = 0, talents = 0, fromThisTalent = 0 } = {}] = await tx.select({
        clients: sql<number>`(count(*) filter (where ${toClient}))::int`,
        talents: sql<number>`(count(*) filter (where ${quickworkOffers.talentEmailedAt} > now() - interval '1 day'))::int`,
        fromThisTalent: sql<number>`(count(*) filter (where ${toClient} and ${quickworkOffers.talentUserId} = (select o.talent_user_id from quickwork_offers o where o.id = ${offerId}::uuid)))::int`,
      }).from(quickworkOffers);
      if (clients + talents >= OFFER_EMAILS_PER_DAY) return null;
      if (about === 'client' && (clients >= CLIENT_EMAILS_PER_DAY || fromThisTalent >= CLIENT_EMAILS_PER_TALENT)) return null;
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
