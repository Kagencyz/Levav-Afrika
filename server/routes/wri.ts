// WP-0303/0305: the member's own WRI and evidence (PDR-0023 §5: only the
// person sees it in this release). Responses carry bands and counts only;
// internal estimates, numeric confidence and weights never leave the server
// (SEC-011, API-008).
import { TRPCError } from '@trpc/server';
import { and, count, desc, eq, gte, like } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { evidenceNodes, evidenceStatusHistory, users } from '../../db/schema.js';
import { adminProcedure, authedProcedure, router } from '../trpc.js';
import { DISPUTE_CATEGORIES, WRI_DIMENSIONS, type WriDimension } from '../lib/wri/dimensions.js';
import type { WriOutputs } from '../lib/wri/engine.js';
import { emitEvent, latestSnapshot, pendingFor, pipelineHealth, transitionNode } from '../lib/evidence/pipeline.js';

/** Disputes a member may file in 24 hours (SEC-008). Stored, so it holds across instances. */
export const DISPUTES_PER_DAY = 10;
import { scheduleDrain } from '../lib/evidence/drain.js';

/** The only shape of a WRI that leaves the server. */
export function publicWri(outputs: WriOutputs) {
  return {
    provisional: outputs.provisional,
    modelVersion: outputs.modelVersion,
    overall: {
      band: outputs.overall.band,
      confidenceBand: outputs.overall.confidenceBand,
      measured: outputs.overall.measured,
      total: outputs.overall.total,
    },
    dimensions: WRI_DIMENSIONS.map((key) => {
      const d = outputs.dimensions[key];
      return {
        key,
        measured: d.measured,
        band: d.band,
        confidenceBand: d.confidenceBand,
        evidenceCount: d.contributions,
        levels: d.levels,
        notMeasuredReason: d.notMeasuredReason,
      };
    }),
    coverage: { levels: outputs.coverage.levels },
  };
}

function summarise(row: { evidenceType: string; kind: string; payload: unknown }) {
  const payload = (row.payload ?? {}) as Record<string, unknown>;
  if (row.kind === 'observation') return { claim: payload };
  // Evaluations: which dimensions were rated and the behaviour each rating cites.
  // The person sees what they did and where it counted; never the rubric or a number.
  const ratings = (payload.ratings ?? {}) as Record<string, { behaviour?: string }>;
  return {
    rated: Object.entries(ratings)
      .filter(([dim]) => (WRI_DIMENSIONS as readonly string[]).includes(dim))
      .map(([dim, value]) => ({ dimension: dim as WriDimension, behaviour: value?.behaviour ?? '' })),
  };
}

