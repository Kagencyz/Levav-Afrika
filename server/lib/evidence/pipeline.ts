// WP-0202 / WP-0303. The event pipeline (Evidence Graph contract §8):
//
//   domain action ─▶ domain_events (outbox, same transaction)
//                 ─▶ processEvents(): the ONLY writer of evidence nodes
//                 ─▶ wri.recalculation.queued ─▶ immutable wri_snapshots
//
// Nothing here runs inside the request that produced the evidence: the
// request commits its outbox row and returns; draining happens after the
// response (waitUntil) or on the scheduled sweep.
import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../db/connection.js';
import { domainEvents, evidenceNodes, evidenceStatusHistory, talentEducation, talentExperience, wriSnapshots } from '../../../db/schema.js';
import { BARS_KEY, WRI_DIMENSIONS, STATUS_TRANSITIONS, type EvidenceStatus, type WriDimension } from '../wri/dimensions.js';
import { computeWri, type EngineEvidence } from '../wri/engine.js';
import { ACTIVE_WRI_MODEL, RUBRIC_REGISTRY, modelHash } from '../wri/model.js';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Runner = Tx | typeof db;

export const MAX_ATTEMPTS = 5;

/** An event that can never succeed (invalid payload, broken rule): parked at once, not retried. */
export class PermanentEventError extends Error {}
const isPermanent = (error: unknown) => error instanceof PermanentEventError || error instanceof z.ZodError;
export const RECALC_EVENT = 'wri.recalculation.queued';

// ───────── Producing side ─────────

