/** The two emails a job alert sends (PDR-0059). Every word comes from the copy dictionary. */
import { escapeHtml, oneLine, SEND_FROM } from '../applications/email.js';
import { employerInitials, ownLogoFile } from '../employerLogos.js';
import { WORDS, word } from '../cv/words.js';

const SITE = 'https://www.levavtalent.com';
/** After the #, so the key that opens an alert never reaches a server log or another site. */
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
const company = () => `${word('contact.office.owner')} ${word('contact.office.address')}`;

// The look (PDR-0062). Tables and inline styles, because that is what mail apps understand; it reads fully with pictures off.
const FONT = "font-family:Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
const GREEN = '#0E5A47';
const TINTS = ['#FBE3D0', '#D8EDE3', '#F6E7B8', '#DDE6F5'];
const table = (style: string, rows: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${style}">${rows}</table>`;
const button = (href: string, text: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td align="center" bgcolor="#A8541F" style="border-radius:14px;background:#A8541F"><a href="${href}" style="display:block;padding:17px 24px;${FONT};font-size:17px;font-weight:600;line-height:1.3;color:#ffffff;text-decoration:none">${escapeHtml(text)}</a></td></tr></table>`;

/** `preview` is the line a mail app shows beside the subject. */
function page({ heading, under, preview, body, foot }: { heading: string; under: string; preview: string; body: string; foot: string }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only"><title>${escapeHtml(heading)}</title></head>`
    + `<body style="margin:0;padding:0;background:#F3EFE7;-webkit-text-size-adjust:100%"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(preview)}</div>`
    + table('background:#F3EFE7', `<tr><td align="center" style="padding:0">`
      + `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto">`
      + `<tr><td bgcolor="${GREEN}" style="background:${GREEN};padding:28px 24px 24px">`
        + `<a href="${SITE}" style="text-decoration:none;${FONT};font-size:26px;font-weight:700;color:#F3EFE7"><img src="${SITE}/email/levav-logo.png" width="110" height="32" alt="${escapeHtml(word('global.brand'))}" style="display:block;border:0"></a>`
        + `<h1 style="margin:26px 0 0;${FONT};font-size:36px;line-height:1.05;letter-spacing:-0.035em;font-weight:700;color:#F3EFE7">${escapeHtml(heading)}</h1>`
        + `<p style="margin:10px 0 22px;${FONT};font-size:17px;line-height:1.45;color:#DCE6DF">${escapeHtml(under)}</p>`
        + `<img src="${SITE}/email/cover.jpg" width="552" alt="" style="display:block;width:100%;max-width:552px;height:auto;border:0">`
      + `</td></tr>`
      + `<tr><td style="padding:20px 16px 28px">${body}</td></tr>`
      + `<tr><td bgcolor="#14120F" style="background:#14120F;padding:28px 24px 32px;${FONT};font-size:13px;line-height:1.6;color:#C9C3B8">`
        + `<p style="margin:0 0 16px;font-size:20px;line-height:1.2;letter-spacing:-0.02em;font-weight:600;color:#F3EFE7">${escapeHtml(word('global.tagline'))}</p>${foot}</td></tr>`
      + `</table></td></tr>`)
    + `</body></html>`;
}
const footLine = (html: string) => `<p style="margin:0 0 10px">${html}</p>`;

function jobCard(row: { link: string; title: string; employer: string; place: string | null; closes: string | null }, i: number) {
  const logo = ownLogoFile(row.employer);
  const tile = logo
    ? `<img src="${SITE}${logo}" width="56" height="56" alt="" style="display:block;box-sizing:border-box;width:56px;height:56px;border-radius:14px;border:1px solid #E6E0D5;object-fit:contain;background:#ffffff">`
    : `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td width="56" height="56" align="center" valign="middle" bgcolor="${TINTS[i % TINTS.length]}" style="width:56px;height:56px;border-radius:14px;background:${TINTS[i % TINTS.length]};${FONT};font-size:18px;font-weight:700;color:${GREEN}">${escapeHtml(employerInitials(row.employer))}</td></tr></table>`;
  return table('margin:0 0 12px;background:#ffffff;border-radius:20px', `<tr><td width="56" valign="top" style="padding:20px 0 20px 18px">${tile}</td><td valign="top" style="padding:18px 18px 20px 14px;${FONT}">`
    + `<p style="margin:0;font-size:14px;line-height:1.4;color:#5B564E">${escapeHtml(row.employer)}</p>`
    + `<a href="${row.link}" style="display:block;margin:3px 0 0;font-size:20px;line-height:1.2;letter-spacing:-0.02em;font-weight:700;color:#14120F;text-decoration:none">${escapeHtml(row.title)}</a>`
    + `<p style="margin:8px 0 0;font-size:14px;line-height:1.5;color:#5B564E">${[row.place, row.closes].filter((part): part is string => part !== null).map(escapeHtml).join('<br>')}</p>`
    + `<a href="${row.link}" aria-label="${escapeHtml(`${word('jobAlerts.mail.view')}: ${row.title}`)}" style="display:inline-block;margin:10px 0 0;padding:6px 0;font-size:15px;font-weight:600;color:#8A4316;text-decoration:underline">${escapeHtml(word('jobAlerts.mail.view'))}</a>`
    + `</td></tr>`);
}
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
    html: page({
      heading: word('jobAlerts.mail.confirm.subject'), under: describeAlert(alert), preview: body,
      body: table('background:#ffffff;border-radius:20px', `<tr><td style="padding:24px 20px;${FONT};font-size:16px;line-height:1.55;color:#14120F"><p style="margin:0 0 22px">${escapeHtml(body)}</p>${button(link, action)}<p style="margin:22px 0 0;font-size:14px;color:#5B564E">${escapeHtml(ignore)}</p></td></tr>`),
      foot: footLine(escapeHtml(company())),
    }),
  };
}

