import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import type { Context } from './context';

/** An error code such as AI_PROVIDER_ERROR: capitals, digits and underscores only, so it cannot carry data. */
const DELIBERATE_CODE = /^[A-Z][A-Z0-9_]{2,63}$/;

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  // An unexpected server error never reaches the browser as text: database errors quote
  // SQL and parameters. Members get a stable code; the details stay in the server log.
  errorFormatter({ shape, error, path }) {
    if (error.code !== 'INTERNAL_SERVER_ERROR') return shape;
    // A TRPCError our own code threw on purpose with a code as its message (e.g. AI_PROVIDER_ERROR)
    // carries no detail and the page relies on it: pass it through.
    if (error.cause === undefined && DELIBERATE_CODE.test(error.message)) return { ...shape, data: { ...shape.data, stack: undefined } };
    const cause = error.cause instanceof Error ? error.cause : error;
    // Enough to trace it, without values from the request: quoted parts of the message are removed.
    console.error('[trpc] internal error', {
      path: path ?? 'unknown',
      name: cause.name,
      sqlstate: (cause as { code?: unknown }).code,
      message: cause.message.replace(/"[^"]*"|'[^']*'/g, '"…"').slice(0, 200),
    });
    return { ...shape, message: 'INTERNAL_ERROR', data: { ...shape.data, stack: undefined } };
  },
});

export const router = t.router;
export const publicProcedure = t.procedure;
export const middleware = t.middleware;

const authedMiddleware = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    // A plain Error here is reported to the client as a 500
    // INTERNAL_SERVER_ERROR — TRPCError is what actually produces a 401.
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

const adminMiddleware = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: 'UNAUTHORIZED' });
  }
  if (ctx.user.accessLevel !== 'admin') {
    throw new TRPCError({ code: 'FORBIDDEN' });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});

export const authedProcedure = t.procedure.use(authedMiddleware);
export const adminProcedure = t.procedure.use(adminMiddleware);
