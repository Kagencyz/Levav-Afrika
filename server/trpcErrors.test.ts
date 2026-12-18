import { describe, expect, it, vi } from 'vitest';
import { TRPCError } from '@trpc/server';
import { DrizzleQueryError } from 'drizzle-orm/errors';
import { router, publicProcedure } from './trpc';

// createCaller skips the formatter, so read it from the router config and call it as the HTTP layer does.
const probe = router({ ping: publicProcedure.query(() => 'ok') });
const format = (error: TRPCError) =>
  probe._def._config.errorFormatter({
    error,
    type: 'query',
    path: 'quickwork.createTask',
    input: undefined,
    ctx: undefined,
    shape: { message: error.message, code: -32603, data: { code: error.code, httpStatus: 500, path: 'quickwork.createTask', stack: 'secret stack' } },
  } as never) as { message: string; data: { stack?: string } };

describe('tRPC error formatter', () => {
  it('keeps a deliberate code such as AI_PROVIDER_ERROR', () => {
    const shape = format(new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'AI_PROVIDER_ERROR' }));
    expect(shape.message).toBe('AI_PROVIDER_ERROR');
    expect(shape.data.stack).toBeUndefined();
  });

  it('masks a real Drizzle error and logs the SQL and SQLSTATE, never the parameters', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const pg = Object.assign(new Error('duplicate key value violates unique constraint, Key (email)=(ezra.private@example.com)'), { code: '23505' });
    const drizzle = new DrizzleQueryError('select "id" from "users" where "users"."email" = $1', ['ezra.private@example.com'], pg);
    const shape = format(new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: drizzle.message, cause: drizzle }));
    expect(shape.message).toBe('INTERNAL_ERROR');
    expect(shape.data.stack).toBeUndefined();
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('quickwork.createTask');
    expect(logged).toContain('23505');
    expect(logged).toContain('where \\"users\\".\\"email\\" = $1');
    expect(logged).not.toContain('ezra.private');
    log.mockRestore();
  });

  it('masks a bare INTERNAL_SERVER_ERROR instead of showing it as text', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(format(new TRPCError({ code: 'INTERNAL_SERVER_ERROR' })).message).toBe('INTERNAL_ERROR');
    expect(log).toHaveBeenCalled();
    log.mockRestore();
  });

  it('leaves other codes untouched', () => {
    const error = new TRPCError({ code: 'FORBIDDEN', message: 'PLEDGE_REQUIRED' });
    expect(format(error).message).toBe('PLEDGE_REQUIRED');
  });
});
