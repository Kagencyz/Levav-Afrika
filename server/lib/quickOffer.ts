/** Rules shared by the QuickWork task, offer and booking routes (PDR-0063, PDR-0064). */
import { TRPCError } from '@trpc/server';
import { sql } from 'drizzle-orm';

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
const GAP = String.raw`[\s().,:/_*\u2010-\u2015-]*`;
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
    // Times of day, such as 07:50-17:30.
    .replace(/(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/g, ' ; ')
    // Amounts of money and Microsoft's .NET are not ways to reach somebody.
    .replace(/(?:\bK|\bZMW|\$)\s*\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?(?!\d)/gi, ' ')
    .replace(/\b(?:asp|vb|ado)\.net\b/gi, ' ');
  return CONTACT.some((pattern) => pattern.test(plain));
};

/** Refuses text that a stranger could read before both have signed. */
export function refuseContact(...parts: (string | null | undefined)[]): void {
  if (parts.some((part) => part && hasContact(part))) throw new TRPCError({ code: 'BAD_REQUEST', message: 'QW_OFFER_CONTACT' });
}
