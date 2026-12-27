/**
 * Certificates (PDR-0054): a member sends a photo of the certificate for an entry under Education; an
 * admin compares it with the entry. "Seen" means a person at Levav has looked at it. It does not mean
 * that the school has confirmed it, and it does not change WRI.
 * The picture is served by GET /api/certificate/:educationId and cleared once an admin has decided.
 */
import { randomUUID } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { educationProofs, talentEducation, talents, users } from '../../db/schema.js';
import { requireAdult } from '../lib/ageGate.js';
import { CertificateError, lockCertificates, processCertificate, sameClaim } from '../lib/certificateImage.js';
import { PHOTO_MAX_UPLOAD_BYTES, PHOTO_MIME_TYPES } from '../lib/talentPhoto.js';
import { adminProcedure, authedProcedure, router } from '../trpc.js';

const MAX_BASE64 = Math.ceil(PHOTO_MAX_UPLOAD_BYTES / 3) * 4 + 8;
/** Pictures one member may have waiting. Ten is more than most people hold. */
const MAX_WAITING = 10;
const SECONDS_BETWEEN = 5;
const entry = z.object({ educationId: z.string().uuid() }).strict();

export const certificatesRouter = router({
  /** Where each of the member's certificates stands. */
  mine: authedProcedure.query(({ ctx }) =>
    db
      .select({ educationId: educationProofs.educationId, status: educationProofs.status, note: educationProofs.reviewNote, current: sameClaim, updatedAt: educationProofs.updatedAt })
      .from(educationProofs)
      .innerJoin(talentEducation, eq(talentEducation.id, educationProofs.educationId))
      .where(and(eq(educationProofs.userId, ctx.user.userId), isNull(talentEducation.archivedAt), sql`${educationProofs.status} <> 'removed'`))),

  upload: authedProcedure
    .input(entry.extend({ mimeType: z.enum(PHOTO_MIME_TYPES), base64: z.string().min(16).max(MAX_BASE64).regex(/^[A-Za-z0-9+/]+={0,2}$/) }).strict())
    .mutation(async ({ ctx, input }) => {
      const { userId } = ctx.user;
      await requireAdult(userId);
      const claimFor = (runner: Pick<typeof db, 'select'>) => runner
        .select({ name: talents.name, institution: talentEducation.institution, qualification: talentEducation.qualification, fieldOfStudy: talentEducation.fieldOfStudy, startYear: talentEducation.startYear, endYear: talentEducation.endYear })
        .from(talentEducation)
        .innerJoin(talents, eq(talents.id, talentEducation.talentId))
        .where(and(eq(talentEducation.id, input.educationId), eq(talents.userId, userId), isNull(talentEducation.archivedAt)))
        .limit(1);
      // Before any decoding, so a refused upload costs little.
      if (!(await claimFor(db))[0]) throw new TRPCError({ code: 'NOT_FOUND', message: 'CERT_ENTRY_GONE' });
      const refuseTooSoon = async (runner: Pick<typeof db, 'select'>) => {
        const [latest] = await runner.select({ at: sql<string | null>`max(${educationProofs.updatedAt})` }).from(educationProofs).where(and(eq(educationProofs.userId, userId), eq(educationProofs.status, 'pending')));
        if (latest?.at && Date.now() - new Date(latest.at).getTime() < SECONDS_BETWEEN * 1000) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'CERT_TOO_SOON' });
      };
      await refuseTooSoon(db);
      const made = await processCertificate(new Uint8Array(Buffer.from(input.base64, 'base64'))).catch((error: unknown) => {
        if (error instanceof CertificateError) throw new TRPCError({ code: 'BAD_REQUEST', message: error.code });
        throw error;
      });
      return db.transaction(async (tx) => {
        await lockCertificates(tx, userId);
        await refuseTooSoon(tx);
        const [claim] = await claimFor(tx);
        if (!claim) throw new TRPCError({ code: 'NOT_FOUND', message: 'CERT_ENTRY_GONE' });
        const [waiting] = await tx.select({ n: count() }).from(educationProofs).where(and(eq(educationProofs.userId, userId), eq(educationProofs.status, 'pending'), sql`${educationProofs.educationId} <> ${input.educationId}::uuid`));
        if ((waiting?.n ?? 0) >= MAX_WAITING) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'CERT_TOO_MANY' });
        const values = { image: made.image, sha256: made.sha256, version: randomUUID(), claim, status: 'pending' as const, reviewNote: null, reviewedAt: null, reviewedBy: null, updatedAt: new Date() };
        await tx.insert(educationProofs).values({ educationId: input.educationId, userId, ...values }).onConflictDoUpdate({ target: educationProofs.educationId, set: values });
        return { status: 'pending' as const };
      });
    }),

  /** Takes the picture, and any mark that came from it, away. */
  remove: authedProcedure.input(entry).mutation(async ({ ctx, input }) => {
    await db
      .update(educationProofs)
      .set({ image: null, sha256: null, status: 'removed', reviewNote: null, reviewedAt: null, reviewedBy: null, updatedAt: new Date() })
      .where(and(eq(educationProofs.educationId, input.educationId), eq(educationProofs.userId, ctx.user.userId)));
    return { removed: true as const };
  }),

  adminQueue: adminProcedure.query(({ ctx }) =>
    db
      .select({
        educationId: educationProofs.educationId, version: educationProofs.version, claim: educationProofs.claim, submittedAt: educationProofs.updatedAt,
        name: talents.name, email: users.email, own: sql<boolean>`${educationProofs.userId} = ${ctx.user.userId}::uuid`,
      })
      .from(educationProofs)
      .innerJoin(talentEducation, eq(talentEducation.id, educationProofs.educationId))
      .innerJoin(talents, eq(talents.id, talentEducation.talentId))
      .innerJoin(users, eq(users.id, educationProofs.userId))
      // An entry the member has since changed waits for a new picture instead.
      .where(and(eq(educationProofs.status, 'pending'), isNull(talentEducation.archivedAt), sameClaim))
      .orderBy(asc(educationProofs.updatedAt))
      .limit(100)),

  adminReview: adminProcedure
    .input(z.object({
      educationId: z.string().uuid(),
      /** What the admin looked at. Sending the same picture again for other words gives a new version. */
      version: z.string().uuid(),
      decision: z.enum(['seen', 'reject']),
      note: z.string().trim().max(200).regex(/^[^\u0000]*$/).optional(),
    }).strict())
    .mutation(async ({ ctx, input }) => {
      if (input.decision === 'reject' && !input.note) throw new TRPCError({ code: 'BAD_REQUEST', message: 'CERT_NOTE_REQUIRED' });
      const [proof] = await db.select({ owner: educationProofs.userId }).from(educationProofs).where(eq(educationProofs.educationId, input.educationId)).limit(1);
      // A mark that someone can give themselves is worth nothing to an employer.
      if (proof?.owner === ctx.user.userId) throw new TRPCError({ code: 'FORBIDDEN', message: 'CERT_OWN' });
      const [row] = await db
        .update(educationProofs)
        .set({ status: input.decision === 'seen' ? 'seen' : 'rejected', image: null, reviewNote: input.decision === 'reject' ? input.note! : null, reviewedAt: new Date(), reviewedBy: ctx.user.userId })
        .where(and(
          eq(educationProofs.educationId, input.educationId), eq(educationProofs.status, 'pending'), eq(educationProofs.version, input.version),
          sql`exists (select 1 from ${talentEducation} where ${talentEducation.id} = ${educationProofs.educationId} and ${talentEducation.archivedAt} is null and ${sameClaim})`,
        ))
        .returning({ status: educationProofs.status });
      if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'CERT_CHANGED' });
      return row;
    }),
});
