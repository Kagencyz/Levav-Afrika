// PDR-0059: job alerts by email, open to anyone. The token from the email opens an alert, so it travels in
// the request body (every call here is a mutation), never in an address that gets logged.
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { clientIpForSession } from '../context.js';
import { alertsEnabled, createAlert, openAlert, refuseAlert, setAlertFrequency, startAlert, stopAlert, stopByKey } from '../lib/jobAlerts/service.js';
import { EMPLOYMENT_TYPES, JOB_CATEGORIES, ZAMBIA_PROVINCES } from '../lib/jobsCatalog.js';
import { publicProcedure, router } from '../trpc.js';

/** Many phones share one address on a mobile network, so this only stops a flood. */
const TRIES_PER_HOUR = 20;
const tries = new Map<string, { count: number; resetsAt: number }>();
function slowDown(ip: string) {
  const now = Date.now();
  if (tries.size > 5000) for (const [key, entry] of tries) if (entry.resetsAt <= now) tries.delete(key);
  const entry = tries.get(ip);
  if (!entry || entry.resetsAt <= now) { tries.set(ip, { count: 1, resetsAt: now + 60 * 60_000 }); return; }
  if (entry.count >= TRIES_PER_HOUR) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'ALERT_TOO_FAST' });
  entry.count += 1;
}

const frequency = z.enum(['daily', 'weekly', 'monthly']);
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const byToken = z.object({ token }).strict();

export const jobAlertsRouter = router({
  available: publicProcedure.query(() => ({ available: alertsEnabled() })),

  create: publicProcedure
    .input(z.object({
      email: z.string().trim().max(254).email(),
      category: z.enum(JOB_CATEGORIES).nullable(),
      employmentType: z.enum(EMPLOYMENT_TYPES).nullable(),
      province: z.enum(ZAMBIA_PROVINCES).nullable(),
      frequency,
      /** Hidden on the page. Only a robot fills it in. */
      website: z.string().max(200).default(''),
    }).strict())
    .mutation(async ({ ctx, input }) => {
      slowDown(clientIpForSession(ctx.session));
      if (input.website) return { state: 'check' as const };
      return createAlert(input, ctx.user?.email ?? null);
    }),

  open: publicProcedure.input(byToken).mutation(({ input }) => openAlert(input.token)),
  start: publicProcedure.input(byToken).mutation(({ input }) => startAlert(input.token)),
  setFrequency: publicProcedure.input(byToken.extend({ frequency })).mutation(({ input }) => setAlertFrequency(input.token, input.frequency)),
  /** "This was not me": stops it, and closes the form to this address. */
  refuse: publicProcedure.input(byToken).mutation(({ input }) => refuseAlert(input.token)),
  stopByKey: publicProcedure.input(byToken).mutation(({ input }) => stopByKey(input.token)),
  stop: publicProcedure.input(byToken).mutation(({ input }) => stopAlert(input.token)),
});
