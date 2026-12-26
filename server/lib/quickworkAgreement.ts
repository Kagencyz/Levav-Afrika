// PDR-0041: the terms both sides sign for a pilot QuickWork. Levav keeps the record and never
// receives, holds or pays out money. Change the version whenever the meaning of the terms
// (COPY_DICTIONARY `agreement.*`) changes: each booking keeps the version its people signed.
// Before version 2 goes out, keep the version 1 words and show each booking its own.
export const AGREEMENT_VERSION = 'quickwork.agreement.v1';
export const DEPOSIT_PERCENT = 30;

/** The down payment, rounded up to a whole kwacha so it is easy to send, and never more than the price. */
export const depositFor = (priceNgwee: number): number =>
  Math.min(priceNgwee, Math.ceil((priceNgwee * DEPOSIT_PERCENT) / 100 / 100) * 100);

/** The smallest whole price for a QuickWork, in kwacha (owner, 21 Dec 2026). */
export const MIN_PRICE_KWACHA = 1000;
/** Whether a task could never be booked. A day rate does not settle the total, so it is left to the booking. */
export const belowMinimum = (amount: number, unit: 'hour' | 'day' | 'job', hours: number): boolean =>
  unit !== 'day' && (unit === 'hour' ? amount * hours : amount) < MIN_PRICE_KWACHA;

const letters = (value: string) => value.match(/\p{L}/gu)?.length ?? 0;
/** A signature has to be readable: characters that show nothing are removed and two letters must remain. */
export const cleanSignature = (value: string): string => value.replace(/[\p{Cf}\p{Cc}\p{Default_Ignorable_Code_Point}]/gu, '').replace(/\s+/g, ' ').trim();
export const isSignature = (value: string): boolean => letters(cleanSignature(value)) >= 2;
