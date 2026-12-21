/**
 * Levav 28 level confirmation (PDR-0016). The person confirms their own level. The user id comes only
 * from the verified session (ctx.user), never from the request. Input is strict, so an extra field such
 * as userId is refused rather than ignored.
 */
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { requireAdult } from '../lib/ageGate.js';
import { confirmLevel } from '../lib/levav28/attempts.js';
import { LEVELS } from '../lib/levav28/model.js';
import { authedProcedure, router } from '../trpc.js';

export const levav28Router = router({
  confirmLevel: authedProcedure
    .input(z.object({ level: z.enum(LEVELS) }).strict())
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const confirmationId = await confirmLevel(db, ctx.user.userId, input.level);
      return { confirmationId, level: input.level };
    }),
});
