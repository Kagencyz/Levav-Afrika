import { describe, expect, it, vi } from 'vitest';
import { AfricasTalkingSms, toInternational } from './index';

describe("Africa's Talking SMS", () => {
  it('posts the documented form to the right host and reads success', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ SMSMessageData: { Recipients: [{ status: 'Success', statusCode: 101 }] } }), { status: 201 }));
    const sms = new AfricasTalkingSms('levav', 'key-1', 'LEVAV', false, fetchImpl as unknown as typeof fetch);
    expect(await sms.send('0971234567', 'Your Levav code is 123456.')).toEqual({ ok: true });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.africastalking.com/version1/messaging');
    expect((init.headers as Record<string, string>).apiKey).toBe('key-1');
    const body = new URLSearchParams(String(init.body));
    expect(Object.fromEntries(body)).toEqual({ username: 'levav', to: '+260971234567', message: 'Your Levav code is 123456.', from: 'LEVAV' });
  });

  it('uses the sandbox host and reports failures without throwing', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ SMSMessageData: { Recipients: [{ status: 'InvalidPhoneNumber' }] } }), { status: 201 }));
    const sms = new AfricasTalkingSms('sandbox', 'k', undefined, true, fetchImpl as unknown as typeof fetch);
    expect(await sms.send('0971234567', 'hi')).toEqual({ ok: false, reason: 'STATUS_InvalidPhoneNumber' });
    expect((fetchImpl.mock.calls[0] as unknown as [string])[0]).toBe('https://api.sandbox.africastalking.com/version1/messaging');
    const down = new AfricasTalkingSms('u', 'k', undefined, false, (async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch);
    expect(await down.send('0971234567', 'hi')).toEqual({ ok: false, reason: 'TypeError' });
  });

  it('refuses texts that would split into two SMS', async () => {
    const sms = new AfricasTalkingSms('u', 'k', undefined, false, vi.fn() as unknown as typeof fetch);
    expect(await sms.send('0971234567', 'x'.repeat(161))).toEqual({ ok: false, reason: 'TOO_LONG' });
    expect(toInternational('0761234567')).toBe('+260761234567');
  });
});
