// PDR-0034: what the browser may ask about payments. Starting a payment lives in
// each paid feature (it owns the price); here a member only reads their own.
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { payments } from '../../db/schema.js';
import { paymentsConfig } from '../lib/payments/provider.js';
import { authedProcedure, publicProcedure, router } from '../trpc.js';

export const paymentsRouter = router({
  /** Whether paying is switched on, so pages never offer what cannot work. */
  config: publicProcedure.query(() => {
    const config = paymentsConfig();
    return { enabled: config.enabled, payoutsEnabled: config.payoutsEnabled };
  }),

  /** The caller's own payment, by reference, for the "approve on your phone" screen. */
  status: authedProcedure.input(z.object({ reference: z.string().regex(/^lv_pay_[0-9a-f]{32}$/) })).query(async ({ ctx, input }) => {
    const [row] = await db
      .select({ reference: payments.reference, status: payments.status, purpose: payments.purpose, amountNgwee: payments.amountNgwee, updatedAt: payments.updatedAt })
      .from(payments)
      .where(and(eq(payments.reference, input.reference), eq(payments.payerUserId, ctx.user.userId)))
      .limit(1);
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    // Provider text and internal codes stay on the server; members get a stable status only.
    return row;
  }),
});
