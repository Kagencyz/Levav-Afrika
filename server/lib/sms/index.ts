/**
 * Outbound SMS (PDR-0036). One provider today, Africa's Talking, behind a small interface so it
 * can be swapped. Off unless AT_USERNAME and AT_API_KEY are set. Zambian networks do not join
 * multi-part messages, so every text must fit in one 160-character SMS.
 */
export interface SmsSender {
  send(toNational: string, message: string): Promise<{ ok: boolean; reason?: string }>;
}

export const SMS_MAX = 160;
/** Printable ASCII is inside GSM-7; anything else (… ’ emoji) forces a 70-character encoding and splits. */
export const GSM7 = /^[\x20-\x7E\n]*$/;

/** 0971234567 → +260971234567. Only Zambian mobiles reach here (normalised upstream). */
export const toInternational = (national: string) => `+260${national.replace(/^0/, '')}`;

export class AfricasTalkingSms implements SmsSender {
  constructor(
    private readonly username: string,
    private readonly apiKey: string,
    private readonly senderId: string | undefined,
    private readonly sandbox: boolean,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(toNational: string, message: string) {
    if (message.length > SMS_MAX) return { ok: false, reason: 'TOO_LONG' };
    if (!GSM7.test(message)) return { ok: false, reason: 'NOT_GSM7' };
    const body = new URLSearchParams({ username: this.username, to: toInternational(toNational), message });
    if (this.senderId) body.set('from', this.senderId);
    const host = this.sandbox ? 'https://api.sandbox.africastalking.com' : 'https://api.africastalking.com';
    try {
      const response = await this.fetchImpl(`${host}/version1/messaging`, {
        method: 'POST',
        headers: { apiKey: this.apiKey, Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) return { ok: false, reason: `HTTP_${response.status}` };
      const data = (await response.json().catch(() => null)) as { SMSMessageData?: { Recipients?: { status?: string }[] } } | null;
      const status = data?.SMSMessageData?.Recipients?.[0]?.status;
      return status === 'Success' ? { ok: true } : { ok: false, reason: status ? `STATUS_${status.replace(/\W+/g, '_').slice(0, 40)}` : 'NO_RECIPIENT' };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.name : 'ERROR' };
    }
  }
}

let override: SmsSender | null | undefined;
/** Tests replace the sender; production reads the environment. */
export function setSmsSender(sender: SmsSender | null | undefined) {
  override = sender;
}

export function smsSender(): SmsSender | null {
  if (override !== undefined) return override;
  const username = process.env.AT_USERNAME?.trim();
  const apiKey = process.env.AT_API_KEY?.trim();
  if (!username || !apiKey) return null;
  return new AfricasTalkingSms(username, apiKey, process.env.AT_SENDER_ID?.trim() || undefined, username === 'sandbox' || process.env.AT_SANDBOX === '1');
}

/** A notice that must never block the action that caused it. Logs only the outcome code. */
export async function notify(toNational: string | null | undefined, message: string) {
  const sender = smsSender();
  if (!sender || !toNational) return;
  const result = await sender.send(toNational, message).catch(() => ({ ok: false, reason: 'ERROR' }));
  if (!result.ok) console.warn('[sms] notice not sent', result.reason);
}
