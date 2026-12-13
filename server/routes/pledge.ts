// PDR-0032: the Levav Pledge. Every member signs the current version once,
// typing their own name. Signatures are kept for good, one per version.
// It is a commitment to a standard, not a contract, and never an input to WRI.
import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { pledgeSignatures } from '../../db/schema.js';
import { authedProcedure, router } from '../trpc.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';

export { PLEDGE_VERSION };

/** Letters only count: zero-width, control and format characters never make a signature. */
const signedName = z
  .string()
  .trim()
  .min(2)
  .max(120)
  .refine((name) => !/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name), { message: 'PLEDGE_NAME_INVALID' })
  .refine((name) => (name.match(/\p{L}/gu) ?? []).length >= 2, { message: 'PLEDGE_NAME_INVALID' });

export const pledgeRouter = router({
  /** Whether the caller has signed the current version, and when. */
  status: authedProcedure.query(async ({ ctx }) => {
    const [current] = await db
      .select({ signedAt: pledgeSignatures.signedAt, signedName: pledgeSignatures.signedName })
      .from(pledgeSignatures)
      .where(and(eq(pledgeSignatures.userId, ctx.user.userId), eq(pledgeSignatures.version, PLEDGE_VERSION)))
      .orderBy(desc(pledgeSignatures.signedAt))
      .limit(1);
    return {
      version: PLEDGE_VERSION,
      signed: Boolean(current),
      signedAt: current?.signedAt ?? null,
      signedName: current?.signedName ?? null,
    };
  }),

  /** Signs the current version. Signing twice keeps the first signature. */
  sign: authedProcedure
    .input(z.object({
      version: z.string().max(20),
      name: signedName,
      accept: z.literal(true),
    }))
    .mutation(async ({ ctx, input }) => {
      // The member signs the words they were shown: an old page cannot sign a newer pledge.
      if (input.version !== PLEDGE_VERSION) throw new TRPCError({ code: 'CONFLICT', message: 'PLEDGE_CHANGED' });
      await db
        .insert(pledgeSignatures)
        .values({ userId: ctx.user.userId, version: PLEDGE_VERSION, signedName: input.name })
        .onConflictDoNothing({ target: [pledgeSignatures.userId, pledgeSignatures.version] });
      const [row] = await db
        .select({ signedAt: pledgeSignatures.signedAt, signedName: pledgeSignatures.signedName })
        .from(pledgeSignatures)
        .where(and(eq(pledgeSignatures.userId, ctx.user.userId), eq(pledgeSignatures.version, PLEDGE_VERSION)))
        .limit(1);
      return { version: PLEDGE_VERSION, signed: true, signedAt: row!.signedAt, signedName: row!.signedName };
    }),
});