export function digestMail(to: string, token: string, alert: Criteria & { expiresAt: Date; stopToken: string }, jobs: DigestJob[], total: number) {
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
  const more = word('jobAlerts.mail.all');
  const rows = jobs.map((job) => ({
    link: `${SITE}/jobs/${job.id}`,
    title: oneLine(job.title),
    employer: oneLine(job.employerName),
    place: job.city ?? job.province,
    where: oneLine([job.employerName, job.city ?? job.province].filter(Boolean).join(', ')),
    closes: job.closesAt ? word('jobAlerts.mail.closes', { date: day(job.closesAt) }) : null,
  }));
  return {
    ...base(to),
    subject: total === 1 ? word('jobAlerts.mail.subject.one', { what }) : word('jobAlerts.mail.subject', { count: String(total), what }),
    // Mail apps show their own unsubscribe button from these. The address is logged like any other, so its key can only stop the alert.
    headers: { 'List-Unsubscribe': `<${SITE}/api/job-alerts/stop/${alert.stopToken}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    text: `${rows.map((row) => [row.title, row.where, row.closes, row.link].filter(Boolean).join('\n')).join('\n\n')}\n\n${more}: ${all}\n\n${pay}\n\n--\n${why}\n${change}: ${manage}\n\n${company()}\n`,
    html: page({
      heading: total === 1 ? word('jobAlerts.mail.heading.one') : word('jobAlerts.mail.heading', { count: String(total) }), under: what,
      preview: rows.slice(0, 3).map((row) => row.title).join(', '),
      body: `${rows.map(jobCard).join('')}${total > rows.length ? `<p style="margin:16px 0 0;${FONT};font-size:14px;text-align:center;color:#5B564E">${escapeHtml(word('jobAlerts.mail.more', { shown: String(rows.length), count: String(total) }))}</p>` : ''}<div style="padding:16px 0 0">${button(escapeHtml(all), more)}</div><p style="margin:18px 0 0;${FONT};font-size:15px;line-height:1.5;text-align:center;color:#14120F">${escapeHtml(pay)}</p>`,
      foot: `${footLine(escapeHtml(why))}${footLine(`<a href="${manage}" style="color:#F0B48A;font-weight:600">${escapeHtml(change)}</a>`)}${footLine(escapeHtml(company()))}`,
    }),
  };
}
