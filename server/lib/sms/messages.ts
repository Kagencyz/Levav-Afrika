/**
 * The SMS texts Levav sends, word for word from COPY_DICTIONARY §33 (`sms.*`). A test pins them
 * to the dictionary. They carry no text a member typed, so nobody can send their own words under
 * Levav's name, and they are plain GSM-7 characters so each fits in one SMS.
 */
export const SMS_TEXT = {
  code: (code: string) => `Your Levav code is ${code}. It expires in 10 minutes. Do not share it with anyone.`,
  bookingRequested: 'Levav QuickWork: you have a new booking request. Open levavtalent.com/quickwork to accept or decline.',
  bookingAccepted: 'Levav QuickWork: your booking request was accepted. Open levavtalent.com/quickwork to see the details.',
} as const;
