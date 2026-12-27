/**
 * Emailing one application through Resend (PDR-0052). Plain fetch, no SDK. Off until RESEND_API_KEY is set.
 *
 * Configuration (server environment only):
 *   RESEND_API_KEY              sending access for levavtalent.com. Unset: one-tap sending is hidden.
 *   APPLICATION_SENDING         "off" switches it off without removing the key.
 *   APPLICATION_EMAILS_PER_DAY  all members together, default 60. The free plan allows 100 a day and
 *                               sign-up emails use the same allowance, so some must stay free.
 *   APPLICATION_EMAIL_STOP      comma-separated addresses or domains that asked not to receive any.
 */
import { word } from '../cv/words.js';

export const SEND_FROM = 'applications@levavtalent.com';
export const CONTACT_LINK = 'https://www.levavtalent.com/contact';
const TIMEOUT_MS = 20_000;

export const sendingEnabled = () => Boolean(process.env.RESEND_API_KEY) && process.env.APPLICATION_SENDING !== 'off';

export function emailsPerDay(): number {
  const value = Number(process.env.APPLICATION_EMAILS_PER_DAY);
  return Number.isInteger(value) && value > 0 ? value : 60;
}

/** This employer asked us not to send applications. */
export function employerStopped(address: string): boolean {
  const to = address.trim().toLowerCase();
  return (process.env.APPLICATION_EMAIL_STOP ?? '').split(',').map((item) => item.trim().toLowerCase().replace(/^@/, '')).filter(Boolean)
    .some((item) => (item.includes('@') ? to === item : to.endsWith(`@${item}`)));
}

/**
 * The advert wants something a letter and CV do not cover, such as certificates or a reference number.
 * Those stay out of one-tap sending: an incomplete application helps nobody.
 */
export function asksForMore(advert: string): boolean {
  const extras = '(?:certificates?|transcripts?|nrc|passport|copy of (?:your|their|the)|copies of|portfolio|testimonials?|references? letters?|letters? of reference|photo(?:graph)?s?|application form|expected salary|salary expectations?)';
  return new RegExp(`\\b(?:submit|send|attach|enclose|include|provide|email|along with|together with|accompanied by)\\b[^.\\n]{0,120}\\b${extras}\\b`, 'i').test(advert)
    || /\b(?:quot(?:e|ing)|indicat(?:e|ing)|stat(?:e|ing))\b[^.\n]{0,40}\b(?:reference|ref|vacancy|job) (?:number|no|code)\b/i.test(advert);
}

const oneLine = (text: string) => text.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim();
const escapeHtml = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const defaultSubject = (role: string, name: string) => oneLine(word('send.email.subject', { role, name })).slice(0, 200);

export interface Application {
  id: string;
  attempt: number;
  name: string;
  replyTo: string;
  to: string;
  subject: string;
  letter: string;
  cv: { fileName: string; pdf: Buffer };
}

export function emailPayload(application: Application) {
  const name = oneLine(application.name);
  // Quoted display name: characters that could end the quote or start an address are dropped.
  const from = `"${word('send.email.from', { name: name.replace(/["\\<>@,;:]/g, '') })}" <${SEND_FROM}>`;
  const letter = application.letter.replace(/\r\n?/g, '\n').trim();
  const attached = word('send.email.attached');
  const footer = word('send.email.footer', { name });
  const stop = word('send.email.stop', { link: CONTACT_LINK });
  const paragraphs = letter.split(/\n{2,}/).map((part) => `<p style="margin:0 0 16px">${escapeHtml(part).replace(/\n/g, '<br>')}</p>`).join('');
  return {
    from,
    to: [application.to],
    reply_to: application.replyTo,
    subject: oneLine(application.subject).slice(0, 200),
    text: `${letter}\n\n${attached}\n\n--\n${footer}\n${stop}\n`,
    html: `<!doctype html><html lang="en"><body style="margin:0;background:#ffffff"><div style="max-width:640px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#14120F">${paragraphs}<p style="margin:0 0 24px">${escapeHtml(attached)}</p><p style="margin:0;padding-top:16px;border-top:1px solid #D9D2C5;font-size:13px;color:#5B564E">${escapeHtml(footer)}<br>${escapeHtml(stop)}</p></div></body></html>`,
    attachments: [{ filename: application.cv.fileName, content: application.cv.pdf.toString('base64'), content_type: 'application/pdf' }],
  };
}

export type SendOutcome =
  | { status: 'sent'; providerId: string | null }
  /** Certainly not sent, so trying again is safe. */
  | { status: 'failed'; reason: string; busy: boolean }
  /** We never heard back. The same request may be repeated, never a new one. */
  | { status: 'unknown'; reason: string };

export async function sendApplicationEmail(application: Application): Promise<SendOutcome> {
  let response: Response;
  try {
    response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `application/${application.id}/${application.attempt}` },
      body: JSON.stringify(emailPayload(application)),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    return { status: 'unknown', reason: error instanceof Error ? error.name : 'network' };
  }
  const reply = (await response.json().catch(() => ({}))) as { id?: unknown; name?: unknown };
  const name = typeof reply.name === 'string' ? reply.name.slice(0, 80) : `http_${response.status}`;
  if (response.ok) return { status: 'sent', providerId: typeof reply.id === 'string' ? reply.id.slice(0, 120) : null };
  // This key was already used for this application, so the employer has it.
  if (response.status === 409 && name === 'invalid_idempotent_request') return { status: 'sent', providerId: null };
  if (response.status === 409 || response.status >= 500) return { status: 'unknown', reason: name };
  return { status: 'failed', reason: name, busy: response.status === 429 };
}
