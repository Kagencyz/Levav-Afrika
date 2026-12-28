/** How Levav's own emails look (PDR-0062). */
import { escapeHtml } from './applications/email.js';
import { word } from './cv/words.js';

export const SITE = 'https://www.levavtalent.com';
export const company = () => `${word('contact.office.owner')} ${word('contact.office.address')}`;

// The look (PDR-0062). Tables and inline styles, because that is what mail apps understand; it reads fully with pictures off.
export const FONT = "font-family:Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
export const GREEN = '#0E5A47';
export const TINTS = ['#FBE3D0', '#D8EDE3', '#F6E7B8', '#DDE6F5'];
export const table = (style: string, rows: string) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="${style}">${rows}</table>`;
export const button = (href: string, text: string) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td align="center" bgcolor="#A8541F" style="border-radius:14px;background:#A8541F"><a href="${href}" style="display:block;padding:17px 24px;${FONT};font-size:17px;font-weight:600;line-height:1.3;color:#ffffff;text-decoration:none">${escapeHtml(text)}</a></td></tr></table>`;

/** `preview` is the line a mail app shows beside the subject. */
export function page({ heading, under, preview, body, foot }: { heading: string; under: string; preview: string; body: string; foot: string }) {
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
export const footLine = (html: string) => `<p style="margin:0 0 10px">${html}</p>`;
