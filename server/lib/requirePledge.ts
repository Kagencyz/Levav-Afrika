import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { pledgeSignatures } from '../../db/schema.js';
import { PLEDGE_VERSION } from './pledgeVersion.js';

/**
 * QuickWork opens only to people who have signed the current Levav Pledge, clients as well as talent
 * (PDR-0064). Asked before looking for talent, posting, booking and offering. Never asked in the middle of
 * agreed work, so a new pledge cannot stop someone from confirming a payment or cancelling.
 */
export async function requirePledge(userId: string): Promise<void> {
  const [signed] = await db.select({ id: pledgeSignatures.id }).from(pledgeSignatures)
    .where(and(eq(pledgeSignatures.userId, userId), eq(pledgeSignatures.version, PLEDGE_VERSION))).limit(1);
  if (!signed) throw new TRPCError({ code: 'FORBIDDEN', message: 'PLEDGE_REQUIRED' });
}
