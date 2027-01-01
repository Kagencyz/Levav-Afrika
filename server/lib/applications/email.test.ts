import { afterEach, describe, expect, it, vi } from 'vitest';
import { asksForMore, defaultSubject, emailPayload, emailsPerDay, employerStopped, sendApplicationEmail, sendingEnabled, type Application } from './email.js';

const base: Application = { id: 'a1', attempt: 1, name: 'Mutinta Phiri', replyTo: 'mutinta@example.com', to: 'jobs@example.com', subject: 'Application for Clerk: Mutinta Phiri', letter: 'Dear team,\n\nI count stock & <b>people</b>.\nThank you.', files: [{ fileName: 'Mutinta-Phiri-CV.pdf', pdf: Buffer.from('%PDF-1') }, { fileName: 'Mutinta-Phiri-Cover-letter.pdf', pdf: Buffer.from('%PDF-2') }] };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe('adverts that need more than a CV and a letter', () => {
  it.each([
    'Submit CV, cover letter and academic certificates by email',
    'Applicants should email their CV, cover letter and certificates, indicating the position',
    'Send your CV with a copy of your NRC',
    'Attach certified copies of qualifications',
    'Send a CV quoting the reference number FM/12',
    'Please include your expected salary',
    'CV, cover letter and academic transcripts to hr@x.com',
    'Send:\n- CV\n- Certificates\n- NRC copy',
    'Attach your driving licence',
    'Quote reference HR/01/26 in the subject line',
    'Applications must be hand delivered',
    'Complete the attached application form',
    'Bring your documents to our office',
  ])('%s', (text) => expect(asksForMore(text)).toBe(true));
  it.each([
    'Full Grade 12 certificate\nDiploma in Accounting',
    'Interested applicants are asked to submit their applications by email, quoting the position title in the subject line',
    'Delivering products to shops and sending weekly reports',
    'ZICA member with a valid practising certificate',
    'Checks references from previous employers',
    'Email clients and update the portfolio',
    'Include photos in social media posts',
  ])('fine: %s', (text) => expect(asksForMore(text)).toBe(false));
});

describe('the email', () => {
  it('goes to one employer, answers to the member, and carries only their CV', () => {
    const mail = emailPayload(base);
    expect(mail).toMatchObject({ from: '"Mutinta Phiri via Levav" <applications@levavtalent.com>', to: ['jobs@example.com'], reply_to: 'mutinta@example.com' });
    expect(mail.attachments).toEqual([{ filename: 'Mutinta-Phiri-CV.pdf', content: Buffer.from('%PDF-1').toString('base64'), content_type: 'application/pdf' }, { filename: 'Mutinta-Phiri-Cover-letter.pdf', content: Buffer.from('%PDF-2').toString('base64'), content_type: 'application/pdf' }]);
    expect(mail.html).toContain('stock &amp; &lt;b&gt;people&lt;/b&gt;.<br>Thank you.');
    expect(mail.text).toContain('who chose this job and pressed send');
    for (const part of [mail.text, mail.html]) expect(part).toContain('Levav Talent is a product of Créer Afrika. First Floor, Sunshare Tower');
  });
  it('cannot be turned into another sender or a second header', () => {
    const mail = emailPayload({ ...base, name: 'Eve" <ceo@bank.com>,\r\nBcc: all@x.com', subject: 'Hello\r\nBcc: all@x.com' });
    expect(mail.from).toBe('"Eve ceobank.com Bcc allx.com via Levav" <applications@levavtalent.com>');
    expect(mail.subject).toBe('Hello Bcc: all@x.com');
    expect(emailPayload({ ...base, name: 'A\u202eB\u200b', subject: 'Pay\u202e\u0085now' })).toMatchObject({ from: '"AB via Levav" <applications@levavtalent.com>', subject: 'Pay now' });
    expect(defaultSubject('Clerk\n', 'A')).toBe('Application for Clerk : A');
  });
});

describe('settings', () => {
  it('is off without a key, and can be switched off', () => {
    vi.stubEnv('RESEND_API_KEY', ''); expect(sendingEnabled()).toBe(false);
    vi.stubEnv('RESEND_API_KEY', 're_x'); expect(sendingEnabled()).toBe(false);
    vi.stubEnv('APPLICATION_SENDING', 'on'); expect(sendingEnabled()).toBe(true);
    vi.stubEnv('APPLICATION_SENDING', 'off'); expect(sendingEnabled()).toBe(false);
  });
  it('keeps a safe daily total and respects employers who said stop', () => {
    vi.stubEnv('APPLICATION_EMAILS_PER_DAY', 'lots'); expect(emailsPerDay()).toBe(45);
    vi.stubEnv('APPLICATION_EMAIL_STOP', 'hr@one.com, @two.co.zm');
    expect([employerStopped('HR@one.com'), employerStopped('jobs@one.com'), employerStopped('any@two.co.zm'), employerStopped('any@nottwo.co.zm')]).toEqual([true, false, true, false]);
  });
});

describe('what the answer means', () => {
  const answer = (status: number, body: unknown) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
  it.each([
    [200, { id: 'em_1' }, { status: 'sent', providerId: 'em_1' }],
    [409, { name: 'invalid_idempotent_request' }, { status: 'unknown', reason: 'invalid_idempotent_request' }],
    [409, { name: 'concurrent_idempotent_requests' }, { status: 'unknown', reason: 'concurrent_idempotent_requests' }],
    [500, { name: 'api_error' }, { status: 'unknown', reason: 'api_error' }],
    [429, { name: 'daily_quota_exceeded' }, { status: 'failed', reason: 'daily_quota_exceeded', busy: true }],
    [422, { name: 'validation_error' }, { status: 'failed', reason: 'validation_error', busy: false }],
  ])('%i', async (status, body, outcome) => { answer(status, body); expect(await sendApplicationEmail(base)).toEqual(outcome); });
  it('waits out a one-second limit, with the same key', async () => {
    const stub = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ name: 'rate_limit_exceeded' }), { status: 429 })).mockResolvedValueOnce(new Response(JSON.stringify({ id: 'em_2' }), { status: 200 }));
    vi.stubGlobal('fetch', stub);
    expect(await sendApplicationEmail(base)).toEqual({ status: 'sent', providerId: 'em_2' });
    expect(stub.mock.calls[0]).toEqual(stub.mock.calls[1]!.map((part, i) => (i ? { ...(part as object), signal: expect.anything() } : part)));
  });
  it('is not certain when nothing comes back', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed'); }));
    expect(await sendApplicationEmail(base)).toEqual({ status: 'unknown', reason: 'TypeError' });
  });
});
