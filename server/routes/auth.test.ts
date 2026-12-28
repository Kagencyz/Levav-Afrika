import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  signUp: vi.fn(),
  signInWithPassword: vi.fn(),
  resend: vi.fn(),
  profileLimit: vi.fn(),
}));

vi.mock('../lib/supabase.js', () => ({
  signUpWithPassword: mocks.signUp,
  signInWithPassword: mocks.signInWithPassword,
  resendSignupConfirmation: mocks.resend,
}));

vi.mock('../../db/connection.js', () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({ limit: mocks.profileLimit }),
      }),
    }),
  },
}));

const limits = vi.hoisted(() => ({ signInAttempt: vi.fn(), confirmationWait: vi.fn(), succeeded: vi.fn(), forget: vi.fn() }));
vi.mock('../lib/authLimit.js', () => ({ signInAttempt: limits.signInAttempt, confirmationWait: limits.confirmationWait }));

import { authRouter } from './auth.js';

const profile = {
  id: '2e8d7a31-afb7-4aa6-8984-7312dac14368',
  email: 'person@example.com',
  name: 'Test Person',
  accessLevel: 'standard' as const,
};

function createCaller() {
  const context = { user: null, session: {} };
  return { caller: authRouter.createCaller(context), context };
}

describe('Supabase-backed authentication', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.profileLimit.mockResolvedValue([profile]);
    limits.confirmationWait.mockResolvedValue(0);
    limits.signInAttempt.mockResolvedValue({ wait: 0, succeeded: limits.succeeded, forget: limits.forget });
  });

  it('stops before the password is tried once there have been too many tries (PDR-0061)', async () => {
    limits.confirmationWait.mockResolvedValue(421);
    limits.signInAttempt.mockResolvedValue({ wait: 421, succeeded: limits.succeeded, forget: limits.forget });
    const { caller } = createCaller();
    await expect(caller.login({ email: profile.email, password: 'right-password' })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'SIGN_IN_WAIT 8' });
    await expect(caller.register({ email: profile.email, password: 'safe-password', name: profile.name })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    await expect(caller.resendConfirmation({ email: profile.email })).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS' });
    expect(mocks.signInWithPassword).not.toHaveBeenCalled();
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.resend).not.toHaveBeenCalled();
  });

  it.each([429, 500, 503])('does not blame the member, or count the try, when the sign-in service answers %i', async (status) => {
    mocks.signInWithPassword.mockResolvedValue({ data: { user: null, session: null }, error: { status } });
    const { caller } = createCaller();
    await expect(caller.login({ email: profile.email, password: 'right-password' })).rejects.toMatchObject({ message: 'Authentication service is unavailable' });
    expect(limits.forget).toHaveBeenCalledOnce();
  });

  it('asks new accounts for eight characters', async () => {
    const { caller } = createCaller();
    await expect(caller.register({ email: profile.email, password: 'seven77', name: profile.name })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('requires confirmation without issuing an app session when signup has no Supabase session', async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: { id: profile.id }, session: null },
      error: null,
    });
    const { caller, context } = createCaller();

    await expect(
      caller.register({ email: profile.email, password: 'safe-password', name: profile.name, intent: 'employer' })
    ).resolves.toEqual({ authenticated: false, requiresEmailConfirmation: true });
    expect(context.session).toEqual({});
    expect(mocks.profileLimit).not.toHaveBeenCalled();
  });

  it('issues an app session only after Supabase authenticates a login', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: { id: profile.id }, session: { access_token: 'supabase-token' } },
      error: null,
    });
    const { caller, context } = createCaller();

    await expect(
      caller.login({ email: profile.email, password: 'safe-password' })
    ).resolves.toEqual({ user: profile });
    expect(context.session).toHaveProperty('setToken');
    expect(typeof context.session.setToken).toBe('string');
  });

  it('returns a stable unauthorized error when Supabase rejects credentials', async () => {
    mocks.signInWithPassword.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 400, code: 'invalid_credentials' },
    });
    const { caller } = createCaller();

    await expect(
      caller.login({ email: profile.email, password: 'wrong-password' })
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED', message: 'Invalid email or password' });
  });

  it('explains when Supabase has temporarily exhausted confirmation emails', async () => {
    mocks.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: { status: 429, code: 'over_email_send_rate_limit' },
    });
    const { caller } = createCaller();

    await expect(
      caller.register({ email: profile.email, password: 'safe-password', name: profile.name, intent: 'general' })
    ).rejects.toMatchObject({
      code: 'TOO_MANY_REQUESTS',
      message: 'Confirmation email limit reached. Please wait an hour and try again.',
    });
  });

  it('resends employer confirmation through Supabase', async () => {
    mocks.resend.mockResolvedValue({ error: null });
    const { caller } = createCaller();
    await expect(caller.resendConfirmation({ email: profile.email, intent: 'employer' }))
      .resolves.toEqual({ success: true });
    expect(mocks.resend).toHaveBeenCalledWith(profile.email, 'employer');
  });
});
