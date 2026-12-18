import { describe, expect, it, vi } from 'vitest';
import { TRPCError } from '@trpc/server';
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

  it('masks unexpected errors and logs where they came from without values', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const cause = Object.assign(new Error('invalid input syntax for type uuid: "abc-secret"'), { code: '22P02' });
    const shape = format(new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: cause.message, cause }));
    expect(shape.message).toBe('INTERNAL_ERROR');
    expect(shape.data.stack).toBeUndefined();
    const logged = JSON.stringify(log.mock.calls);
    expect(logged).toContain('quickwork.createTask');
    expect(logged).toContain('22P02');
    expect(logged).not.toContain('abc-secret');
    log.mockRestore();
  });

  it('leaves other codes untouched', () => {
    const error = new TRPCError({ code: 'FORBIDDEN', message: 'PLEDGE_REQUIRED' });
    expect(format(error).message).toBe('PLEDGE_REQUIRED');
  });
});
