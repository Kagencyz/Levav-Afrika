// The sign-up email is kept here and pasted into Supabase (Authentication, Emails, Confirm sign up).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const html = readFileSync('supabase/templates/confirm-signup.html', 'utf8');
const dictionary = readFileSync('docs/product/COPY_DICTIONARY.md', 'utf8');
const words = (key: string) => dictionary.split('\n').find((line) => line.startsWith(`| \`notify.email.verify.${key}\` |`))?.split('|')[2]?.trim() || `missing ${key}`;

describe('confirm sign-up email', () => {
  it('uses the approved words', () => {
    expect(html).toContain(`<title>${words('subject')}</title>`);
    for (const key of ['title', 'body', 'action', 'fallback', 'fallback.link', 'notYou']) expect(html).toContain(words(key));
  });
  it('sends both links to the confirmation address Supabase fills in', () => {
    expect(html.match(/href="\{\{ \.ConfirmationURL \}\}"/g)).toHaveLength(2);
  });
});
