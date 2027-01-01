/**
 * Emailing one application through Resend (PDR-0052). Plain fetch, no SDK. Off until RESEND_API_KEY is set and APPLICATION_SENDING is "on".
 *
 * Configuration (server environment only):
 *   RESEND_API_KEY              sending access for levavtalent.com. Unset: one-tap sending is hidden.
 *   APPLICATION_SENDING         "on" opens sending to members. Anything else keeps it closed: an admin can then
 *                               still send a test to their own address, so the first real email is never the first email.
 *   APPLICATION_EMAILS_PER_DAY  all members together, default 45. The free plan allows 100 a day and
 *                               sign-up emails use the same allowance, so some must stay free.
 *   APPLICATION_EMAIL_STOP      comma-separated addresses or domains that asked not to receive any.
 */
import { word } from '../cv/words.js';

export const SEND_FROM = 'applications@levavtalent.com';
export const CONTACT_LINK = 'https://www.levavtalent.com/contact';
const TIMEOUT_MS = 20_000;

export const emailReady = () => Boolean(process.env.RESEND_API_KEY);
export const sendingEnabled = () => emailReady() && process.env.APPLICATION_SENDING === 'on';

export function emailsPerDay(): number {
  const value = Number(process.env.APPLICATION_EMAILS_PER_DAY);
  return Number.isInteger(value) && value > 0 ? value : 45;
}

/** This employer asked us not to send applications. */
export function employerStopped(address: string): boolean {
  const to = address.trim().toLowerCase();
  return (process.env.APPLICATION_EMAIL_STOP ?? '').split(',').map((item) => item.trim().toLowerCase().replace(/^@/, '')).filter(Boolean)
    .some((item) => (item.includes('@') ? to === item : to.endsWith(`@${item}`)));
}

