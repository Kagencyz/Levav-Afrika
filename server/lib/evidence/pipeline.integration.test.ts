/**
 * Evidence Graph + WRI pipeline against a real, fully migrated Postgres as the
 * restricted `levav_app` role (Sprint 2 and Sprint 3 exit gates).
 * Runs only under scripts/jobs-db-test.sh.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';

const appUrl = process.env.JOBS_IT_DATABASE_URL;
const adminUrl = process.env.JOBS_IT_ADMIN_URL;
const enabled = Boolean(appUrl && adminUrl);

vi.mock('../../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});
// Draining is driven explicitly in these tests.
vi.mock('./drain.js', () => ({ scheduleDrain: () => Promise.resolve() }));

import { emitEvent, processEvents, MAX_ATTEMPTS } from './pipeline.js';
import { db } from '../../../db/connection.js';
import { talentRouter } from '../../routes/talent.js';
import { wriRouter } from '../../routes/wri.js';

type Access = 'standard' | 'admin';
interface Person { userId: string; email: string; accessLevel: Access }
const admin = enabled ? new Pool({ connectionString: adminUrl }) : null;
const app = enabled ? new Pool({ connectionString: appUrl }) : null;
const people: Record<string, Person> = {};

async function createPerson(key: string, accessLevel: Access = 'standard') {
  const email = `${key}-${crypto.randomUUID().slice(0, 8)}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`, [email, JSON.stringify({ name: key })]);
  if (accessLevel === 'admin') await admin!.query(`update public.users set access_level = 'admin' where id = $1`, [rows[0]!.id]);
  people[key] = { userId: rows[0]!.id, email, accessLevel };
  return people[key]!;
}
const asTalent = (p: Person) => talentRouter.createCaller({ user: p, session: {} });
const asWri = (p: Person | null) => wriRouter.createCaller({ user: p, session: {} });
const drain = async () => { for (let i = 0; i < 10; i += 1) { const r = await processEvents(100); if (!r.processed && !r.failed) break; } };

function attempt(subject: Person, n: number, ratings: Record<string, { level: number; behaviour: string }>, daysAgo = 5) {
  return emitEvent(db, {
    eventType: 'levav28.attempt.completed',
    subjectUserId: subject.userId,
    payload: {
      sourceRef: `attempt-${subject.userId}-${n}`,
      occurredAt: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
      instrumentVersion: 'levav28.scenario.test.v1+bars.v1',
      actorModel: 'test-rater',
      actorRelationship: 'system',
      eligibleDimensions: Object.keys(ratings),
      ratings,
    },
    idempotencyKey: `levav28.attempt.completed:${subject.userId}:${n}`,
  });
}

describe.runIf(enabled)('evidence pipeline and WRI', () => {
  beforeAll(async () => {
    await createPerson('admin', 'admin');
    await createPerson('ruth');
    await createPerson('other');
    await admin!.query(
      `insert into public.talents (user_id, name, headline, province, skills) values ($1, 'Ruth', 'Accountant', 'Lusaka', '[]')`,
      [people.ruth!.userId],
    );
  });
  afterAll(async () => { await admin?.end(); await app?.end(); });

  it('records profile claims as self-declared evidence; edits supersede and removal withdraws, never deletes', async () => {
    const saved = await asTalent(people.ruth!).saveExperience({ title: 'Accounts clerk', organisationName: 'Zambeef', startYear: 2019, isCurrent: true });
    await drain();
    await asTalent(people.ruth!).saveExperience({ id: saved!.id, title: 'Senior accounts clerk', organisationName: 'Zambeef', startYear: 2019, isCurrent: true });
    await drain();
    await asTalent(people.ruth!).archiveExperience({ id: saved!.id });
    await drain();
    const { rows } = await admin!.query(
      `select level, kind, eligible_dimensions, status, payload->>'title' as title, supersedes_id from public.evidence_nodes
       where source_ref = $1 order by recorded_at`, [`talent_experience:${saved!.id}`],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ level: 'E0', kind: 'observation', eligible_dimensions: [], status: 'superseded', title: 'Accounts clerk' });
    expect(rows[1]).toMatchObject({ status: 'withdrawn', title: 'Senior accounts clerk' });
    const { rows: history } = await admin!.query(
      `select h.from_status, h.to_status, h.reason from public.evidence_status_history h join public.evidence_nodes n on n.id = h.node_id
       where n.source_ref = $1 order by h.created_at`, [`talent_experience:${saved!.id}`],
    );
    expect(history.map((h) => `${h.from_status ?? '-'}>${h.to_status}:${h.reason}`)).toEqual([
      '->active:ingested', '->active:ingested', 'active>superseded:amended', 'active>withdrawn:removed_from_profile',
    ]);
    // Self-declared claims never produce a WRI.
    expect((await asWri(people.ruth!).mine()).wri).toBeNull();
  });

  it('turns a rated attempt into evidence and an immutable snapshot that shows bands only', async () => {
    await attempt(people.ruth!, 1, {
      critical_thinking: { level: 3, behaviour: 'Flagged that the supplier total did not match the ledger and checked both sources.' },
      communication: { level: 4, behaviour: 'Wrote a two-line summary for the finance manager with the figure and the next step.' },
    });
    await drain();
    const mine = await asWri(people.ruth!).mine();
    expect(mine.updating).toBe(false);
    expect(mine.wri?.overall).toMatchObject({ measured: 2, total: 10, confidenceBand: 'provisional' });
    const comm = mine.wri?.dimensions.find((d) => d.key === 'communication');
    expect(comm).toMatchObject({ measured: true, band: 'strong', evidenceCount: 1 });
    expect(mine.wri?.dimensions.find((d) => d.key === 'leadership_readiness')).toMatchObject({ measured: false, band: null, confidenceBand: 'none' });
    // No internal numbers leave the server.
    const body = JSON.stringify(mine);
    expect(body).not.toMatch(/"estimate"|"confidence":|"weight"/);
    // Another person sees nothing of Ruth's.
    expect((await asWri(people.other!).mine()).wri).toBeNull();
    expect(await asWri(people.other!).myEvidence()).toHaveLength(0);
    await expect(asWri(null).mine()).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('is idempotent: replaying an event creates nothing new', async () => {
    const before = await admin!.query(`select count(*)::int as n from public.evidence_nodes where subject_user_id = $1`, [people.ruth!.userId]);
    await attempt(people.ruth!, 1, { critical_thinking: { level: 3, behaviour: 'Same attempt replayed by the producer.' } });
    await drain();
    const after = await admin!.query(`select count(*)::int as n from public.evidence_nodes where subject_user_id = $1`, [people.ruth!.userId]);
    expect(after.rows[0].n).toBe(before.rows[0].n);
  });

  it('parks an invalid event after retries without writing anything', async () => {
    await emitEvent(db, {
      eventType: 'levav28.attempt.completed',
      subjectUserId: people.ruth!.userId,
      payload: {
        sourceRef: 'bad-1', occurredAt: new Date().toISOString(), instrumentVersion: 'x', actorModel: 'test-rater', actorRelationship: 'system',
        eligibleDimensions: ['communication'],
        ratings: { leadership_readiness: { level: 5, behaviour: 'Rated outside the declared ceiling.' } },
      },
      idempotencyKey: 'bad-event-1',
    });
    for (let i = 0; i < MAX_ATTEMPTS + 1; i += 1) await processEvents(100);
    const { rows: [event] } = await admin!.query(`select status, attempts, last_error from public.domain_events where idempotency_key = 'bad-event-1'`);
    expect(event).toMatchObject({ status: 'parked', attempts: MAX_ATTEMPTS });
    expect(event.last_error).toMatch(/outside eligible/);
    const { rows } = await admin!.query(`select 1 from public.evidence_nodes where source_ref = 'bad-1'`);
    expect(rows).toHaveLength(0);
  });

  it('excludes disputed evidence from the next snapshot and restores it when resolved', async () => {
    await attempt(people.ruth!, 2, { communication: { level: 1, behaviour: 'Did not reply to the manager before the deadline.' } }, 3);
    await drain();
    expect((await asWri(people.ruth!).mine()).wri?.dimensions.find((d) => d.key === 'communication')?.evidenceCount).toBe(2);

    const evidence = await asWri(people.ruth!).myEvidence();
    const weak = evidence.find((e) => 'rated' in e && e.rated?.some((r) => r.behaviour.startsWith('Did not reply')))!;
    await expect(asWri(people.other!).disputeEvidence({ nodeId: weak.id, category: 'wrong_person', note: 'This is not my evidence at all.' }))
      .rejects.toMatchObject({ code: 'NOT_FOUND' });
    await asWri(people.ruth!).disputeEvidence({ nodeId: weak.id, category: 'inaccurate_detail', note: 'The deadline was moved and I did reply in time.' });
    await drain();
    expect((await asWri(people.ruth!).mine()).wri?.dimensions.find((d) => d.key === 'communication')?.evidenceCount).toBe(1);

    await expect(asWri(people.ruth!).adminResolveDispute({ nodeId: weak.id, outcome: 'active', note: 'Checked.' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect((await asWri(people.admin!).adminDisputes()).map((d) => d.id)).toContain(weak.id);
    await asWri(people.admin!).adminResolveDispute({ nodeId: weak.id, outcome: 'withdrawn', note: 'The rating was based on the old deadline.' });
    await drain();
    expect((await asWri(people.ruth!).mine()).wri?.dimensions.find((d) => d.key === 'communication')?.evidenceCount).toBe(1);
    // The original record and its whole history are still there.
    const { rows } = await admin!.query(`select to_status from public.evidence_status_history where node_id = $1 order by created_at`, [weak.id]);
    expect(rows.map((r) => r.to_status)).toEqual(['active', 'disputed', 'withdrawn']);
  });

  it('never rewrites a snapshot: each recalculation adds one', async () => {
    const { rows } = await admin!.query(
      `select model_version, coefficients_hash, outputs->'overall'->>'measured' as measured from public.wri_snapshots where subject_user_id = $1 order by computed_at`,
      [people.ruth!.userId],
    );
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(new Set(rows.map((r) => r.model_version))).toEqual(new Set(['wri.model.v1']));
  });

  it('gives the application role no way to rewrite evidence or snapshots', async () => {
    const { rows: [node] } = await admin!.query(`select id from public.evidence_nodes where subject_user_id = $1 limit 1`, [people.ruth!.userId]);
    for (const statement of [
      `update public.evidence_nodes set payload = '{}' where id = '${node.id}'`,
      `update public.evidence_nodes set level = 'E4' where id = '${node.id}'`,
      `update public.evidence_nodes set eligible_dimensions = array['leadership_readiness'] where id = '${node.id}'`,
      `delete from public.evidence_nodes where id = '${node.id}'`,
      `update public.wri_snapshots set outputs = '{}'`,
      `delete from public.wri_snapshots`,
      `delete from public.evidence_status_history`,
      `update public.evidence_status_history set reason = 'x'`,
      `delete from public.domain_events`,
    ]) {
      await expect(app!.query(statement), statement).rejects.toThrow(/permission denied/);
    }
    // The one change it may make: status and visibility.
    await expect(app!.query(`update public.evidence_nodes set visibility = 'private' where id = $1`, [node.id])).resolves.toBeTruthy();
  });

  it('rejects an evaluation without a rubric version at the database', async () => {
    const { rows: [evt] } = await admin!.query(
      `insert into public.domain_events (event_type, payload, idempotency_key, status) values ('test', '{}', 'test-check-1', 'processed') returning id`,
    );
    await expect(app!.query(
      `insert into public.evidence_nodes (subject_user_id, level, kind, evidence_type, source_system, source_ref, source_event_id, actor_relationship, occurred_at, payload, idempotency_key, actor_model)
       values ($1, 'E2', 'evaluation', 'levav28.scenario_attempt', 'levav28', 'x', $2, 'system', now(), '{}', 'check-1', 'm')`,
      [people.ruth!.userId, evt.id],
    )).rejects.toThrow(/evidence_evaluation_instrument/);
    await expect(app!.query(
      `insert into public.evidence_nodes (subject_user_id, level, kind, evidence_type, source_system, source_ref, source_event_id, actor_relationship, occurred_at, payload, idempotency_key, eligible_dimensions)
       values ($1, 'E0', 'observation', 'profile.experience_claim', 'profile', 'x', $2, 'self', now(), '{}', 'check-2', array['charisma'])`,
      [people.ruth!.userId, evt.id],
    )).rejects.toThrow(/evidence_dimensions_valid/);
  });
});
