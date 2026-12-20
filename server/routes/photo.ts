/**
 * Talent photos (PDR-0035): a talent uploads their own photo; an admin approves it before anyone
 * else sees it, because it appears beside the Verified mark. Removing it clears the image bytes.
 * The bytes themselves are served by GET /api/talent-photo/:talentId in server/app.ts.
 */
import { requireAdult } from '../lib/ageGate.js';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { talentPhotos, talents, users } from '../../db/schema.js';
import { lusakaToday } from '../lib/lusakaDate.js';
import { PHOTO_MAX_UPLOAD_BYTES, PHOTO_MIME_TYPES, PhotoError, directoryDiscoverable, photoUrl, processPhoto, quickworkCardLive } from '../lib/talentPhoto.js';
import { adminProcedure, authedProcedure, router } from '../trpc.js';

const MAX_BASE64 = Math.ceil(PHOTO_MAX_UPLOAD_BYTES / 3) * 4 + 8;
/** One upload every few seconds is plenty for a person choosing their photo. */
const MIN_SECONDS_BETWEEN_UPLOADS = 5;

async function ownTalent(userId: string) {
  const [row] = await db.select({ id: talents.id }).from(talents).where(eq(talents.userId, userId)).limit(1);
  if (!row) throw new TRPCError({ code: 'FORBIDDEN', message: 'PHOTO_NEEDS_PROFILE' });
  return row.id;
}

async function tooSoon(talentId: string) {
  const [row] = await db.select({ updatedAt: talentPhotos.updatedAt }).from(talentPhotos).where(eq(talentPhotos.talentId, talentId)).limit(1);
  return Boolean(row && Date.now() - row.updatedAt.getTime() < MIN_SECONDS_BETWEEN_UPLOADS * 1000);
}

function view(row: { talentId: string; status: string; sha256: string | null; reviewNote: string | null } | undefined) {
  if (!row || row.status === 'removed' || !row.sha256) return null;
  return {
    status: row.status as 'pending' | 'approved' | 'rejected',
    url: photoUrl(row.talentId, row.sha256),
    // Only a rejection carries a note for the person: it tells them what to change.
    reviewNote: row.status === 'rejected' ? row.reviewNote : null,
  };
}

const photoColumns = {
  talentId: talentPhotos.talentId,
  status: talentPhotos.status,
  sha256: talentPhotos.sha256,
  reviewNote: talentPhotos.reviewNote,
  updatedAt: talentPhotos.updatedAt,
};

export const photoRouter = router({
  /** The signed-in talent's own photo and where it stands. */
  mine: authedProcedure.query(async ({ ctx }) => {
    const [talent] = await db.select({ id: talents.id }).from(talents).where(eq(talents.userId, ctx.user.userId)).limit(1);
    if (!talent) return { hasProfile: false as const, photo: null };
    const [row] = await db.select(photoColumns).from(talentPhotos).where(eq(talentPhotos.talentId, talent.id)).limit(1);
    // Whether the person's card is visible to anyone, so the status line never claims more than is true.
    const [visibility] = await db
      .select({ shown: sql<boolean>`${quickworkCardLive(talent.id, lusakaToday())} or ${directoryDiscoverable(talent.id)}` })
      .from(talents)
      .where(eq(talents.id, talent.id));
    return { hasProfile: true as const, cardShown: Boolean(visibility?.shown), photo: view(row) };
  }),

  upload: authedProcedure
    .input(z.object({
      mimeType: z.enum(PHOTO_MIME_TYPES),
      base64: z.string().min(16).max(MAX_BASE64).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    }))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const talentId = await ownTalent(ctx.user.userId);
      // Cheap check first, so a refused upload is never decoded.
      if (await tooSoon(talentId)) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'PHOTO_TOO_SOON' });
      let processed;
      try {
        processed = await processPhoto(new Uint8Array(Buffer.from(input.base64, 'base64')));
      } catch (error) {
        if (error instanceof PhotoError) throw new TRPCError({ code: 'BAD_REQUEST', message: error.code });
        throw error;
      }
      return db.transaction(async (tx) => {
        // Serialises a person's uploads even before their first row exists (FOR UPDATE alone locks nothing then).
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`photo:${talentId}`}))`);
        const [existing] = await tx
          .select({ updatedAt: talentPhotos.updatedAt })
          .from(talentPhotos)
          .where(eq(talentPhotos.talentId, talentId))
          .for('update')
          .limit(1);
        if (existing && Date.now() - existing.updatedAt.getTime() < MIN_SECONDS_BETWEEN_UPLOADS * 1000) {
          throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'PHOTO_TOO_SOON' });
        }
        // A new photo always waits for review, even if the previous one was approved.
        const values = {
          image: processed.image,
          sha256: processed.sha256,
          bytes: processed.bytes,
          status: 'pending' as const,
          reviewNote: null,
          reviewedAt: null,
          reviewedBy: null,
          updatedAt: new Date(),
        };
        const [row] = await tx
          .insert(talentPhotos)
          .values({ talentId, userId: ctx.user.userId, ...values })
          .onConflictDoUpdate({ target: talentPhotos.talentId, set: values })
          .returning(photoColumns);
        return view(row)!;
      });
    }),

  /** Removes the photo: the image bytes are cleared, and others see initials again. */
  remove: authedProcedure.mutation(async ({ ctx }) => {
    const talentId = await ownTalent(ctx.user.userId);
    await db
      .update(talentPhotos)
      .set({ image: null, sha256: null, bytes: null, status: 'removed', reviewNote: null, reviewedAt: null, reviewedBy: null, updatedAt: new Date() })
      .where(eq(talentPhotos.talentId, talentId));
    return { removed: true as const };
  }),

  adminQueue: adminProcedure.query(async () => {
    const rows = await db
      .select({ ...photoColumns, name: talents.name, vettingStatus: talents.vettingStatus, email: users.email })
      .from(talentPhotos)
      .innerJoin(talents, eq(talents.id, talentPhotos.talentId))
      .innerJoin(users, eq(users.id, talentPhotos.userId))
      .where(eq(talentPhotos.status, 'pending'))
      .orderBy(asc(talentPhotos.updatedAt))
      .limit(100);
    return rows.map((row) => ({
      talentId: row.talentId,
      name: row.name,
      email: row.email,
      vettingStatus: row.vettingStatus,
      submittedAt: row.updatedAt,
      version: row.sha256!,
      url: photoUrl(row.talentId, row.sha256!),
    }));
  }),

  adminReview: adminProcedure
    .input(z.object({
      talentId: z.string().uuid(),
      /** The photo the admin looked at: a newer upload is never approved by mistake. */
      version: z.string().regex(/^[0-9a-f]{64}$/),
      decision: z.enum(['approve', 'reject']),
      note: z.string().trim().max(200).refine((value) => !value.includes('\u0000')).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      if (input.decision === 'reject' && !input.note) throw new TRPCError({ code: 'BAD_REQUEST', message: 'PHOTO_NOTE_REQUIRED' });
      const [row] = await db
        .update(talentPhotos)
        .set({
          status: input.decision === 'approve' ? 'approved' : 'rejected',
          reviewNote: input.decision === 'reject' ? input.note! : null,
          reviewedAt: new Date(),
          reviewedBy: ctx.user.userId,
        })
        .where(and(eq(talentPhotos.talentId, input.talentId), eq(talentPhotos.status, 'pending'), eq(talentPhotos.sha256, input.version)))
        .returning({ status: talentPhotos.status });
      if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'PHOTO_CHANGED' });
      return row;
    }),
});