export interface EmitInput {
  eventType: string;
  subjectUserId: string | null;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

/** Writes an event to the outbox. Call inside the producer's own transaction. */
export async function emitEvent(runner: Runner, input: EmitInput) {
  await runner
    .insert(domainEvents)
    .values({ ...input, payload: input.payload })
    .onConflictDoNothing({ target: domainEvents.idempotencyKey });
}

// ───────── Status transitions (contract §6) ─────────

export async function transitionNode(
  tx: Tx,
  input: { nodeId: string; to: EvidenceStatus; actorUserId: string | null; reason: string; note?: string | null; from?: readonly EvidenceStatus[] },
) {
  const [node] = await tx
    .select({ id: evidenceNodes.id, status: evidenceNodes.status, subjectUserId: evidenceNodes.subjectUserId, dims: evidenceNodes.eligibleDimensions })
    .from(evidenceNodes)
    .where(eq(evidenceNodes.id, input.nodeId))
    .for('update')
    .limit(1);
  if (!node) return null;
  if (input.from && !input.from.includes(node.status)) return null;
  if (!STATUS_TRANSITIONS[node.status].includes(input.to)) return null;
  await tx.update(evidenceNodes).set({ status: input.to, statusChangedAt: new Date() }).where(eq(evidenceNodes.id, node.id));
  await tx.insert(evidenceStatusHistory).values({
    nodeId: node.id,
    fromStatus: node.status,
    toStatus: input.to,
    actorUserId: input.actorUserId,
    reason: input.reason,
    note: input.note ?? null,
  });
  return node;
}

// ───────── Producers: event → evidence nodes ─────────

/** Records that still exist as a live claim (not withdrawn or superseded). */
const LIVE_STATUSES: EvidenceStatus[] = ['active', 'disputed', 'quarantined'];

const ratingSchema = z.object({ level: z.number().int().min(1).max(5), behaviour: z.string().trim().min(3).max(1000) });

const claimPayload = z.object({ sourceRef: z.string().min(1).max(200), occurredAt: z.string().datetime(), claim: z.record(z.unknown()), workContext: z.record(z.unknown()).default({}) });
const withdrawPayload = z.object({ sourceRef: z.string().min(1).max(200) });
const ratedPayload = z.object({
  sourceRef: z.string().min(1).max(200),
  occurredAt: z.string().datetime(),
  instrumentVersion: z.string().min(1).max(120),
  actorModel: z.string().max(120).nullable().default(null),
  actorUserId: z.string().uuid().nullable().default(null),
  actorRelationship: z.enum(['client', 'supervisor', 'employer', 'peer', 'system']),
  eligibleDimensions: z.array(z.enum(WRI_DIMENSIONS)).min(1),
  // `not_exercised` dimensions are simply absent (BARS §3).
  ratings: z.record(z.enum(WRI_DIMENSIONS), ratingSchema),
  workContext: z.record(z.unknown()).default({}),
  detail: z.record(z.unknown()).default({}),
});

interface ProducerResult {
  /** True when the subject's readiness inputs changed and WRI must be recomputed. */
  affectsWri: boolean;
}

type Producer = (tx: Tx, event: typeof domainEvents.$inferSelect) => Promise<ProducerResult>;

type ClaimLoader = (tx: Tx, sourceRef: string) => Promise<{ claim: Record<string, unknown>; savedAt: Date } | null>;

/** The claim as the profile row stands now: the row is the truth, whatever order events commit in. */
const experienceClaim: ClaimLoader = async (tx, sourceRef) => {
  const id = sourceRef.replace(/^talent_experience:/, '');
  const [row] = await tx
    .select({ title: talentExperience.title, organisationName: talentExperience.organisationName, startYear: talentExperience.startYear, endYear: talentExperience.endYear, isCurrent: talentExperience.isCurrent, description: talentExperience.description, archivedAt: talentExperience.archivedAt, updatedAt: talentExperience.updatedAt })
    .from(talentExperience)
    .where(eq(talentExperience.id, id))
    .limit(1);
  if (!row || row.archivedAt) return null;
  const { archivedAt: _a, updatedAt, ...claim } = row;
  // The time the content was saved, so the timestamp always matches what is recorded.
  return { claim, savedAt: updatedAt };
};

const educationClaim: ClaimLoader = async (tx, sourceRef) => {
  const id = sourceRef.replace(/^talent_education:/, '');
  const [row] = await tx
    .select({ institution: talentEducation.institution, qualification: talentEducation.qualification, fieldOfStudy: talentEducation.fieldOfStudy, startYear: talentEducation.startYear, endYear: talentEducation.endYear, archivedAt: talentEducation.archivedAt, updatedAt: talentEducation.updatedAt })
    .from(talentEducation)
    .where(eq(talentEducation.id, id))
    .limit(1);
  if (!row || row.archivedAt) return null;
  const { archivedAt: _a, updatedAt, ...claim } = row;
  // The time the content was saved, so the timestamp always matches what is recorded.
  return { claim, savedAt: updatedAt };
};

const stable = (value: unknown) => JSON.stringify(value, Object.keys((value ?? {}) as object).sort());

/** E0 claim from the person's own profile: recorded, never rated (contract §2, §5). */
function claimProducer(evidenceType: string, load: ClaimLoader): Producer {
  return async (tx, event) => {
    const p = claimPayload.parse(event.payload);
    // Removed since this event was written: the removal event withdraws it.
    const loaded = await load(tx, p.sourceRef);
    if (!loaded) return { affectsWri: false };
    const current = loaded.claim;
    // Every live record of this item: active, or held by a dispute or review.
    const live = await tx
      .select({ id: evidenceNodes.id })
      .from(evidenceNodes)
      .where(and(
        eq(evidenceNodes.subjectUserId, event.subjectUserId!),
        eq(evidenceNodes.sourceSystem, 'profile'),
        eq(evidenceNodes.sourceRef, p.sourceRef),
        inArray(evidenceNodes.status, LIVE_STATUSES),
      ))
      .orderBy(desc(evidenceNodes.recordedAt), desc(evidenceNodes.id));
    const previous = live[0];
    // Already recorded exactly as it stands: nothing new to record.
    const [latest] = previous
      ? await tx.select({ payload: evidenceNodes.payload }).from(evidenceNodes).where(eq(evidenceNodes.id, previous.id)).limit(1)
      : [];
    if (live.length === 1 && latest && stable(latest.payload) === stable(current)) return { affectsWri: false };
    const [node] = await tx
      .insert(evidenceNodes)
      .values({
        subjectUserId: event.subjectUserId!,
        level: 'E0',
        kind: 'observation',
        evidenceType,
        sourceSystem: 'profile',
        sourceRef: p.sourceRef,
        sourceEventId: event.id,
        actorUserId: event.subjectUserId,
        actorRelationship: 'self',
        occurredAt: loaded.savedAt,
        workContext: p.workContext,
        eligibleDimensions: [],
        payload: current,
        visibility: 'private',
        status: 'active',
        supersedesId: previous?.id ?? null,
        idempotencyKey: `node:${event.idempotencyKey}`,
      })
      .onConflictDoNothing({ target: evidenceNodes.idempotencyKey })
      .returning({ id: evidenceNodes.id });
    if (node) {
      await tx.insert(evidenceStatusHistory).values({ nodeId: node.id, fromStatus: null, toStatus: 'active', actorUserId: null, reason: 'ingested' });
      // An edited claim is an amendment: earlier records are superseded, never rewritten.
      for (const row of live) {
        const moved = await transitionNode(tx, { nodeId: row.id, to: 'superseded', actorUserId: null, reason: 'amended' });
        if (!moved) throw new Error(`could not supersede ${row.id}`);
      }
    }
    return { affectsWri: false };
  };
}

function withdrawProducer(): Producer {
  return async (tx, event) => {
    const p = withdrawPayload.parse(event.payload);
    const live = await tx
      .select({ id: evidenceNodes.id })
      .from(evidenceNodes)
      .where(and(
        eq(evidenceNodes.subjectUserId, event.subjectUserId!),
        eq(evidenceNodes.sourceSystem, 'profile'),
        eq(evidenceNodes.sourceRef, p.sourceRef),
        inArray(evidenceNodes.status, [...LIVE_STATUSES, 'pending']),
      ));
    for (const row of live) {
      const moved = await transitionNode(tx, { nodeId: row.id, to: 'withdrawn', actorUserId: event.subjectUserId, reason: 'removed_from_profile' });
      if (!moved) throw new Error(`could not withdraw ${row.id}`);
    }
    return { affectsWri: false };
  };
}

/** A rated piece of evidence (Levav 28 attempt, employer review, recommendation). */
function ratedProducer(evidenceType: string, level: 'E0' | 'E2' | 'E3', sourceSystem: string): Producer {
  return async (tx, event) => {
    const p = ratedPayload.parse(event.payload);
    const ratingDims = Object.keys(p.ratings) as WriDimension[];
    // A rater may not rate outside the instrument's declared dimensions.
    if (ratingDims.some((d) => !p.eligibleDimensions.includes(d))) throw new PermanentEventError('rating outside eligible dimensions');
    if (!p.actorModel && !p.actorUserId) throw new PermanentEventError('an evaluation needs a rater');
    if (p.actorUserId && p.actorUserId === event.subjectUserId) throw new PermanentEventError('a person cannot rate their own work');
    // The rubric for each dimension is set here from the registry, never taken from the event.
    const ratings = Object.fromEntries(ratingDims.map((d) => {
      const rubric = BARS_KEY[d];
      if (!RUBRIC_REGISTRY.has(rubric)) throw new PermanentEventError(`unknown rubric ${rubric}`);
      return [d, { ...p.ratings[d], rubric }];
    }));
    const [node] = await tx
      .insert(evidenceNodes)
      .values({
        subjectUserId: event.subjectUserId!,
        level,
        kind: 'evaluation',
        evidenceType,
        sourceSystem,
        sourceRef: p.sourceRef,
        sourceEventId: event.id,
        actorUserId: p.actorUserId,
        actorModel: p.actorModel,
        actorRelationship: p.actorRelationship,
        occurredAt: new Date(p.occurredAt),
        workContext: p.workContext,
        eligibleDimensions: p.eligibleDimensions,
        payload: { ratings, detail: p.detail },
        instrumentVersion: p.instrumentVersion,
        visibility: 'private',
        status: 'active',
        idempotencyKey: `node:${event.idempotencyKey}`,
      })
      .onConflictDoNothing({ target: evidenceNodes.idempotencyKey })
      .returning({ id: evidenceNodes.id });
    if (node) await tx.insert(evidenceStatusHistory).values({ nodeId: node.id, fromStatus: null, toStatus: 'active', actorUserId: null, reason: 'ingested' });
    return { affectsWri: Boolean(node) && ratingDims.length > 0 };
  };
}

/** A status change requested elsewhere (dispute, resolution) — recompute only. */
const statusChangedProducer: Producer = async () => ({ affectsWri: true });

export const PRODUCERS: Record<string, Producer> = {
  'profile.experience.saved': claimProducer('profile.experience_claim', experienceClaim),
  'profile.education.saved': claimProducer('profile.education_claim', educationClaim),
  'profile.experience.archived': withdrawProducer(),
  'profile.education.archived': withdrawProducer(),
  'levav28.attempt.completed': ratedProducer('levav28.scenario_attempt', 'E2', 'levav28'),
  'evidence.status.changed': statusChangedProducer,
};

// ───────── WRI recalculation (WP-0303) ─────────

async function loadEngineEvidence(runner: Runner, subjectUserId: string): Promise<EngineEvidence[]> {
  const rows = await runner
    .select({
      id: evidenceNodes.id,
      level: evidenceNodes.level,
      kind: evidenceNodes.kind,
      evidenceType: evidenceNodes.evidenceType,
      status: evidenceNodes.status,
      sourceRef: evidenceNodes.sourceRef,
      actorUserId: evidenceNodes.actorUserId,
      actorModel: evidenceNodes.actorModel,
      occurredAt: evidenceNodes.occurredAt,
      eligibleDimensions: evidenceNodes.eligibleDimensions,
      instrumentVersion: evidenceNodes.instrumentVersion,
      payload: evidenceNodes.payload,
    })
    .from(evidenceNodes)
    .where(eq(evidenceNodes.subjectUserId, subjectUserId));
  return rows.map((row) => {
    const ratings: EngineEvidence['ratings'] = {};
    const raw = (row.payload as { ratings?: Record<string, { level?: number; rubric?: string }> }).ratings ?? {};
    for (const [dim, value] of Object.entries(raw)) {
      if ((WRI_DIMENSIONS as readonly string[]).includes(dim) && value && Number.isInteger(value.level) && value.level! >= 1 && value.level! <= 5
        && value.rubric && RUBRIC_REGISTRY.has(value.rubric)) {
        ratings[dim as WriDimension] = { level: value.level as 1 | 2 | 3 | 4 | 5, rubric: value.rubric };
      }
    }
    const { payload: _payload, ...rest } = row;
    return { ...rest, ratings };
  });
}

export async function recalculate(tx: Tx, subjectUserId: string, triggerEventId: string, asOf: Date) {
  const evidence = await loadEngineEvidence(tx, subjectUserId);
  const result = computeWri(evidence, ACTIVE_WRI_MODEL, asOf);
  const { start, end } = result.outputs.evidenceWindow;
  const [snapshot] = await tx
    .insert(wriSnapshots)
    .values({
      subjectUserId,
      modelVersion: ACTIVE_WRI_MODEL.version,
      coefficientsHash: modelHash(ACTIVE_WRI_MODEL),
      triggerEventId,
      evidenceWindowStart: start ? new Date(start) : null,
      evidenceWindowEnd: end ? new Date(end) : null,
      outputs: result.outputs,
      contributions: result.contributions,
      excluded: result.excluded,
      rubricVersions: result.rubricVersions,
      computedAt: asOf,
    })
    .returning({ id: wriSnapshots.id });
  // WP-0303: model version and measured count, never values. Distributions are
  // computed by SQL over wri_snapshots when needed, not kept in logs.
  console.log(JSON.stringify({ msg: 'wri.snapshot.created', modelVersion: ACTIVE_WRI_MODEL.version, measured: result.outputs.overall.measured }));
  return snapshot;
}

// ───────── The consumer ─────────

async function handle(tx: Tx, event: typeof domainEvents.$inferSelect, now: Date) {
  // One person's evidence is processed one event at a time (contract §8.3).
  if (event.subjectUserId) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`evidence:${event.subjectUserId}`}))`);
  if (event.eventType === RECALC_EVENT) {
    if (!event.subjectUserId) return;
    // Debounce: a newer pending recalculation for the same person supersedes this one.
    const [newer] = await tx
      .select({ id: domainEvents.id })
      .from(domainEvents)
      .where(and(
        eq(domainEvents.eventType, RECALC_EVENT),
        eq(domainEvents.subjectUserId, event.subjectUserId),
        eq(domainEvents.status, 'pending'),
        // Compared in SQL: a JS Date would truncate microseconds and match itself.
        sql`${domainEvents.createdAt} > (SELECT de.created_at FROM domain_events de WHERE de.id = ${event.id})`,
      ))
      .limit(1);
    if (!newer) await recalculate(tx, event.subjectUserId, event.id, now);
    return;
  }
  const producer = PRODUCERS[event.eventType];
  if (!producer) throw new PermanentEventError(`no producer for ${event.eventType}`);
  const { affectsWri } = await producer(tx, event);
  if (affectsWri && event.subjectUserId) {
    await emitEvent(tx, {
      eventType: RECALC_EVENT,
      subjectUserId: event.subjectUserId,
      payload: { cause: event.id },
      idempotencyKey: `wri.recalc:${event.id}`,
    });
  }
}

/**
 * Processes up to `limit` pending events, oldest first, one transaction per
 * event. A failing event is retried, then parked: never half-applied.
 */
export async function processEvents(limit = 50, now: () => Date = () => new Date(), options: { subjectUserId?: string } = {}) {
  let processed = 0;
  let failed = 0;
  // An event that fails waits for the next run rather than retrying at once.
  const failedThisRun: string[] = [];
  for (let i = 0; i < limit; i += 1) {
    const outcome = await db.transaction(async (tx) => {
      const [event] = await tx
        .select()
        .from(domainEvents)
        .where(and(
          eq(domainEvents.status, 'pending'),
          failedThisRun.length ? notInArray(domainEvents.id, failedThisRun) : undefined,
          options.subjectUserId ? eq(domainEvents.subjectUserId, options.subjectUserId) : undefined,
          // Per-subject order: never take an event while an older one for the same person is pending.
          sql`NOT EXISTS (
            SELECT 1 FROM domain_events older
            WHERE older.status = 'pending'
              AND older.subject_user_id = ${domainEvents.subjectUserId}
              AND (older.created_at, older.id) < (${domainEvents.createdAt}, ${domainEvents.id})
          )`,
        ))
        .orderBy(asc(domainEvents.createdAt), asc(domainEvents.id))
        .for('update', { skipLocked: true })
        .limit(1);
      if (!event) return 'empty' as const;
      try {
        await tx.transaction(async (inner) => handle(inner, event, now()));
        await tx.update(domainEvents).set({ status: 'processed', processedAt: now(), attempts: event.attempts + 1 }).where(eq(domainEvents.id, event.id));
        return 'ok' as const;
      } catch (error) {
        const attempts = event.attempts + 1;
        await tx
          .update(domainEvents)
          .set({
            attempts,
            lastError: String((error as Error)?.message ?? error).slice(0, 1000),
            // Retrying cannot fix a permanent error, and a pending event holds up the person's later evidence.
            status: isPermanent(error) || attempts >= MAX_ATTEMPTS ? 'parked' : 'pending',
          })
          .where(eq(domainEvents.id, event.id));
        failedThisRun.push(event.id);
        return 'failed' as const;
      }
    });
    if (outcome === 'empty') break;
    if (outcome === 'ok') processed += 1;
    else failed += 1;
  }
  if (processed || failed) {
    const [health] = await pipelineHealth();
    console.log(JSON.stringify({ msg: 'evidence.pipeline.drained', processed, failed, ...health }));
  }
  return { processed, failed };
}

/** Lag, backlog and dead letters (OBS-002). */
export async function pipelineHealth() {
  return db
    .select({
      pending: sql<number>`count(*) FILTER (WHERE ${domainEvents.status} = 'pending')::int`,
      parked: sql<number>`count(*) FILTER (WHERE ${domainEvents.status} = 'parked')::int`,
      oldestPendingSeconds: sql<number | null>`extract(epoch FROM now() - min(${domainEvents.createdAt}) FILTER (WHERE ${domainEvents.status} = 'pending'))::int`,
    })
    .from(domainEvents);
}

/** The member's latest snapshot, if any. */
export async function latestSnapshot(subjectUserId: string) {
  const [row] = await db
    .select()
    .from(wriSnapshots)
    .where(eq(wriSnapshots.subjectUserId, subjectUserId))
    .orderBy(desc(wriSnapshots.computedAt), desc(wriSnapshots.id))
    .limit(1);
  return row ?? null;
}

export async function pendingFor(subjectUserId: string) {
  const rows = await db
    .select({ id: domainEvents.id })
    .from(domainEvents)
    .where(and(eq(domainEvents.subjectUserId, subjectUserId), inArray(domainEvents.status, ['pending'])))
    .limit(1);
  return rows.length > 0;
}
