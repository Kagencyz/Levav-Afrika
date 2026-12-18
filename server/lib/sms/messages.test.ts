import { describe, expect, it } from 'vitest';
import { enZM } from '../../../src/copy/locales/en-ZM';
import { GSM7, SMS_MAX } from './index';
import { SMS_TEXT } from './messages';

describe('SMS texts', () => {
  it('match the approved dictionary word for word', () => {
    expect(SMS_TEXT.code('123456')).toBe(enZM['sms.code'].replace('{code}', '123456'));
    expect(SMS_TEXT.bookingRequested).toBe(enZM['sms.bookingRequested']);
    expect(SMS_TEXT.bookingAccepted).toBe(enZM['sms.bookingAccepted']);
  });

  it('each fit in one plain SMS', () => {
    for (const text of [SMS_TEXT.code('999999'), SMS_TEXT.bookingRequested, SMS_TEXT.bookingAccepted]) {
      expect(text.length).toBeLessThanOrEqual(SMS_MAX);
      expect(GSM7.test(text)).toBe(true);
    }
  });
});
