/** The two emails a job alert sends (PDR-0059). Every word comes from the copy dictionary. */
import { escapeHtml, oneLine, SEND_FROM } from '../applications/email.js';
import { WORDS, word } from '../cv/words.js';

const SITE = 'https://www.levavtalent.com';
/** After the #, so the key to an alert never reaches a server log or another site. */
export const manageLink = (token: string) => `${SITE}/job-alerts/manage#${token}`;

export interface Criteria { category: string | null; employmentType: string | null; province: string | null }
export interface DigestJob { id: string; title: string; employerName: string; city: string | null; province: string | null; closesAt: Date | null }

const known = (key: string, fallback: string) => (key in WORDS ? word(key as keyof typeof WORDS) : fallback);
export function describeAlert(alert: Criteria): string {
  return [
    alert.category ? known(`jobs.category.${alert.category}`, alert.category) : word('jobAlerts.field.all'),
    ...(alert.employmentType ? [known(`jobs.type.${alert.employmentType}`, alert.employmentType)] : []),
    alert.province ?? word('jobAlerts.province.all'),
  ].join(', ');
}

const day = (date: Date) => date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Lusaka' });
const button = (href: string, text: string) => `<p style="margin:24px 0"><a href="${href}" style="display:inline-block;padding:14px 24px;border-radius:12px;background:#A8541F;color:#ffffff;font-weight:bold;text-decoration:none">${escapeHtml(text)}</a></p>`;
const small = (html: string) => `<p style="margin:12px 0 0;font-size:13px;color:#5B564E">${html}</p>`;
const company = () => `${word('contact.office.owner')} ${word('contact.office.address')}`;
const page = (body: string) => `<!doctype html><html lang="en"><body style="margin:0;background:#ffffff"><div style="max-width:600px;margin:0 auto;padding:24px;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.5;color:#14120F"><p style="margin:0 0 24px;font-size:20px;font-weight:bold;color:#0E5A47">Levav</p>${body}</div></body></html>`;
const base = (to: string) => ({ from: `"${word('jobAlerts.mail.from')}" <${SEND_FROM}>`, to: [to] });

export function confirmMail(to: string, token: string, alert: Criteria) {
  const link = manageLink(token);
  const body = word('jobAlerts.mail.confirm.body', { what: describeAlert(alert) });
  const action = word('jobAlerts.mail.confirm.action');
  const ignore = word('jobAlerts.mail.confirm.ignore');
  return {
    ...base(to),
    subject: word('jobAlerts.mail.confirm.subject'),
    text: `${body}\n\n${action}: ${link}\n\n${ignore}\n\n${company()}\n`,
    html: page(`<p style="margin:0">${escapeHtml(body)}</p>${button(link, action)}<p style="margin:0">${escapeHtml(ignore)}</p>${small(escapeHtml(company()))}`),
  };
}

export function digestMail(to: string, token: string, alert: Criteria & { expiresAt: Date }, jobs: DigestJob[], total: number) {
  const manage = manageLink(token);
  const search = new URLSearchParams();
  if (alert.category) search.set('field', alert.category);
  if (alert.employmentType) search.set('type', alert.employmentType);
  if (alert.province) search.set('province', alert.province);
  const all = `${SITE}/opportunities${search.size > 0 ? `?${search}` : ''}`;
  const what = describeAlert(alert);
  const why = word('jobAlerts.mail.why', { date: day(alert.expiresAt) });
  const change = word('jobAlerts.mail.manage');
  const pay = word('jobAlerts.mail.pay');
  // The link opens every matching job, so its count is only given when the email could not hold the new ones.
  const more = total > jobs.length ? word('jobAlerts.mail.all', { count: String(total) }) : word('jobAlerts.browse');
  const rows = jobs.map((job) => ({
    link: `${SITE}/jobs/${job.id}`,
    title: oneLine(job.title),
    where: oneLine([job.employerName, job.city ?? job.province].filter(Boolean).join(', ')),
    closes: job.closesAt ? word('jobAlerts.mail.closes', { date: day(job.closesAt) }) : null,
  }));
  return {
    ...base(to),
    subject: total === 1 ? word('jobAlerts.mail.subject.one', { what }) : word('jobAlerts.mail.subject', { count: String(total), what }),
    // Mail apps show their own unsubscribe button from these.
    headers: { 'List-Unsubscribe': `<${SITE}/api/job-alerts/stop/${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    text: `${rows.map((row) => [row.title, row.where, row.closes, row.link].filter(Boolean).join('\n')).join('\n\n')}\n\n${more}: ${all}\n\n${pay}\n\n--\n${why}\n${change}: ${manage}\n\n${company()}\n`,
    html: page(`${rows.map((row) => `<p style="margin:0;padding:16px 0;border-top:1px solid #D9D2C5"><a href="${row.link}" style="font-size:18px;font-weight:bold;color:#8A4316">${escapeHtml(row.title)}</a><br>${escapeHtml(row.where)}${row.closes ? `<br><span style="color:#5B564E">${escapeHtml(row.closes)}</span>` : ''}</p>`).join('')}${button(escapeHtml(all), more)}<p style="margin:0">${escapeHtml(pay)}</p>${small(`${escapeHtml(why)} <a href="${manage}" style="color:#8A4316">${escapeHtml(change)}</a>`)}${small(escapeHtml(company()))}`),
  };
}
