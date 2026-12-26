// PDR-0041: the terms both sides sign for a pilot QuickWork. Levav keeps the record and never
// receives, holds or pays out money. Change the version whenever the meaning of the terms
// (COPY_DICTIONARY `agreement.*`) changes: each booking keeps the version its people signed.
export const AGREEMENT_VERSION = 'quickwork.agreement.v1';
export const DEPOSIT_PERCENT = 30;

/** The down payment, rounded up to a whole kwacha so it is easy to send, and never more than the price. */
export const depositFor = (priceNgwee: number): number =>
  Math.min(priceNgwee, Math.ceil((priceNgwee * DEPOSIT_PERCENT) / 100 / 100) * 100);
