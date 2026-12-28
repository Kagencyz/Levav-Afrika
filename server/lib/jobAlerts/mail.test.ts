import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { confirmMail, digestMail } from './mail.js';

const token = 'a'.repeat(43);
const alert = { category: 'ict', employmentType: null, province: 'Lusaka', stopToken: 'b'.repeat(43), expiresAt: new Date('2027-12-28T00:00:00Z') };
const job = { id: '11111111-1111-4111-8111-111111111111', title: 'IT Officer <b>\nBcc: x@y.z', employerName: 'A & B Ltd', city: null, province: 'Lusaka', closesAt: new Date('2027-01-06T21:59:59Z') };

describe('job alert emails', () => {
  it('asks the owner of the address first', () => {
    const mail = confirmMail('mutinta@example.com', token, alert);
    expect(mail.to).toEqual(['mutinta@example.com']);
    expect(mail.from).toBe('"Levav Talent" <applications@levavtalent.com>');
    expect(mail.text).toContain('ICT, Lusaka');
    expect(mail.text).toContain(`https://www.levavtalent.com/job-alerts/manage#${token}`);
  });
  it('lists the jobs, says how to stop, and escapes what employers wrote', () => {
    const mail = digestMail('mutinta@example.com', token, alert, [job], 1);
    expect(mail.subject).toBe('1 new job: ICT, Lusaka');
    expect(mail.html).toContain('IT Officer &lt;b&gt; Bcc: x@y.z');
    expect(mail.html).toContain('A &amp; B Ltd');
    expect(mail.html).not.toContain('<b>');
    expect(mail.text).toContain('Closes 6 January 2027');
    expect(mail.html).toContain('/opportunities?field=ict&amp;province=Lusaka');
    expect(mail.headers['List-Unsubscribe']).toBe(`<https://www.levavtalent.com/api/job-alerts/stop/${'b'.repeat(43)}>`);
    for (const body of [mail.html, mail.text]) expect(body).toContain('Change or stop this alert');
  });
  it('carries the Levav cover, and an employer’s own logo where we keep one (PDR-0062)', () => {
    const mail = digestMail('mutinta@example.com', token, alert, [job, { ...job, employerName: 'Bank of Zambia' }], 2);
    expect(mail.html).toContain('https://www.levavtalent.com/email/cover.jpg');
    expect(mail.html).toContain('https://www.levavtalent.com/employers/bank-of-zambia.png');
    for (const [, file] of mail.html.matchAll(/src="https:\/\/www\.levavtalent\.com\/([^"]+)"/g)) expect(existsSync(`public/${file}`), file).toBe(true);
    // Gmail cuts off long emails.
    const full = digestMail('mutinta@example.com', token, alert, Array.from({ length: 20 }, () => job), 78);
    expect(full.html.length).toBeLessThan(90_000);
    expect(full.html).toContain('Showing the newest 20 of 78.');
  });
  it('counts every job when only some are listed', () => {
    const mail = digestMail('mutinta@example.com', token, { ...alert, category: null, province: null }, [job], 14);
    expect(mail.subject).toBe('14 new jobs: All fields, All of Zambia');
    expect(mail.text).toContain('See all matching jobs on Levav: https://www.levavtalent.com/opportunities\n');
  });
});
