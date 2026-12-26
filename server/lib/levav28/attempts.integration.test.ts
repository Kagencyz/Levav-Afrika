/**
 * Levav 28 practice attempts against a fully migrated Postgres. Proves the attempt log is
 * append-only for the app role and for every other role, refuses a repeated day, is constrained
 * to practice mode, and leaves readiness tables untouched. Runs in scripts/jobs-db-test.sh.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Pool } from 'pg';
import { randomUUID } from 'node:crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../../../db/schema.js';
import { answerAnchorDay, openAnchorDay } from './day.js';
import { AttemptDayAlreadyRecordedError, confirmLevel, saveAttemptDay, toAttemptRow } from './attempts.js';
import { withVerifiedUser } from './session.js';
import { PACKS } from './packs.js';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
const describeDb = enabled ? describe : describe.skip;

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const appPool = enabled ? new Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL }) : null;
let appDb: ReturnType<typeof drizzle<typeof schema>>;
const staff = PACKS['accountant.staff.v1'];
const at = new Date('2026-12-21T08:00:00.000Z');

async function person(): Promise<string> {
  const email = `levav28-${randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(
    `insert into auth.users (email) values ($1) returning id`,
    [email],
  );
  return rows[0]!.id;
}

/** Answers one day with the sound option and returns the log entry the runner produced. */
function soundLog(attemptId: string, day: number) {
  const event = openAnchorDay(staff, 'staff_accountant', true, day);
  const sound = staff.events.find((e) => e.id === event.id)!.options.find((o) => o.outcome === 'sound')!;
  return answerAnchorDay({
    pack: staff,
    level: 'staff_accountant',
    levelConfirmed: true,
    day,
    attemptId,
    optionId: sound.id,
    recordedAt: at,
  }).log;
}

async function refusalCode(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    let current: unknown = error;
    for (let depth = 0; depth < 3 && current; depth += 1) {
      const code = (current as { code?: string }).code;
      if (code) return code;
      current = (current as { cause?: unknown }).cause;
    }
    return (error as Error).message;
  }
}

async function count(table: string): Promise<number> {
  const { rows } = await admin!.query<{ n: string }>(`select count(*)::text as n from public.${table}`);
  return Number(rows[0]!.n);
}