/** Papers and details that a CV and a letter do not cover. */
const PAPERS = String.raw`(?:certificates?|qualifications?|transcripts?|testimonials?|diplomas?|degrees?|licen[cs]es?|nrc|national registration|passport|portfolio|photo(?:graph)?s?|id cop(?:y|ies)|copies|references?|referees|documents?|results|(?:work|writing) samples?|expected pay|(?:expected|current) salary|salary (?:expectations?|history)|police clearance|medical report)`;
const CV = String.raw`(?:cv|c\.v|cvs|r[ée]sum[ée]s?|curriculum vitae|cover(?:ing)? letter|application letter|letter of application)`;
const ASKS = [
  // Wanted wherever they are mentioned.
  /\b(?:transcripts?|certified (?:true )?copies|certified cop(?:y|ies)|copies of (?:your|their|the|all|relevant|academic|professional)|academic (?:certificates?|documents?|papers|credentials|results)|(?:professional|educational) certificates|application forms?|police clearance|reference letters?|letters? of reference|proof of)\b/i,
  // Not by email, or not only by email.
  /\bhand[- ]?deliver|\b(?:deliver|submit|drop|bring)\w*\b[^.\n]{0,60}\b(?:in person|physically|hard cop(?:y|ies)|sealed envelope|at (?:our|the) (?:office|reception|premises|shop|lodge|school))\b|\bbring\b[^.\n]{0,40}\b(?:documents|certificates|cv)\b|\bwalk[- ]?in (?:interviews?|applicants?)\b|\bfill (?:in|out)\b[^.\n]{0,40}\bform\b/i,
  // "CV, cover letter and ..." in either order, also as a list over several lines.
  new RegExp(String.raw`\b${CV}\b[\s\S]{0,160}?\b${PAPERS}\b|\b${PAPERS}\b[\s\S]{0,60}?\b(?:and|with|plus|,)\s+(?:your |a |an |updated |detailed )*${CV}\b`, 'i'),
  new RegExp(String.raw`\b(?:attach|enclos|upload|accompanied by|along with|together with|supported by)\w*\b[^.\n]{0,100}\b${PAPERS}\b`, 'i'),
  new RegExp(String.raw`\b(?:submit|send|forward|provide|include)\s+(?:us\s+|in\s+)?(?:your|their|a copy|scanned|relevant|all)\b[^.\n]{0,80}\b${PAPERS}\b`, 'i'),
  // A reference or code to quote.
  /\b(?:quot(?:e|ing)|indicat(?:e|ing)|stat(?:e|ing)|mention(?:ing)?|subject(?: line)?|use|using)\b[^.\n]{0,50}\b(?:ref(?:erence)?(?! (?:from|check))|vacancy (?:number|no|code|ref)|(?:job|position|post) (?:code|number|no|id))\b/i,
  /\bref(?:erence)?(?: ?(?:no|number|code))?\.? ?[:#] ?[A-Z0-9/-]*\d/i,
];

/**
 * The advert wants something a letter and CV do not cover. Those jobs stay out of one-tap sending: an
 * incomplete application helps nobody. When unsure it says yes, because the member then simply applies
 * one by one. The two parts of an advert are read apart, so a duty never runs into a requirement.
 */
export const asksForMore = (...parts: (string | null)[]): boolean => parts.some((part) => part !== null && ASKS.some((pattern) => pattern.test(part)));

/** One plain line for a header: no line breaks, and no invisible marks that could disguise what it says. */
export const oneLine = (text: string) => text.replace(/[\p{Cc}\p{Zl}\p{Zp}]+/gu, ' ').replace(/\p{Cf}/gu, '').replace(/\s+/g, ' ').trim();
export const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const defaultSubject = (role: string, name: string) => oneLine(word('send.email.subject', { role, name })).slice(0, 200);

export interface Application {
  id: string;
  attempt: number;
  name: string;
  replyTo: string;
  to: string;
  subject: string;
  letter: string;
  /** The CV first, then the letter on the same paper. */
  files: { fileName: string; pdf: Buffer }[];
}

export function emailPayload(application: Application) {
  const name = oneLine(application.name);
  // Quoted display name: characters that could end the quote or start an address are dropped.
  const from = `"${word('send.email.from', { name: name.replace(/["\\<>@,;:]/g, '') })}" <${SEND_FROM}>`;
  const letter = application.letter.replace(/\r\n?/g, '\n').trim();
  const attached = word('send.email.attached');
  const footer = word('send.email.footer', { name });
  const stop = word('send.email.stop', { link: CONTACT_LINK });
  const company = `${word('contact.office.owner')} ${word('contact.office.address')}`;
  const paragraphs = letter.split(/\n{2,}/).map((part) => `<p style="margin:0 0 16px">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`).join('');
  return {
    from,
    to: [application.to],
    reply_to: application.replyTo,
    subject: oneLine(application.subject).slice(0, 200),
    text: `${letter}\n\n${attached}\n\n--\n${footer}\n${stop}\n\n${company}\n`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#ffffff"><div style="max-width:640px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#14120F">${paragraphs}<p style="margin:0 0 24px">${escapeHtml(attached)}</p><p style="margin:0;padding-top:16px;border-top:1px solid #D9D2C5;font-size:13px;color:#5B564E">${escapeHtml(footer)}<br>${escapeHtml(stop)}</p><p style="margin:12px 0 0;font-size:13px;color:#5B564E">${escapeHtml(company)}</p></div></body></html>`,
    attachments: application.files.map(({ fileName, pdf }) => ({ filename: fileName, content: pdf.toString('base64'), content_type: 'application/pdf' })),
  };
}

export type SendOutcome =
  | { status: 'sent'; providerId: string | null }
  /** Certainly not sent, so trying again is safe. */
  | { status: 'failed'; reason: string; busy: boolean }
  /** We never heard back. The same request may be repeated, never a new one. */
  | { status: 'unknown'; reason: string };

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const sendApplicationEmail = (application: Application): Promise<SendOutcome> =>
  postEmail(emailPayload(application), `application/${application.id}/${application.attempt}`);

/** One email to Resend. The key makes a repeat of the same request safe for 24 hours. */
export async function postEmail(payload: Record<string, unknown>, idempotencyKey: string, timeoutMs = TIMEOUT_MS, triesWhenRateLimited = 3): Promise<SendOutcome> {
  const body = JSON.stringify(payload);
  for (let tryNumber = 1; ; tryNumber += 1) {
    let response: Response;
    try {
      response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body,
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (error) {
      return { status: 'unknown', reason: error instanceof Error ? error.name : 'network' };
    }
    const reply = (await response.json().catch(() => ({}))) as { id?: unknown; name?: unknown };
    const name = typeof reply.name === 'string' ? reply.name.slice(0, 80) : `http_${response.status}`;
    if (response.ok) return { status: 'sent', providerId: typeof reply.id === 'string' ? reply.id.slice(0, 120) : null };
    // Too many in one second: it clears in a moment. The day's or month's allowance does not.
    if (response.status === 429 && !/quota/i.test(name)) {
      if (tryNumber < triesWhenRateLimited) { await pause(tryNumber * 1100); continue; }
      return { status: 'failed', reason: name, busy: false };
    }
    // 409: this key is in use, or was used for a different body. Either way an earlier try may have arrived.
    if (response.status === 409 || response.status >= 500) return { status: 'unknown', reason: name };
    return { status: 'failed', reason: name, busy: response.status === 429 };
  }
}