export const wriRouter = router({
  mine: authedProcedure.query(async ({ ctx }) => {
    const [snapshot, updating] = await Promise.all([latestSnapshot(ctx.user.userId), pendingFor(ctx.user.userId)]);
    // Only this member's own pending work, never everyone's.
    if (updating) scheduleDrain(ctx.user.userId);
    return {
      updating,
      computedAt: snapshot?.computedAt ?? null,
      wri: snapshot ? publicWri(snapshot.outputs as WriOutputs) : null,
    };
  }),

  myEvidence: authedProcedure.query(async ({ ctx }) => {
    const rows = await db
      .select({
        id: evidenceNodes.id,
        level: evidenceNodes.level,
        kind: evidenceNodes.kind,
        evidenceType: evidenceNodes.evidenceType,
        sourceSystem: evidenceNodes.sourceSystem,
        actorRelationship: evidenceNodes.actorRelationship,
        occurredAt: evidenceNodes.occurredAt,
        recordedAt: evidenceNodes.recordedAt,
        eligibleDimensions: evidenceNodes.eligibleDimensions,
        status: evidenceNodes.status,
        visibility: evidenceNodes.visibility,
        payload: evidenceNodes.payload,
      })
      .from(evidenceNodes)
      .where(eq(evidenceNodes.subjectUserId, ctx.user.userId))
      .orderBy(desc(evidenceNodes.occurredAt), desc(evidenceNodes.recordedAt));
    return rows.map(({ payload, ...row }) => ({ ...row, ...summarise({ ...row, payload }) }));
  }),

  disputeEvidence: authedProcedure
    .input(z.object({
      nodeId: z.string().uuid(),
      category: z.enum(DISPUTE_CATEGORIES),
      note: z.string().trim().min(10).max(1000),
    }))
    .mutation(async ({ ctx, input }) => {
      const [recent] = await db
        .select({ total: count() })
        .from(evidenceStatusHistory)
        .where(and(
          eq(evidenceStatusHistory.actorUserId, ctx.user.userId),
          like(evidenceStatusHistory.reason, 'disputed:%'),
          gte(evidenceStatusHistory.createdAt, new Date(Date.now() - 86_400_000)),
        ));
      if (Number(recent?.total ?? 0) >= DISPUTES_PER_DAY) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'DISPUTE_LIMIT' });
      const result = await db.transaction(async (tx) => {
        const [own] = await tx
          .select({ id: evidenceNodes.id, actorRelationship: evidenceNodes.actorRelationship })
          .from(evidenceNodes)
          .where(and(eq(evidenceNodes.id, input.nodeId), eq(evidenceNodes.subjectUserId, ctx.user.userId)))
          .limit(1);
        if (!own) throw new TRPCError({ code: 'NOT_FOUND' });
        // Your own claims are corrected by editing them. Anything someone else
        // recorded about you, including a recommendation, can be disputed.
        if (own.actorRelationship === 'self') throw new TRPCError({ code: 'CONFLICT', message: 'NOT_DISPUTABLE' });
        const moved = await transitionNode(tx, {
          nodeId: own.id, to: 'disputed', actorUserId: ctx.user.userId, reason: `disputed:${input.category}`, note: input.note, from: ['active'],
        });
        if (!moved) throw new TRPCError({ code: 'CONFLICT', message: 'NOT_DISPUTABLE' });
        await emitEvent(tx, {
          eventType: 'evidence.status.changed',
          subjectUserId: ctx.user.userId,
          payload: { nodeId: own.id, to: 'disputed' },
          idempotencyKey: `evidence.status:${own.id}:disputed:${Date.now()}`,
        });
        return { id: own.id, status: 'disputed' as const };
      });
      scheduleDrain();
      return result;
    }),

  adminPipelineHealth: adminProcedure.query(async () => {
    const [health] = await pipelineHealth();
    return health;
  }),

  adminDisputes: adminProcedure.query(async () => {
    const rows = await db
      .select({
        id: evidenceNodes.id,
        evidenceType: evidenceNodes.evidenceType,
        level: evidenceNodes.level,
        occurredAt: evidenceNodes.occurredAt,
        subjectEmail: users.email,
        payload: evidenceNodes.payload,
        kind: evidenceNodes.kind,
      })
      .from(evidenceNodes)
      .innerJoin(users, eq(users.id, evidenceNodes.subjectUserId))
      .where(eq(evidenceNodes.status, 'disputed'))
      .orderBy(desc(evidenceNodes.statusChangedAt));
    return Promise.all(rows.map(async ({ payload, ...row }) => {
      const [latest] = await db
        .select({ reason: evidenceStatusHistory.reason, note: evidenceStatusHistory.note, createdAt: evidenceStatusHistory.createdAt })
        .from(evidenceStatusHistory)
        .where(and(eq(evidenceStatusHistory.nodeId, row.id), eq(evidenceStatusHistory.toStatus, 'disputed')))
        .orderBy(desc(evidenceStatusHistory.createdAt))
        .limit(1);
      return { ...row, ...summarise({ ...row, payload }), dispute: latest ?? null };
    }));
  }),

  adminResolveDispute: adminProcedure
    .input(z.object({
      nodeId: z.string().uuid(),
      outcome: z.enum(['active', 'withdrawn', 'quarantined']),
      note: z.string().trim().min(5).max(1000),
    }))
    .mutation(async ({ ctx, input }) => {
      const result = await db.transaction(async (tx) => {
        const moved = await transitionNode(tx, {
          nodeId: input.nodeId, to: input.outcome, actorUserId: ctx.user.userId, reason: `dispute_resolved:${input.outcome}`, note: input.note,
          // Only evidence that is actually under dispute or review can be resolved.
          from: ['disputed', 'quarantined'],
        });
        if (!moved) throw new TRPCError({ code: 'CONFLICT', message: 'NO_LONGER_PENDING' });
        await emitEvent(tx, {
          eventType: 'evidence.status.changed',
          subjectUserId: moved.subjectUserId,
          payload: { nodeId: input.nodeId, to: input.outcome },
          idempotencyKey: `evidence.status:${input.nodeId}:${input.outcome}:${Date.now()}`,
        });
        return { id: input.nodeId, status: input.outcome };
      });
      scheduleDrain();
      return result;
    }),
});
