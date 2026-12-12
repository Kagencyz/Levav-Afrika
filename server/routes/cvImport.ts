// PDR-0026: read an uploaded CV with AI and return a draft for the member to
// review. Nothing is saved to the profile here; the member adds each part
// through the existing talent.save* procedures (PDR-0016). The file is never
// stored, and only redacted text reaches the AI provider.
import { TRPCError } from '@trpc/server';
import { and, count, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { aiUsage } from '../../db/schema.js';
import { authedProcedure, router } from '../trpc.js';
import {
  AiInvalidOutputError,
  AiProviderError,
  AiUnavailableError,
  aiConfig,
  chatJson,
  estimateCostUsd,
  ratesFor,
  redactContact,
  type Usage,
} from '../lib/ai/kimi.js';
import { CV_MAX_BYTES, CV_MIME_TYPES, CvTextError, extractCvText } from '../lib/cvImport/extractText.js';
import { CV_READER_INSTRUCTIONS, aiCvSchema, toDraft } from '../lib/cvImport/draft.js';

/** Reads per member per rolling day. Each costs well under one US cent; the cap stops abuse, not normal use. */
export const CV_IMPORTS_PER_DAY = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

const windowStart = (now: Date) => new Date(now.getTime() - DAY_MS);

async function usedToday(userId: string, now: Date) {
  const [row] = await db
    .select({ total: count() })
    .from(aiUsage)
    .where(and(
      eq(aiUsage.userId, userId),
      eq(aiUsage.feature, 'cv_import'),
      eq(aiUsage.outcome, 'started'),
      gte(aiUsage.createdAt, windowStart(now)),
    ));
  return Number(row?.total ?? 0);
}

/**
 * Take one of today's reads before doing any work. The per-member advisory
 * lock makes check-and-record atomic, so parallel requests cannot overrun the
 * limit, and a read that later fails or times out has still been counted.
 */
async function reserveRead(userId: string, now: Date) {
  return db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`cv_import:${userId}`}))`);
    const [row] = await tx
      .select({ total: count() })
      .from(aiUsage)
      .where(and(
        eq(aiUsage.userId, userId),
        eq(aiUsage.feature, 'cv_import'),
        eq(aiUsage.outcome, 'started'),
        gte(aiUsage.createdAt, windowStart(now)),
      ));
    if (Number(row?.total ?? 0) >= CV_IMPORTS_PER_DAY) return false;
    await tx.insert(aiUsage).values({ userId, feature: 'cv_import', outcome: 'started', model: aiConfig().model });
    return true;
  });
}

async function logOutcome(userId: string, outcome: 'ok' | 'invalid_output' | 'provider_error' | 'rejected_input', usage: Usage) {
  await db.insert(aiUsage).values({
    userId,
    feature: 'cv_import',
    outcome,
    model: aiConfig().model,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
    costMicroUsd: Math.round(estimateCostUsd(usage, ratesFor(aiConfig().model)) * 1_000_000),
  });
}

const NO_USAGE: Usage = { promptTokens: 0, completionTokens: 0 };

// base64 of CV_MAX_BYTES, plus slack for padding.
const MAX_BASE64 = Math.ceil(CV_MAX_BYTES / 3) * 4 + 8;

export const cvImportRouter = router({
  status: authedProcedure.query(async ({ ctx }) => {
    const available = aiConfig().enabled;
    return {
      available,
      remainingToday: available ? Math.max(0, CV_IMPORTS_PER_DAY - (await usedToday(ctx.user.userId, new Date()))) : 0,
      maxBytes: CV_MAX_BYTES,
    };
  }),

  read: authedProcedure
    .input(z.object({
      mimeType: z.enum(CV_MIME_TYPES),
      base64: z.string().min(16).max(MAX_BASE64).regex(/^[A-Za-z0-9+/]+={0,2}$/),
    }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.user.userId;
      if (!aiConfig().enabled) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
      if (!(await reserveRead(userId, new Date()))) {
        throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'CV_IMPORT_LIMIT' });
      }

      let text: string;
      try {
        text = await extractCvText(new Uint8Array(Buffer.from(input.base64, 'base64')), input.mimeType);
      } catch (error) {
        await logOutcome(userId, 'rejected_input', NO_USAGE);
        if (error instanceof CvTextError) throw new TRPCError({ code: 'BAD_REQUEST', message: `CV_${error.code}` });
        throw error;
      }

      try {
        const { data, usage } = await chatJson(aiCvSchema, [
          { role: 'system', content: CV_READER_INSTRUCTIONS },
          // Redacted here as well as in the adapter: contact details never leave Levav.
          { role: 'user', content: `CV text:\n"""\n${redactContact(text)}\n"""` },
        ], { temperature: 0.1, reasoningEffort: 'low', maxTokens: 8000 });
        await logOutcome(userId, 'ok', usage);
        return toDraft(data);
      } catch (error) {
        if (error instanceof AiInvalidOutputError) {
          await logOutcome(userId, 'invalid_output', error.usage);
          throw new TRPCError({ code: 'UNPROCESSABLE_CONTENT', message: 'CV_READ_FAILED' });
        }
        if (error instanceof AiProviderError) {
          await logOutcome(userId, 'provider_error', error.usage);
          throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'AI_PROVIDER_ERROR' });
        }
        if (error instanceof AiUnavailableError) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
        await logOutcome(userId, 'provider_error', NO_USAGE);
        throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'AI_PROVIDER_ERROR' });
      }
    }),
});
