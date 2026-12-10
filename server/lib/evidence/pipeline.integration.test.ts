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

  it('parks an invalid event at once without writing anything', async () => {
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
    await processEvents(100);
    const { rows: [event] } = await admin!.query(`select status, attempts, last_error from public.domain_events where idempotency_key = 'bad-event-1'`);
    // Retrying cannot fix it, and a pending event would hold up the person's later evidence.
    expect(event).toMatchObject({ status: 'parked', attempts: 1 });
    expect(MAX_ATTEMPTS).toBeGreaterThan(1);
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
  it('records each rated dimension with its rubric from the registry, and the snapshot lists them', async () => {
    const { rows: [node] } = await admin!.query(
      `select payload->'ratings'->'communication'->>'rubric' as rubric, instrument_version from public.evidence_nodes
       where source_ref = $1`, [`attempt-${people.ruth!.userId}-1`],
    );
    expect(node).toMatchObject({ rubric: 'bars.d5.v1', instrument_version: 'levav28.scenario.test.v1+bars.v1' });
    const { rows: [snap] } = await admin!.query(
      `select rubric_versions from public.wri_snapshots where subject_user_id = $1 order by computed_at desc limit 1`, [people.ruth!.userId],
    );
    expect(snap.rubric_versions).toEqual(expect.arrayContaining(['bars.d1.v1', 'bars.d5.v1']));
  });

  it('rejects a person rating their own work', async () => {
    await emitEvent(db, {
      eventType: 'levav28.attempt.completed',
      subjectUserId: people.other!.userId,
      payload: {
        sourceRef: 'self-1', occurredAt: new Date().toISOString(), instrumentVersion: 'x', actorModel: null, actorUserId: people.other!.userId,
        actorRelationship: 'peer', eligibleDimensions: ['communication'], ratings: { communication: { level: 5, behaviour: 'I rated myself highly.' } },
      },
      idempotencyKey: 'self-rating-1',
    });
    await processEvents(100);
    const { rows: [event] } = await admin!.query(`select status, last_error from public.domain_events where idempotency_key = 'self-rating-1'`);
    expect(event.status).toBe('parked');
    expect(event.last_error).toMatch(/own work/);
  });

  it('keeps exactly one live record per profile item, carrying the latest claim, under concurrent drains', async () => {
    await createPerson('racer');
    await admin!.query(`insert into public.talents (user_id, name, headline, province, skills) values ($1, 'Racer', 'Clerk', 'Lusaka', '[]')`, [people.racer!.userId]);
    for (let trial = 0; trial < 8; trial += 1) {
      const saved = await asTalent(people.racer!).saveExperience({ title: `T${trial}-v0`, organisationName: 'Org', startYear: 2020, isCurrent: true });
      await asTalent(people.racer!).saveExperience({ id: saved!.id, title: `T${trial}-v1`, organisationName: 'Org', startYear: 2020, isCurrent: true });
      await asTalent(people.racer!).saveExperience({ id: saved!.id, title: `T${trial}-v2`, organisationName: 'Org', startYear: 2020, isCurrent: true });
      await Promise.all([processEvents(1), processEvents(1), processEvents(1), processEvents(1)]);
      await drain();
      const { rows } = await admin!.query(
        `select payload->>'title' as title from public.evidence_nodes where source_ref = $1 and status = 'active'`,
        [`talent_experience:${saved!.id}`],
      );
      expect(rows.map((r) => r.title), `trial ${trial}`).toEqual([`T${trial}-v2`]);
    }
  });

  it('supersedes and withdraws records held by a dispute, and never revives a removed item', async () => {
    const saved = await asTalent(people.ruth!).saveEducation({ institution: 'UNZA', qualification: 'BAcc' });
    await drain();
    // Self-declared claims cannot be disputed by the member; they edit them instead.
    const claim = (await asWri(people.ruth!).myEvidence()).find((e) => e.evidenceType === 'profile.education_claim' && e.status === 'active')!;
    await expect(asWri(people.ruth!).disputeEvidence({ nodeId: claim.id, category: 'other', note: 'Trying to dispute my own claim.' }))
      .rejects.toMatchObject({ code: 'CONFLICT', message: 'NOT_DISPUTABLE' });
    // A record under dispute through another path is still covered by edits and removal.
    await admin!.query(`update public.evidence_nodes set status = 'disputed' where id = $1`, [claim.id]);
    await asTalent(people.ruth!).saveEducation({ id: saved!.id, institution: 'UNZA', qualification: 'BAcc (Hons)' });
    await drain();
    await asTalent(people.ruth!).archiveEducation({ id: saved!.id });
    await drain();
    const { rows } = await admin!.query(`select status from public.evidence_nodes where source_ref = $1 order by recorded_at`, [`talent_education:${saved!.id}`]);
    expect(rows.map((r) => r.status)).toEqual(['superseded', 'withdrawn']);
    await expect(asWri(people.admin!).adminResolveDispute({ nodeId: claim.id, outcome: 'active', note: 'Trying to revive.' }))
      .rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('lets admins resolve only evidence that is under dispute', async () => {
    await attempt(people.other!, 1, { communication: { level: 3, behaviour: 'Answered the client clearly.' } });
    await drain();
    const node = (await asWri(people.other!).myEvidence())[0]!;
    await expect(asWri(people.admin!).adminResolveDispute({ nodeId: node.id, outcome: 'withdrawn', note: 'No dispute exists.' }))
      .rejects.toMatchObject({ code: 'CONFLICT' });
    const { rows } = await admin!.query(`select reason from public.evidence_status_history where node_id = $1`, [node.id]);
    expect(rows.map((r) => r.reason)).toEqual(['ingested']);
  });

  it('limits disputes per day, counted in the database', async () => {
    const { rows: [node] } = await admin!.query(`select id from public.evidence_nodes where subject_user_id = $1 and level = 'E2' and status = 'active' limit 1`, [people.other!.userId]);
    for (let i = 0; i < 10; i += 1) {
      await admin!.query(
        `insert into public.evidence_status_history (node_id, from_status, to_status, actor_user_id, reason) values ($1, 'active', 'disputed', $2, 'disputed:other')`,
        [node.id, people.other!.userId],
      );
    }
    await expect(asWri(people.other!).disputeEvidence({ nodeId: node.id, category: 'other', note: 'One dispute too many today.' }))
      .rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'DISPUTE_LIMIT' });
  });

  it('enforces the lifecycle and append-only rule in the database, for every role', async () => {
    const { rows: [withdrawn] } = await admin!.query(`select id from public.evidence_nodes where status = 'withdrawn' limit 1`);
    await expect(app!.query(`update public.evidence_nodes set status = 'active' where id = $1`, [withdrawn.id])).rejects.toThrow(/illegal evidence status transition/);
    const { rows: [superseded] } = await admin!.query(`select id from public.evidence_nodes where status = 'superseded' limit 1`);
    await expect(app!.query(`update public.evidence_nodes set status = 'active' where id = $1`, [superseded.id])).rejects.toThrow(/illegal evidence status transition/);
    // Even the database owner cannot rewrite what was recorded.
    await expect(admin!.query(`update public.evidence_nodes set payload = '{}' where id = $1`, [withdrawn.id])).rejects.toThrow(/append-only/);
  });

  it('reports pipeline health to admins only', async () => {
    await expect(asWri(people.ruth!).adminPipelineHealth()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    const health = await asWri(people.admin!).adminPipelineHealth();
    expect(health).toMatchObject({ pending: expect.any(Number), parked: expect.any(Number) });
    expect(health!.parked).toBeGreaterThanOrEqual(2);
  });
  it('records the profile as it stands, even when events commit out of order', async () => {
    const saved = await asTalent(people.ruth!).saveExperience({ title: 'G-final', organisationName: 'Org', startYear: 2021, isCurrent: true });
    // A stale event from a transaction that started earlier but committed later.
    await emitEvent(db, {
      eventType: 'profile.experience.saved',
      subjectUserId: people.ruth!.userId,
      payload: { sourceRef: `talent_experience:${saved!.id}`, occurredAt: new Date(Date.now() - 1000).toISOString(), claim: { title: 'G-stale' } },
      idempotencyKey: `stale-${saved!.id}`,
    });
    await drain();
    const { rows } = await admin!.query(
      `select payload->>'title' as title from public.evidence_nodes where source_ref = $1 and status = 'active'`, [`talent_experience:${saved!.id}`],
    );
    expect(rows.map((r) => r.title)).toEqual(['G-final']);
    // The timestamp belongs to the content recorded, not to whichever event arrived.
    const { rows: [times] } = await admin!.query(
      `select n.occurred_at = e.updated_at as matches from public.evidence_nodes n
       join public.talent_experience e on n.source_ref = 'talent_experience:' || e.id
       where e.id = $1 and n.status = 'active'`, [saved!.id],
    );
    expect(times.matches).toBe(true);
  });

  it('lets a member dispute what someone else recorded about them, including a recommendation', async () => {
    const { rows: [evt] } = await admin!.query(
      `insert into public.domain_events (event_type, payload, idempotency_key, status) values ('test', '{}', 'rec-seed-1', 'processed') returning id`,
    );
    const { rows: [rec] } = await admin!.query(
      `insert into public.evidence_nodes (subject_user_id, level, kind, evidence_type, source_system, source_ref, source_event_id, actor_user_id,
         actor_relationship, occurred_at, payload, instrument_version, eligible_dimensions, idempotency_key)
       values ($1, 'E0', 'evaluation', 'recommendation.colleague', 'recommendation', 'rec-1', $2, $3, 'peer', now(),
         '{"ratings":{"communication":{"level":2,"behaviour":"Rarely replied.","rubric":"bars.d5.v1"}}}', 'recommendation.v1', array['communication'], 'rec-node-1')
       returning id`,
      [people.ruth!.userId, evt.id, people.other!.userId],
    );
    await expect(asWri(people.ruth!).disputeEvidence({ nodeId: rec.id, category: 'unfair_characterisation', note: 'This colleague never worked on my team.' }))
      .resolves.toMatchObject({ status: 'disputed' });
  });

  it('logs snapshots without readiness values', async () => {
    const lines: string[] = [];
    const spy = vi.spyOn(console, 'log').mockImplementation((line: unknown) => { lines.push(String(line)); });
    await attempt(people.ruth!, 9, { problem_solving: { level: 3, behaviour: 'Traced the variance to a duplicated invoice.' } });
    await drain();
    spy.mockRestore();
    const snapshotLines = lines.filter((l) => l.includes('wri.snapshot.created'));
    expect(snapshotLines.length).toBeGreaterThan(0);
    for (const line of snapshotLines) expect(line).not.toMatch(/estimate|confidence|snapshotId/i);
  });
});
