// PDR-0048: every AI call a member starts goes through here. It takes a place before any work, so
// parallel requests cannot pass a limit, and it logs who called, which model, the tokens and the cost.
import { and, count, eq, gte, sql } from 'drizzle-orm';
import { db } from '../../../db/connection.js';
import { aiUsage } from '../../../db/schema.js';
import { AiInvalidOutputError, AiProviderError, AiUnavailableError, CLAUDE_MAX_OUTPUT_TOKENS, estimateCostUsd, ratesFor, type AiConfig, type ProviderCall, type Usage } from './kimi.js';

/** AI pieces one person may ask for in any minute, across every feature that uses this guard. */
export const AI_PER_MINUTE = 5;
/** What Claude may cost Levav in one day, Lusaka time, across everyone. */
export const CLAUDE_USD_PER_DAY = 1.5;

/** The longest prompt Levav sends is well under this. Used only to set money aside before a call. */
const MAX_PROMPT_TOKENS = 8_000;
/** A Levav 28 day is the largest piece: written and checked, each repaired once, in at most two rounds. */
const MAX_REQUESTS = 8;
const requestCeilingUsd = (model: string) => estimateCostUsd({ promptTokens: MAX_PROMPT_TOKENS, completionTokens: CLAUDE_MAX_OUTPUT_TOKENS }, ratesFor(model));
export type AiFeature = (typeof aiUsage.$inferInsert)['feature'];
/** A coach reply is one request, repaired at most once. Setting aside a whole day's cost for it would let five people block everyone. */
const maxRequests = (feature?: AiFeature) => (feature === 'levav28_coach' || feature === 'talent_brief' ? 2 : MAX_REQUESTS);
/** The most one piece could cost, set aside until its real cost is known. */
export const pieceCeilingUsd = (model: string, feature?: AiFeature) => maxRequests(feature) * requestCeilingUsd(model);
export type AiLimit = 'day' | 'minute' | 'budget' | 'busy';
export class AiLimitError extends Error {
  constructor(readonly limit: AiLimit) {
    super(`AI limit reached: ${limit}`);
    this.name = 'AiLimitError';
  }
}

interface Work { userId: string; feature: AiFeature; config: AiConfig; perDay: number; /** Refuses a second piece while this person's first is still being written. */ oneAtATime?: boolean }
type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
const ago = (ms: number) => gte(aiUsage.createdAt, new Date(Date.now() - ms));

/** Spent today, plus the ceiling for each piece still running or lost before it could report its cost. */
async function claudeCommittedUsd(tx: Tx): Promise<number> {
  const rows = await tx.select({
    model: aiUsage.model,
    feature: aiUsage.feature,
    spent: sql<string>`coalesce(sum(${aiUsage.costMicroUsd}), 0)`,
    open: sql<string>`count(*) filter (where ${aiUsage.outcome} = 'started') - count(*) filter (where ${aiUsage.outcome} <> 'started')`,
  }).from(aiUsage)
    .where(and(sql`${aiUsage.model} like 'claude-%'`, sql`${aiUsage.createdAt} >= date_trunc('day', now() at time zone 'Africa/Lusaka') at time zone 'Africa/Lusaka'`))
    .groupBy(aiUsage.model, aiUsage.feature);
  return rows.reduce((sum, row) => sum + Number(row.spent) / 1_000_000 + Math.max(0, Number(row.open)) * pieceCeilingUsd(row.model, row.feature), 0);
}

async function reserve({ userId, feature, config, perDay, oneAtATime }: Work): Promise<AiLimit | Date> {
  return db.transaction(async (tx) => {
    // Always the person first, then the shared budget, so two requests can never wait on each other.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ai:${userId}`}))`);
    const mine = and(eq(aiUsage.userId, userId), eq(aiUsage.outcome, 'started'));
    const [[day], [minute]] = [
      await tx.select({ total: count() }).from(aiUsage).where(and(mine, eq(aiUsage.feature, feature), ago(24 * 60 * 60_000))),
      await tx.select({ total: count() }).from(aiUsage).where(and(mine, ago(60_000))),
    ];
    if (Number(day?.total ?? 0) >= perDay) return 'day';
    if (Number(minute?.total ?? 0) >= AI_PER_MINUTE) return 'minute';
    if (oneAtATime) {
      const [open] = await tx.select({ n: sql<string>`count(*) filter (where ${aiUsage.outcome} = 'started') - count(*) filter (where ${aiUsage.outcome} <> 'started')` })
        .from(aiUsage).where(and(eq(aiUsage.userId, userId), eq(aiUsage.feature, feature), ago(60_000)));
      if (Number(open?.n ?? 0) > 0) return 'busy';
    }
    if (config.provider === 'anthropic') {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext('ai:claude-budget'))`);
      if ((await claudeCommittedUsd(tx)) + pieceCeilingUsd(config.model, feature) > CLAUDE_USD_PER_DAY) return 'budget';
    }
    const [row] = await tx.insert(aiUsage).values({ userId, feature, outcome: 'started', model: config.model }).returning({ startedAt: aiUsage.createdAt });
    return row!.startedAt;
  });
}

/**
 * Runs one piece of AI work. Throws AiLimitError before anything is sent when a limit is reached.
 * `judge` names a failure that is the person's input, not the provider's fault.
 */
export async function withAiGuard<T>(work: Work, run: (options: { config: AiConfig; onCall: (call: ProviderCall) => void }) => Promise<T>, isRejectedInput: (error: unknown) => boolean = () => false): Promise<T> {
  const { userId, feature, config } = work;
  if (!config.enabled) throw new AiUnavailableError();
  const startedAt = await reserve(work);
  if (typeof startedAt === 'string') throw new AiLimitError(startedAt);

  const usage: Usage = { promptTokens: 0, completionTokens: 0 };
  let unknown = 0;
  const onCall = (call: ProviderCall) => {
    usage.promptTokens += call.usage?.promptTokens ?? 0;
    usage.completionTokens += call.usage?.completionTokens ?? 0;
    if (!call.usage && !call.refused) unknown += 1;
    console.log(JSON.stringify({
      msg: 'ai.call', userId, feature, provider: call.provider, model: call.model, ms: call.ms, answered: call.usage !== null, refused: call.refused,
      promptTokens: call.usage?.promptTokens ?? null, completionTokens: call.usage?.completionTokens ?? null, costUsd: call.usage ? estimateCostUsd(call.usage, ratesFor(call.model)) : null,
    }));
  };
  const log = (outcome: 'ok' | 'invalid_output' | 'provider_error' | 'rejected_input') => {
    // A Claude request that never answered may still be billed, so it counts against the budget in full.
    // One that was refused with an error is not billed.
    const lost = config.provider === 'anthropic' ? unknown * requestCeilingUsd(config.model) : 0;
    // Dated when it started, so the result always lands in the same day as its reservation, even at midnight.
    return db.insert(aiUsage).values({ userId, feature, outcome, model: config.model, createdAt: startedAt, ...usage, costMicroUsd: Math.ceil((estimateCostUsd(usage, ratesFor(config.model)) + lost) * 1_000_000) });
  };
  try {
    const result = await run({ config, onCall });
    await log('ok');
    return result;
  } catch (error) {
    await log(isRejectedInput(error) ? 'rejected_input' : error instanceof AiInvalidOutputError ? 'invalid_output' : 'provider_error');
    throw error;
  }
}

/** The provider failed, or wrote something Levav will not use. Anything else is a fault of ours. */
export const isAiFailure = (error: unknown) => error instanceof AiInvalidOutputError || error instanceof AiProviderError || error instanceof AiUnavailableError;
