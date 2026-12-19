import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { ageConfirmations } from '../../db/schema.js';

// Age gate: applying, posting, booking and creating a profile all need the member's
// 18+ confirmation on record. Enforced here on the server, never only in the UI.
export const AGE_CONFIRMATION_REQUIRED = 'AGE_CONFIRMATION_REQUIRED';

export async function requireAdult(userId: string): Promise<void> {
  const rows = await db
    .select({ userId: ageConfirmations.userId })
    .from(ageConfirmations)
    .where(eq(ageConfirmations.userId, userId))
    .limit(1);
  if (rows.length === 0) {
    throw new TRPCError({ code: 'FORBIDDEN', message: AGE_CONFIRMATION_REQUIRED });
  }
}