describeDb('Levav 28 practice attempts (database)', () => {
  let userId: string;
  let confirmationId: string;
  let attemptId: string;

  beforeAll(async () => {
    appDb = drizzle(appPool!, { schema });
    userId = await person();
    confirmationId = await confirmLevel(appDb, userId, 'staff_accountant');
    attemptId = randomUUID();
  });

  afterAll(async () => {
    await admin?.end();
    await appPool?.end();
  });

  it('saves an answered day and reads it back as practice with no follow-ups', async () => {
    await saveAttemptDay(appDb, userId, confirmationId, soundLog(attemptId, 1));
    const { rows } = await admin!.query(
      `select mode, pack_id, day, outcome, follow_ups from public.levav28_attempts where attempt_id = $1`,
      [attemptId],
    );
    expect(rows).toEqual([
      { mode: 'practice', pack_id: 'accountant.staff.v1', day: 1, outcome: 'sound', follow_ups: 'not_configured' },
    ]);
  });

  it('refuses a second answer for the same day, without overwriting the first', async () => {
    await expect(saveAttemptDay(appDb, userId, confirmationId, soundLog(attemptId, 1))).rejects.toBeInstanceOf(
      AttemptDayAlreadyRecordedError,
    );
    const { rows } = await admin!.query(`select count(*)::int as n from public.levav28_attempts where attempt_id = $1`, [attemptId]);
    expect(rows[0].n).toBe(1);
  });

  it('lets the app role append a later day in the same attempt', async () => {
    await saveAttemptDay(appDb, userId, confirmationId, soundLog(attemptId, 2));
    const { rows } = await admin!.query(`select count(*)::int as n from public.levav28_attempts where attempt_id = $1`, [attemptId]);
    expect(rows[0].n).toBe(2);
  });

  it('refuses UPDATE and DELETE for the app role (no grant, no policy)', async () => {
    expect(await refusalCode(() => appPool!.query(`update public.levav28_attempts set outcome = 'unsound'`))).toBe('42501');
    expect(await refusalCode(() => appPool!.query(`delete from public.levav28_attempts`))).toBe('42501');
  });

  it('refuses UPDATE and TRUNCATE for every role, including the admin role', async () => {
    expect(await refusalCode(() => admin!.query(`update public.levav28_attempts set outcome = 'unsound'`))).toBe('23514');
    expect(await refusalCode(() => admin!.query(`truncate public.levav28_attempts`))).toBe('23514');
  });

  it('refuses any mode other than practice, so an attempt can never become evidence', async () => {
    const code = await refusalCode(() =>
      admin!.query(
        `insert into public.levav28_attempts (attempt_id, user_id, confirmation_id, mode, pack_id, level, day, event_id, option_id, kpi, outcome, dimensions, runner_version, follow_ups)
         values ($1, $2, $3, 'evidence', 'accountant.staff.v1', 'staff_accountant', 3, 'close_moved', 'x', 'k', 'sound', '{a}', 'v', 'not_configured')`,
        [randomUUID(), userId, confirmationId],
      ),
    );
    expect(code).toBe('23514');
  });

  it('leaves readiness tables untouched when an attempt is saved', async () => {
    const before = {
      evidence: await count('evidence_nodes'),
      wri: await count('wri_snapshots'),
      events: await count('domain_events'),
    };
    await saveAttemptDay(appDb, userId, confirmationId, soundLog(randomUUID(), 1));
    expect({
      evidence: await count('evidence_nodes'),
      wri: await count('wri_snapshots'),
      events: await count('domain_events'),
    }).toEqual(before);
  });

  it('refuses a pack and level that do not belong together', async () => {
    const code = await refusalCode(() =>
      admin!.query(
        `insert into public.levav28_attempts (attempt_id, user_id, confirmation_id, mode, pack_id, level, day, event_id, option_id, kpi, outcome, dimensions, runner_version, follow_ups)
         values ($1, $2, $3, 'practice', 'stores.head.v1', 'staff_accountant', 1, 'x', 'x', 'k', 'sound', '{a}', 'v', 'not_configured')`,
        [randomUUID(), userId, confirmationId],
      ),
    );
    expect(code).toBe('23514');
  });

  it('does not let one person block another person\'s attempt id', async () => {
    const owner = await person();
    const intruder = await person();
    const sharedId = randomUUID();
    // The intruder claims day 1 under the owner's attempt id first; the owner's own save must still succeed.
    const intruderConfirmation = await confirmLevel(appDb, intruder, 'staff_accountant');
    const ownerConfirmation = await confirmLevel(appDb, owner, 'staff_accountant');
    await saveAttemptDay(appDb, intruder, intruderConfirmation, soundLog(sharedId, 1));
    await expect(saveAttemptDay(appDb, owner, ownerConfirmation, soundLog(sharedId, 1))).resolves.toBeUndefined();
    const { rows } = await admin!.query(`select user_id from public.levav28_attempts where attempt_id = $1 order by user_id`, [sharedId]);
    expect(rows.map((r) => r.user_id).sort()).toEqual([intruder, owner].sort());
  });

  it('refuses an attempt without a confirmation for this person and level', async () => {
    expect(await refusalCode(() => saveAttemptDay(appDb, userId, randomUUID(), soundLog(randomUUID(), 1)))).toBe('23503');
  });

  it('refuses a confirmation that belongs to another person', async () => {
    const other = await person();
    const otherConfirmation = await confirmLevel(appDb, other, 'staff_accountant');
    expect(await refusalCode(() => saveAttemptDay(appDb, userId, otherConfirmation, soundLog(randomUUID(), 1)))).toBe('23503');
  });

  it('refuses a confirmation for a different level', async () => {
    const otherLevel = await confirmLevel(appDb, userId, 'senior_accountant');
    expect(await refusalCode(() => saveAttemptDay(appDb, userId, otherLevel, soundLog(randomUUID(), 1)))).toBe('23503');
  });

  it('refuses an attempt written with no verified session (fails closed)', async () => {
    const code = await refusalCode(() =>
      appPool!.query(
        `insert into public.levav28_attempts (attempt_id, user_id, confirmation_id, mode, pack_id, level, day, event_id, option_id, kpi, outcome, dimensions, runner_version, follow_ups)
         values ($1, $2, $3, 'practice', 'accountant.staff.v1', 'staff_accountant', 4, 'x', 'x', 'k', 'sound', '{a}', 'v', 'not_configured')`,
        [randomUUID(), userId, confirmationId],
      ),
    );
    expect(code).toBe('42501');
  });

  it('refuses a session writing another person\'s attempt (row check)', async () => {
    const other = await person();
    const otherConfirmation = await confirmLevel(appDb, other, 'staff_accountant');
    const row = toAttemptRow(other, otherConfirmation, soundLog(randomUUID(), 1));
    const code = await refusalCode(() => withVerifiedUser(appDb, userId, (tx) => tx.insert(schema.levav28Attempts).values(row)));
    expect(code).toBe('42501');
  });

  it('refuses a session confirming a level for another person', async () => {
    const other = await person();
    const code = await refusalCode(() =>
      withVerifiedUser(appDb, userId, (tx) =>
        tx.insert(schema.levav28LevelConfirmations).values({ userId: other, level: 'staff_accountant' }),
      ),
    );
    expect(code).toBe('42501');
  });

  it('shows a session only its own attempts', async () => {
    const mine = await person();
    const theirs = await person();
    const mineConfirmation = await confirmLevel(appDb, mine, 'staff_accountant');
    const theirsConfirmation = await confirmLevel(appDb, theirs, 'staff_accountant');
    await saveAttemptDay(appDb, mine, mineConfirmation, soundLog(randomUUID(), 1));
    await saveAttemptDay(appDb, theirs, theirsConfirmation, soundLog(randomUUID(), 1));
    const seen = await withVerifiedUser(appDb, mine, (tx) => tx.select({ userId: schema.levav28Attempts.userId }).from(schema.levav28Attempts));
    expect(seen.length).toBeGreaterThan(0);
    expect(seen.every((r) => r.userId === mine)).toBe(true);
    const confirmations = await withVerifiedUser(appDb, mine, (tx) =>
      tx.select({ userId: schema.levav28LevelConfirmations.userId }).from(schema.levav28LevelConfirmations),
    );
    expect(confirmations.every((r) => r.userId === mine)).toBe(true);
  });

  it('sees no attempts at all when no session is set', async () => {
    const { rows } = await appPool!.query(`select count(*)::int as n from public.levav28_attempts`);
    expect(rows[0].n).toBe(0);
  });

  it('keeps level confirmations append-only for every role', async () => {
    expect(await refusalCode(() => appPool!.query(`update public.levav28_level_confirmations set level = 'stores_manager'`))).toBe('42501');
    expect(await refusalCode(() => appPool!.query(`delete from public.levav28_level_confirmations`))).toBe('42501');
    expect(await refusalCode(() => admin!.query(`update public.levav28_level_confirmations set level = 'stores_manager'`))).toBe('23514');
  });

  it('still removes a person\'s attempts when their account is deleted', async () => {
    const leaving = await person();
    await saveAttemptDay(appDb, leaving, await confirmLevel(appDb, leaving, 'staff_accountant'), soundLog(randomUUID(), 1));
    await admin!.query(`delete from public.users where id = $1`, [leaving]);
    const { rows } = await admin!.query(`select count(*)::int as n from public.levav28_attempts where user_id = $1`, [leaving]);
    expect(rows[0].n).toBe(0);
  });
});
