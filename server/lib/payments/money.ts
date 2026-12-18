// Kwacha amounts as whole ngwee (K1 = 100 ngwee): no floating-point money in Levav.
import { PaymentError, type MobileOperator } from './types.js';

export function ngweeToKwacha(ngwee: number): number {
  if (!Number.isSafeInteger(ngwee) || ngwee <= 0) throw new PaymentError('PAYMENT_AMOUNT_INVALID');
  return Math.round(ngwee) / 100;
}

/** Parses a provider amount such as "150.00" or 150 into ngwee. */
export function kwachaToNgwee(value: unknown): number | null {
  const number = typeof value === 'number' ? value : typeof value === 'string' && value.trim() !== '' ? Number(value) : NaN;
  if (!Number.isFinite(number) || number < 0) return null;
  return Math.round(number * 100);
}

const PREFIXES: Record<string, MobileOperator> = {
  '96': 'mtn', '76': 'mtn',
  '97': 'airtel', '77': 'airtel',
  '95': 'zamtel', '75': 'zamtel',
};

/**
 * A Zambian mobile number in the local form the provider expects (0971234567),
 * with the operator it belongs to. Accepts +260, 260 and 0 prefixes, spaces and dashes.
 */
export function normaliseZambianMobile(raw: string): { phone: string; operator: MobileOperator } {
  const digits = raw.replace(/[\s()-]/g, '').replace(/^\+/, '');
  const national = digits.startsWith('260') ? digits.slice(3) : digits.startsWith('0') ? digits.slice(1) : digits;
  if (!/^\d{9}$/.test(national)) throw new PaymentError('PAYMENT_PHONE_INVALID');
  const operator = PREFIXES[national.slice(0, 2)];
  if (!operator) throw new PaymentError('PAYMENT_PHONE_INVALID');
  return { phone: `0${national}`, operator };
}
