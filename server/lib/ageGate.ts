import { TRPCError } from '@trpc/server';
import { eq, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { ageConfirmations } from '../../db/schema.js';

// Age gate: applying, posting, booking and creating a profile all need the member's
// 18+ confirmation on record. Enforced here on the server, never only in the UI.
export const AGE_CONFIRMATION_REQUIRED = 'AGE_CONFIRMATION_REQUIRED';

/** SQL condition: the member whose user id is in `userIdColumn` has confirmed they are 18 or older. */
export function confirmedAdult(userIdColumn: AnyColumn): SQL {
  return sql`exists (select 1 from ${ageConfirmations} where ${ageConfirmations.userId} = ${userIdColumn})`;
}

export async function isConfirmedAdult(userId: string): Promise<boolean> {
  const rows = await db
    .select({ userId: ageConfirmations.userId })
    .from(ageConfirmations)
    .where(eq(ageConfirmations.userId, userId))
    .limit(1);
  return rows.length > 0;
}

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
