import { initTRPC, TRPCError } from '@trpc/server';
import superjson from 'superjson';
import type { Context } from './context';

/** An error code such as AI_PROVIDER_ERROR: capitals, digits and underscores only, so it cannot carry data. */
const DELIBERATE_CODE = /^[A-Z][A-Z0-9_]{2,63}$/;

/**
 * What to log about an unexpected error: enough to find it, never a value from the request.
 * Error messages are not logged at all — Drizzle's is "Failed query: … params: <values>" and a
 * Postgres message can quote input. We keep the procedure path, the chain of error names, the
 * SQLSTATE wherever it sits in the chain, the SQL text with its $n placeholders, and the first
 * stack frame inside our own code.
 */
export function describeInternalError(error: unknown, path: string | undefined) {
  const names: string[] = [];
  let sqlstate: string | undefined;
  let query: string | undefined;
  let frame: string | undefined;
  let current: unknown = error;
  for (let depth = 0; current instanceof Error && depth < 6; depth += 1) {
    names.push(current.name);
    const code = (current as { code?: unknown }).code;
    if (!sqlstate && typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) sqlstate = code;
    const sql = (current as { query?: unknown }).query;
    if (!query && typeof sql === 'string') query = sql.slice(0, 500);
    frame ??= current.stack?.split('\n').find((line) => line.includes('/server/') && !line.includes('node_modules'))?.trim();
    current = current.cause;
  }
  return { path: path ?? 'unknown', names, sqlstate, query, frame };
}

const t = initTRPC.context<Context>().create({
  transformer: superjson,
  // An unexpected server error never reaches the browser as text: database errors quote
  // SQL and parameters. Members get a stable code; the details stay in the server log.
  errorFormatter({ shape, error, path }) {
    if (error.code !== 'INTERNAL_SERVER_ERROR') return shape;
    // A TRPCError our own code threw on purpose with a code as its message (e.g. AI_PROVIDER_ERROR)
    // carries no detail and the page relies on it: pass it through. A bare TRPCError defaults its
    // message to "INTERNAL_SERVER_ERROR", which is not deliberate and is masked like any other.
    if (error.cause === undefined && error.message !== 'INTERNAL_SERVER_ERROR' && DELIBERATE_CODE.test(error.message)) {
      return { ...shape, data: { ...shape.data, stack: undefined } };
    }
    console.error('[trpc] internal error', describeInternalError(error, path));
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
