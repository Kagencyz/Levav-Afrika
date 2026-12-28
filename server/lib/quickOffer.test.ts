import { describe, expect, it } from 'vitest';
import { quickworkNoticeKindEnum } from '../../db/schema.js';
import { t, type CopyKey } from '../../src/copy/index.js';
import { hasContact } from './quickOffer.js';
import { noticeMail } from './quickworkNotices.js';

describe('QuickOffer messages and emails (PDR-0063, PDR-0064)', () => {
  it('keeps phone numbers, emails and links out until both have signed', () => {
    for (const text of ['Call 0977 123 456 today', 'call +260 97-712-3456', '260977123456', 'me@mail.com is mine', 'see www.mysite.com', 'wa.me/something', '０９７７１２３４５６', '977 123 456', '097/712/3456', '0977,123,456', '0977_123_456', '0977\u200b123456', '0211 123 456', '+27 82 123 4567', 'facebook.com/chanda', 'linkedin.com/in/x', 'bit.ly/abc', 'chandabooks.com', 'books.co.zm', 'a @ b.com', 'john(at)gmail.com', '0977 – 123 – 456', '0977*123*456', '0977:123:456', '09:77:12:34:56', 'K1,500 then 0977 123 456']) expect(hasContact(text), text).toBe(true);
    for (const text of ['I kept books for 12 shops in 2024 and 2025', 'K1,200 for 8 hours from 09:00 on 2027-01-15', 'I balanced K1,500,000 of stock in 3 days', 'Meet me @ 9. Then we start.', 'Stock worth K975,123,456 in 2025/2026', 'I did 7 shops, 5 bars of soap a day, 2024/12/01 to 2025/12/01', 'Finished 2025.I then worked at Shoprite.', 'I managed K 7,500,000.00 in sales', 'ZMW 9,600,000.00 a year', 'I build with ASP.NET and VB.NET', 'I did the books.Online too.', 'Free 07:50-17:30, 08:00 to 12:15 and 09:55 on 12/01']) expect(hasContact(text), text).toBe(false);
  });
  it('tells people in Levav’s words only, for every step', () => {
    for (const kind of quickworkNoticeKindEnum.enumValues) {
      const mail = noticeMail('person@example.com', kind);
      expect(mail.to).toEqual(['person@example.com']);
      expect(mail.html).toContain('https://www.levavtalent.com/email/cover.jpg');
      expect(mail.text).toMatch(/\/quickwork\?tab=(post|bookings)/);
      expect(mail.subject + mail.text).not.toMatch(/\{\w+\}/);
      expect(t(`notice.${kind}.line` as CopyKey, { title: 'Books' })).toContain('Books');
    }
  });
});
