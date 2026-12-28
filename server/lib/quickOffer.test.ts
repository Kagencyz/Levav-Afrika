import { describe, expect, it } from 'vitest';
import { hasContact, offerMail } from './quickOffer.js';

describe('QuickOffer messages and emails (PDR-0063)', () => {
  it('keeps phone numbers, emails and links out until both have signed', () => {
    for (const text of ['Call 0977 123 456 today', 'call +260 97-712-3456', '260977123456', 'me@mail.com is mine', 'see www.mysite.com', 'wa.me/something', '０９７７１２３４５６']) expect(hasContact(text), text).toBe(true);
    for (const text of ['I kept books for 12 shops in 2024 and 2025', 'K1,200 for 8 hours from 09:00 on 2027-01-15', 'I balanced K1,500,000 of stock in 3 days']) expect(hasContact(text), text).toBe(false);
  });
  it('tells people in Levav’s words only', () => {
    for (const about of ['client', 'talent'] as const) {
      const mail = offerMail('person@example.com', about);
      expect(mail.to).toEqual(['person@example.com']);
      expect(mail.html).toContain('https://www.levavtalent.com/email/cover.jpg');
      expect(mail.text).not.toMatch(/\{\w+\}/);
    }
  });
});
