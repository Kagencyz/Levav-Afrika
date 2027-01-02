import { confirmedAdult, isConfirmedAdult, requireAdult } from '../lib/ageGate.js';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, gt, gte, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import {
  jobApplicationEvents,
  jobApplications,
  jobAuditLog,
  jobBoosts,
  jobs,
  hireCreditPurchases,
  jobTracker,
  organizations,
  talents,
  users,
  jobDrafts,
  ageConfirmations,
} from '../../db/schema.js';
import { adminProcedure, authedProcedure, publicProcedure, router } from '../trpc.js';
import { cardColumns, onJobBoard, publiclyVisible } from '../lib/jobsQuery.js';
import { startDetails } from '../lib/scout/details.js';
import { aiMatchStatus, aiMatchingOn, chooseAiMatching, findMatches, readNextJobs } from '../lib/myMatches.js';
import { aiMatchingOpen, matchAiConfig } from '../lib/ai/readMatches.js';
import { AiLimitError, isAiFailure, withAiGuard } from '../lib/ai/guard.js';
import {
  EMPLOYER_SETTABLE_STATUSES,
  EMPLOYMENT_TYPES,
  FEATURED_STRIP_SIZE,
  JOB_CATEGORIES,
  LISTING_LIFETIME_DAYS,
  MOMO_PROVIDERS,
  POSTED_WITHIN_DAYS,
  SALARY_PERIODS,
  SEARCH_PAGE_SIZE,
  SENIORITIES,
  TRACKER_STAGES,
  WORK_MODES,
  ZAMBIA_PROVINCES,
} from '../lib/jobsCatalog.js';
import { HELD, shutsPeopleOut } from '../lib/openToAll.js';
import { featuredPlans, freePilot, hireCreditPrice, payeeConfig } from '../lib/jobsConfig.js';
import { readyToPublish, type VacancyDraft } from '../lib/scout/vacancy.js';
import { FREE_HIRES, employerMembership, isVettedTalent } from '../lib/access.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Read once for each visit to the front page, newest first. */
const EMPLOYER_ROW_SCAN = 500;
const EMPLOYER_ROWS = 40;
const EMPLOYER_ROW_JOBS = 5;

// ───────────────────────── Input schemas ─────────────────────────

const httpsUrl = z
  .string()
  .trim()
  .url()
  .max(1000)
  .refine((value) => /^https?:\/\//i.test(value), 'Link must start with http:// or https://');
const phone = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9 ]{7,18}$/, 'Enter a valid phone number');
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

const jobFields = z.object({
  title: z.string().trim().min(3).max(200),
  description: z.string().trim().min(80).max(12000),
  requirements: optionalText(8000),
  skills: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  category: z.enum(JOB_CATEGORIES),
  employmentType: z.enum(EMPLOYMENT_TYPES),
  workMode: z.enum(WORK_MODES),
  seniority: z.enum(SENIORITIES),
  province: z.enum(ZAMBIA_PROVINCES).optional(),
  city: optionalText(120),
  salaryMin: z.number().int().min(0).max(100_000_000).optional(),
  salaryMax: z.number().int().min(0).max(100_000_000).optional(),
  salaryPeriod: z.enum(SALARY_PERIODS).optional(),
  applyMethod: z.enum(['levav', 'external_url', 'email']),
  applyUrl: httpsUrl.optional(),
  applyEmail: z.string().trim().email().max(320).optional(),
  closesAt: z.coerce.date().optional(),
});

type JobFields = z.infer<typeof jobFields>;

function refineJob(value: JobFields, ctx: z.RefinementCtx) {
  if (value.applyMethod === 'external_url' && !value.applyUrl) {
    ctx.addIssue({ code: 'custom', path: ['applyUrl'], message: 'Add the application link' });
  }
  if (value.applyMethod === 'email' && !value.applyEmail) {
    ctx.addIssue({ code: 'custom', path: ['applyEmail'], message: 'Add the application email' });
  }
  const hasSalary = value.salaryMin !== undefined || value.salaryMax !== undefined;
  if (hasSalary && !value.salaryPeriod) {
    ctx.addIssue({ code: 'custom', path: ['salaryPeriod'], message: 'Choose how often the pay is given' });
  }
  if (value.salaryMin !== undefined && value.salaryMax !== undefined && value.salaryMax < value.salaryMin) {
    ctx.addIssue({ code: 'custom', path: ['salaryMax'], message: 'Maximum must be at least the minimum' });
  }
  if (value.closesAt && value.closesAt.getTime() < Date.now() - DAY_MS) {
    ctx.addIssue({ code: 'custom', path: ['closesAt'], message: 'Closing date is in the past' });
  }
}

const employerJobInput = jobFields
  .extend({
    // The poster confirms the listing asks applicants for no money (PDR-0018 §5).
    noFeeAttestation: z.literal(true),
  })
  .superRefine(refineJob);

const curatedJobFields = jobFields.extend({
  employerName: z.string().trim().min(2).max(255),
  sourceName: z.string().trim().min(2).max(255),
  sourceUrl: httpsUrl,
  applyMethod: z.enum(['external_url', 'email']),
});

const curatedJobInput = curatedJobFields
  .extend({
    /** PDR-0030 §7: the morning-scout post this listing comes from, so it is recorded by id, not by title. */
    scoutDraft: z.object({ id: z.string().uuid(), index: z.number().int().min(0).max(49) }).optional(),
  })
  .superRefine(refineJob);

const searchInput = z
  .object({
    q: z.string().trim().max(120).optional(),
    provinces: z.array(z.enum(ZAMBIA_PROVINCES)).max(10).optional(),
    workModes: z.array(z.enum(WORK_MODES)).max(3).optional(),
    employmentTypes: z.array(z.enum(EMPLOYMENT_TYPES)).max(5).optional(),
    seniorities: z.array(z.enum(SENIORITIES)).max(5).optional(),
    categories: z.array(z.enum(JOB_CATEGORIES)).max(19).optional(),
    minMonthlySalary: z.number().int().min(0).max(100_000_000).optional(),
    salaryDisclosedOnly: z.boolean().optional(),
    applyOnLevavOnly: z.boolean().optional(),
    postedWithinDays: z
      .number()
      .int()
      .refine((value) => (POSTED_WITHIN_DAYS as readonly number[]).includes(value))
      .optional(),
    sort: z.enum(['newest', 'salary']).default('newest'),
    page: z.number().int().min(1).max(500).default(1),
  })
  .default({});

const idInput = z.object({ id: z.string().uuid() });
const jobIdInput = z.object({ jobId: z.string().uuid() });

// ───────────────────────── Helpers ─────────────────────────

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

function isUniqueViolation(error: unknown): boolean {
  const candidates = [error, (error as { cause?: unknown })?.cause];
  return candidates.some((c) => (c as { code?: string } | undefined)?.code === '23505');
}

function salaryColumns(input: JobFields) {
  const hasSalary = input.salaryMin !== undefined || input.salaryMax !== undefined;
  return {
    salaryMin: input.salaryMin ?? null,
    salaryMax: input.salaryMax ?? null,
    salaryPeriod: hasSalary ? (input.salaryPeriod ?? null) : null,
  };
}

function applyColumns(input: JobFields) {
  return {
    applyMethod: input.applyMethod,
    applyUrl: input.applyMethod === 'external_url' ? (input.applyUrl ?? null) : null,
    applyEmail: input.applyMethod === 'email' ? (input.applyEmail ?? null) : null,
  };
}

function commonColumns(input: JobFields) {
  return {
    title: input.title,
    description: input.description,
    requirements: input.requirements ?? null,
    skills: [...new Set(input.skills)],
    category: input.category,
    employmentType: input.employmentType,
    workMode: input.workMode,
    seniority: input.seniority,
    province: input.province ?? null,
    city: input.city ?? null,
    closesAt: input.closesAt ?? null,
    ...salaryColumns(input),
    ...applyColumns(input),
  };
}

async function requireEmployer(userId: string) {
  const membership = await employerMembership(userId);
  if (!membership) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Register your organisation before posting jobs.',
    });
  }
  return membership;
}

async function requireOwnJob(jobId: string, organizationId: string) {
  const [job] = await db
    .select({ id: jobs.id, status: jobs.status, organizationId: jobs.organizationId })
    .from(jobs)
    .where(eq(jobs.id, jobId))
    .limit(1);
  // Same answer for "missing" and "someone else's" — no existence oracle.
  if (!job || job.organizationId !== organizationId) {
    throw new TRPCError({ code: 'NOT_FOUND' });
  }
  return job;
}


type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Hires used and hires allowed for an organisation (PDR-0021 §3). A hire is an
 * application that has EVER been moved to `hired` (from the event history), so
 * moving someone out of `hired` does not give the slot back.
 */
async function hireUsage(runner: Tx | typeof db, organizationId: string) {
  const [[hired], [credits]] = await Promise.all([
    runner
      .select({ total: sql<number>`count(distinct ${jobApplicationEvents.applicationId})` })
      .from(jobApplicationEvents)
      .innerJoin(jobApplications, eq(jobApplications.id, jobApplicationEvents.applicationId))
      .innerJoin(jobs, eq(jobs.id, jobApplications.jobId))
      .where(and(eq(jobs.organizationId, organizationId), eq(jobApplicationEvents.toStatus, 'hired'))),
    runner
      .select({ total: sql<number>`coalesce(sum(${hireCreditPurchases.credits}), 0)` })
      .from(hireCreditPurchases)
      .where(and(eq(hireCreditPurchases.organizationId, organizationId), eq(hireCreditPurchases.status, 'confirmed'))),
  ]);
  const used = Number(hired?.total ?? 0);
  const allowance = FREE_HIRES + Number(credits?.total ?? 0);
  return { used, allowance, remaining: Math.max(0, allowance - used) };
}

async function wasEverHired(runner: Tx, applicationId: string) {
  const [row] = await runner
    .select({ id: jobApplicationEvents.id })
    .from(jobApplicationEvents)
    .where(and(eq(jobApplicationEvents.applicationId, applicationId), eq(jobApplicationEvents.toStatus, 'hired')))
    .limit(1);
  return Boolean(row);
}

/**
 * A mobile-money reference can be claimed once across every Levav product.
 * Call inside the transaction that inserts the claim: the advisory lock makes
 * a simultaneous claim of the same reference in the other product wait, then
 * see this one.
 */
async function claimMomoReference(tx: Tx, provider: 'mtn_momo' | 'airtel_money', reference: string) {
  const ref = reference.trim().toUpperCase();
  await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${`momo:${provider}:${ref}`}))`);
  const [[boost], [credit]] = await Promise.all([
    tx.select({ id: jobBoosts.id }).from(jobBoosts).where(and(eq(jobBoosts.provider, provider), eq(jobBoosts.transactionRef, ref))).limit(1),
    tx.select({ id: hireCreditPurchases.id }).from(hireCreditPurchases).where(and(eq(hireCreditPurchases.provider, provider), eq(hireCreditPurchases.transactionRef, ref))).limit(1),
  ]);
  if (boost || credit) throw new TRPCError({ code: 'CONFLICT', message: 'MOMO_REF_USED' });
  return ref;
}

// ───────────────────────── Router ─────────────────────────

/** PDR-0074: no job on Levav chooses people by sex, age, marriage, faith, tribe, looks or HIV status. */
function refuseUnlessOpenToAll(job: Parameters<typeof shutsPeopleOut>[0]) {
  const words = shutsPeopleOut(job);
  // The words go back with the refusal, so the person can see which ones to change.
  if (words !== null) throw new TRPCError({ code: 'BAD_REQUEST', message: `JOB_SHUTS_PEOPLE_OUT: ${words}` });
}

/** What an admin must settle before a waiting job goes live: the words Levav held it for, or those in the job itself. */
const doubtAbout = (job: Parameters<typeof shutsPeopleOut>[0] & { reviewNote: string | null }) =>
  job.reviewNote?.startsWith(HELD) ? job.reviewNote.slice(HELD.length) : shutsPeopleOut(job);

/** Publishes one checked vacancy that Levav did not host itself, and records who did it. */
async function publishCurated(actorUserId: string, input: z.output<typeof curatedJobInput>, together = false) {
  refuseUnlessOpenToAll(input);
  const now = new Date();
  return db.transaction(async (tx) => {
    // PDR-0030: one live listing per post per advert. Serialised per advert so two admins
    // (or a double press) cannot both publish the same post.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`curate:${input.sourceUrl}`}))`);
    const { scoutDraft, ...listing } = input;
    if (scoutDraft) {
      // A queued post already published (under any title) is not published twice.
      const [draftRow] = await tx
        .select({ published: jobDrafts.publishedJobIds, status: jobDrafts.status })
        .from(jobDrafts)
        .where(eq(jobDrafts.id, scoutDraft.id))
        .for('update');
      if (!draftRow) throw new TRPCError({ code: 'NOT_FOUND' });
      if ((draftRow.published as Record<string, string>)[String(scoutDraft.index)]) {
        throw new TRPCError({ code: 'CONFLICT', message: 'ALREADY_PUBLISHED' });
      }
      // Another admin may have skipped it a moment ago: their decision stands.
      if (draftRow.status !== 'pending') throw new TRPCError({ code: 'CONFLICT', message: 'DRAFT_DECIDED' });
    }
    const [duplicate] = await tx
      .select({ id: jobs.id })
      .from(jobs)
      .where(and(eq(jobs.sourceUrl, input.sourceUrl), inArray(jobs.status, ['open', 'pending_review']), sql`lower(${jobs.title}) = lower(${input.title})`))
      .limit(1);
    if (duplicate) throw new TRPCError({ code: 'CONFLICT', message: 'ALREADY_PUBLISHED' });
    const [job] = await tx
      .insert(jobs)
      .values({
        source: 'curated',
        organizationId: null,
        postedByUserId: actorUserId,
        employerName: listing.employerName,
        sourceName: listing.sourceName,
        sourceUrl: listing.sourceUrl,
        ...commonColumns(listing),
        status: 'open',
        publishedAt: now,
        expiresAt: new Date(now.getTime() + LISTING_LIFETIME_DAYS * DAY_MS),
      })
      .returning({ id: jobs.id, status: jobs.status });
    if (!job) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
    await tx.insert(jobAuditLog).values({
      actorUserId: actorUserId,
      action: 'job.curate',
      entityType: 'job',
      entityId: job.id,
      detail: { sourceUrl: input.sourceUrl, ...(together ? { together } : {}) },
    });
    // PDR-0030: record which post this is, then a queued draft is done once every post on
    // it is live — recorded by id, or (for a listing made outside the queue) by title.
    if (scoutDraft) {
      await tx
        .update(jobDrafts)
        .set({ publishedJobIds: sql`${jobDrafts.publishedJobIds} || jsonb_build_object(${String(scoutDraft.index)}::text, ${job.id}::text)`, updatedAt: now })
        .where(eq(jobDrafts.id, scoutDraft.id));
    }
    await tx
      .update(jobDrafts)
      .set({ status: 'published', decidedByUserId: actorUserId, decidedAt: now, updatedAt: now })
      .where(and(
        or(eq(jobDrafts.advertUrl, input.sourceUrl), eq(jobDrafts.pageUrl, input.sourceUrl)),
        eq(jobDrafts.status, 'pending'),
        sql`not exists (
          select 1 from jsonb_array_elements(coalesce(${jobDrafts.drafts}, '[]'::jsonb)) with ordinality as post(value, n)
           where not (${jobDrafts.publishedJobIds} ? ((n - 1)::text))
             and not exists (
             select 1 from jobs live
              where live.source_url in (${jobDrafts.advertUrl}, coalesce(${jobDrafts.pageUrl}, ${jobDrafts.advertUrl}))
                and live.status = 'open'
                and lower(live.title) = lower(post.value->>'title')))`,
      ));
    return job;
  });
}

/** Enough for a morning, and well inside the 60-second limit. */
const PUBLISH_READY_MAX = 25;

/** A drafted vacancy as the curated form would send it. */
function fromDraft(row: { id: string; sourceName: string; pageUrl: string | null; advertUrl: string }, draft: VacancyDraft, index: number) {
  const optional = <T,>(value: T | null) => value ?? undefined;
  return {
    title: draft.title,
    description: draft.description,
    requirements: optional(draft.requirements),
    skills: draft.skills,
    category: draft.category,
    employmentType: draft.employmentType,
    workMode: draft.workMode,
    seniority: draft.seniority,
    province: optional(draft.province),
    city: optional(draft.city),
    applyMethod: draft.applyMethod,
    applyUrl: optional(draft.applyUrl),
    applyEmail: optional(draft.applyEmail),
    // The end of the closing day in Zambia, as the form writes it.
    closesAt: draft.closesAt ? new Date(`${draft.closesAt}T23:59:59+02:00`).toISOString() : undefined,
    employerName: draft.employerName,
    sourceName: row.sourceName,
    sourceUrl: row.pageUrl ?? row.advertUrl,
    scoutDraft: { id: row.id, index },
  };
}

/** Reads for one member in any 24 hours, each of up to 90 jobs. */
export const MATCH_READS_PER_DAY = 8;

export const jobsRouter = router({
  /** Pricing and payee for Featured placement. Payee is null until configured. */
  meta: publicProcedure.query(() => ({
    plans: featuredPlans(),
    payments: payeeConfig(),
    listingLifetimeDays: LISTING_LIFETIME_DAYS,
  })),

  /** Employers with open jobs and how many: most jobs first, then the most recent. Spellings that differ only in case count as one. */
  employers: publicProcedure.query(async () => {
    const rows = await db
      .select({ names: sql<string[]>`array_agg(distinct ${jobs.employerName})`, open: count() })
      .from(jobs)
      .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
      .where(publiclyVisible(new Date()))
      .groupBy(sql`lower(trim(${jobs.employerName}))`)
      .orderBy(desc(count()), desc(sql`max(${jobs.publishedAt})`))
      .limit(60);
    return rows.map(({ names, open }) => ({ name: names.find((name) => name !== name.toUpperCase()) ?? names[0]!, open: Number(open) }));
  }),

  /** PDR-0057: who is hiring, for the front page: paid adverts first, then the newest, each employer with its own newest jobs. */
  employerRows: publicProcedure.query(async () => {
    const now = new Date();
    const open = await db
      .select(cardColumns)
      .from(jobs)
      .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
      .where(publiclyVisible(now))
      .orderBy(sql`coalesce(${jobs.featuredUntil} > ${now.toISOString()}::timestamptz, false) desc`, desc(jobs.publishedAt), asc(jobs.id))
      .limit(EMPLOYER_ROW_SCAN);
    const employers = new Map<string, { name: string; open: number; jobs: typeof open }>();
    for (const job of open) {
      const key = job.employerName.trim().toLowerCase();
      const row = employers.get(key) ?? { name: job.employerName, open: 0, jobs: [] };
      // One spelling in capitals does not decide how the employer is shown.
      if (row.name === row.name.toUpperCase() && job.employerName !== job.employerName.toUpperCase()) row.name = job.employerName;
      row.open += 1;
      if (row.jobs.length < EMPLOYER_ROW_JOBS) row.jobs.push(job);
      employers.set(key, row);
    }
    return [...employers.values()].slice(0, EMPLOYER_ROWS);
  }),

  /** PDR-0031: open jobs that fit the signed-in member's own profile, each with its reasons. */
  myMatches: authedProcedure.query(({ ctx }) => findMatches(ctx.user.userId)),

  /** Whether this visitor could use matching by AI, so the AI page describes only what is open to them. */
  aiMatchOpen: publicProcedure.query(({ ctx }) => aiMatchingOpen(ctx.user?.accessLevel ?? 'standard')),

  /** PDR-0071: whether AI may read this member's work beside open jobs, and how many jobs are waiting to be read. */
  aiMatchStatus: authedProcedure.query(({ ctx }) => aiMatchStatus(ctx.user.userId, ctx.user.accessLevel)),

  aiMatchChoose: authedProcedure.input(z.discriminatedUnion('on', [
    /** `terms` names the wording the page showed. */
    z.object({ on: z.literal(true), terms: z.literal(1) }).strict(), z.object({ on: z.literal(false) }).strict(),
  ])).mutation(async ({ ctx, input }) => {
    if (input.on) {
      await requireAdult(ctx.user.userId);
      if (!aiMatchingOpen(ctx.user.accessLevel)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
    }
    await chooseAiMatching(ctx.user.userId, input.on);
    return { on: input.on };
  }),

  /** Reads the next jobs for this member. Practical help only: nothing here reaches an employer. */
  aiMatchRead: authedProcedure.mutation(async ({ ctx }) => {
    const { userId } = ctx.user;
    await requireAdult(userId);
    if (!(await aiMatchingOn(userId))) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'MATCH_CONSENT' });
    const config = matchAiConfig();
    if (!aiMatchingOpen(ctx.user.accessLevel)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'AI_UNAVAILABLE' });
    // Nothing waiting costs nothing and uses up no turn.
    if ((await aiMatchStatus(userId, ctx.user.accessLevel)).unread === 0) return { read: 0, left: 0 };
    try {
      return await withAiGuard({ userId, feature: 'job_match', config, perDay: MATCH_READS_PER_DAY, oneAtATime: true }, (options) => readNextJobs(userId, { ...options, maxTokens: 1500 }));
    } catch (error) {
      if (error instanceof AiLimitError) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: error.limit === 'busy' || error.limit === 'minute' ? 'MATCH_BUSY' : 'MATCH_LIMIT' });
      if (isAiFailure(error)) throw new TRPCError({ code: 'BAD_GATEWAY', message: 'MATCH_FAILED' });
      throw error;
    }
  }),

  search: publicProcedure.input(searchInput).query(async ({ input }) => {
    const now = new Date();
    const conditions: SQL[] = [publiclyVisible(now)];

    if (input.q) {
      const term = `%${escapeLike(input.q)}%`;
      conditions.push(or(
        ilike(jobs.title, term),
        ilike(jobs.employerName, term),
        ilike(jobs.description, term),
        ilike(jobs.city, term),
        sql`${jobs.skills}::text ILIKE ${term}`,
      ) as SQL);
    }
    if (input.provinces?.length) conditions.push(inArray(jobs.province, input.provinces));
    if (input.workModes?.length) conditions.push(inArray(jobs.workMode, input.workModes));
    if (input.employmentTypes?.length) conditions.push(inArray(jobs.employmentType, input.employmentTypes));
    if (input.seniorities?.length) conditions.push(inArray(jobs.seniority, input.seniorities));
    if (input.categories?.length) conditions.push(inArray(jobs.category, input.categories));
    if (input.salaryDisclosedOnly) conditions.push(or(isNotNull(jobs.salaryMin), isNotNull(jobs.salaryMax)) as SQL);
    if (input.minMonthlySalary !== undefined) {
      conditions.push(and(
        eq(jobs.salaryPeriod, 'month'),
        sql`coalesce(${jobs.salaryMax}, ${jobs.salaryMin}) >= ${input.minMonthlySalary}`,
      ) as SQL);
    }
    if (input.applyOnLevavOnly) conditions.push(eq(jobs.applyMethod, 'levav'));
    if (input.postedWithinDays) {
      conditions.push(gte(jobs.publishedAt, new Date(now.getTime() - input.postedWithinDays * DAY_MS)));
    }

    const where = and(...conditions);
    const order = input.sort === 'salary'
      ? [sql`coalesce(${jobs.salaryMax}, ${jobs.salaryMin}) DESC NULLS LAST`, desc(jobs.publishedAt)]
      : [desc(jobs.publishedAt), asc(jobs.id)];

    const [items, totals, featured] = await Promise.all([
      db
        .select(cardColumns)
        .from(jobs)
        .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
        .where(where)
        .orderBy(...order)
        .limit(SEARCH_PAGE_SIZE)
        .offset((input.page - 1) * SEARCH_PAGE_SIZE),
      db.select({ total: count() }).from(jobs).where(where),
      input.page === 1
        ? db
            .select(cardColumns)
            .from(jobs)
            .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
            .where(and(where, gt(jobs.featuredUntil, now)))
            .orderBy(desc(jobs.featuredUntil))
            .limit(FEATURED_STRIP_SIZE)
        : Promise.resolve([]),
    ]);

    return {
      items,
      featured,
      total: Number(totals[0]?.total ?? 0),
      page: input.page,
      pageSize: SEARCH_PAGE_SIZE,
    };
  }),

  getById: publicProcedure.input(idInput).query(async ({ ctx, input }) => {
    const now = new Date();
    const [job] = await db
      .select({
        ...cardColumns,
        description: jobs.description,
        requirements: jobs.requirements,
        applyUrl: jobs.applyUrl,
        applyEmail: jobs.applyEmail,
        sourceName: jobs.sourceName,
        sourceUrl: jobs.sourceUrl,
        detailsUrl: jobs.detailsUrl,
        detailsUrlShown: jobs.detailsUrlShown,
        status: jobs.status,
        expiresAt: jobs.expiresAt,
        organizationId: jobs.organizationId,
        organizationWebsite: organizations.website,
        organizationDescription: organizations.description,
        viewCount: jobs.viewCount,
        applyClickCount: jobs.applyClickCount,
      })
      .from(jobs)
      .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
      .where(eq(jobs.id, input.id))
      .limit(1);

    if (!job) throw new TRPCError({ code: 'NOT_FOUND' });

    let canManage = ctx.user?.accessLevel === 'admin';
    if (!canManage && ctx.user && job.organizationId) {
      const membership = await employerMembership(ctx.user.userId);
      canManage = membership?.organizationId === job.organizationId;
    }

    const isPublic = job.status === 'open'
      && job.expiresAt > now
      && (!job.closesAt || job.closesAt > now);
    if (!isPublic && !canManage) {
      // A tracked/applied job that has since closed stays readable to that person.
      const hasHistory = ctx.user
        ? (await db
            .select({ id: jobTracker.id })
            .from(jobTracker)
            .where(and(eq(jobTracker.userId, ctx.user.userId), eq(jobTracker.jobId, job.id)))
            .limit(1)).length > 0
        : false;
      if (!hasHistory || job.status === 'rejected' || job.status === 'pending_review') {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
    }

    let viewer: { trackerStage: string | null; applicationStatus: string | null } | null = null;
    if (ctx.user) {
      const [tracked] = await db
        .select({ stage: jobTracker.stage })
        .from(jobTracker)
        .where(and(eq(jobTracker.userId, ctx.user.userId), eq(jobTracker.jobId, job.id), isNull(jobTracker.archivedAt)))
        .limit(1);
      const [application] = await db
        .select({ status: jobApplications.status })
        .from(jobApplications)
        .where(and(eq(jobApplications.userId, ctx.user.userId), eq(jobApplications.jobId, job.id)))
        .limit(1);
      viewer = { trackerStage: tracked?.stage ?? null, applicationStatus: application?.status ?? null };
    }

    // PDR-0043: any signed-in member who has confirmed they are 18 can see how to apply on another website or by email.
    // Applying inside Levav still needs a vetted profile (submitApplication checks it).
    const viewerVetted = ctx.user ? await isVettedTalent(ctx.user.userId) : false;
    const viewerAdult = ctx.user ? await isConfirmedAdult(ctx.user.userId) : false;
    const showApplyRoutes = canManage || viewerAdult;
    const { viewCount, applyClickCount, organizationId: _organizationId, applyUrl, applyEmail, sourceName, sourceUrl, detailsUrl, detailsUrlShown, ...publicJob } = job;
    return {
      ...publicJob,
      applyUrl: showApplyRoutes ? applyUrl : null,
      applyEmail: showApplyRoutes ? applyEmail : null,
      // The employer's own document. It usually says how to apply, so it follows the same rule.
      detailsUrl: showApplyRoutes && (detailsUrlShown || canManage) ? detailsUrl : null,
      detailsUrlShown: canManage ? detailsUrlShown : null,
      applyOnBoard: onJobBoard(applyUrl),
      // Where Levav found the advert is for the people who look after it, not for members (PDR-0055).
      sourceName: canManage ? sourceName : null,
      sourceUrl: canManage ? sourceUrl : null,
      viewerVetted,
      viewerAdult,
      isOpen: isPublic,
      canManage,
      viewer,
      stats: canManage ? { viewCount, applyClickCount } : null,
    };
  }),

  /** Anonymous engagement counters; employers see them, nothing else uses them. */
  recordView: publicProcedure.input(idInput).mutation(async ({ input }) => {
    await db
      .update(jobs)
      .set({ viewCount: sql`${jobs.viewCount} + 1` })
      .where(and(eq(jobs.id, input.id), eq(jobs.status, 'open')));
    return { ok: true };
  }),

  recordApplyClick: publicProcedure.input(idInput).mutation(async ({ input }) => {
    await db
      .update(jobs)
      .set({ applyClickCount: sql`${jobs.applyClickCount} + 1` })
      .where(and(eq(jobs.id, input.id), eq(jobs.status, 'open')));
    return { ok: true };
  }),

  // ───────── Seeker ─────────

  submitApplication: authedProcedure
    .input(z.object({
      jobId: z.string().uuid(),
      phone,
      coverNote: z.string().trim().min(30).max(4000),
      cvLink: httpsUrl.optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      await requireAdult(ctx.user.userId);
      const now = new Date();
      const [job] = await db
        .select({ id: jobs.id, applyMethod: jobs.applyMethod })
        .from(jobs)
        .where(and(eq(jobs.id, input.jobId), publiclyVisible(now)))
        .limit(1);
      if (!job) throw new TRPCError({ code: 'NOT_FOUND', message: 'This job is no longer open.' });
      if (job.applyMethod !== 'levav') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Apply for this job on the employer’s own page.' });
      }
      if (!(await isVettedTalent(ctx.user.userId))) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'VETTING_REQUIRED' });
      }

      const [person] = await db
        .select({ name: users.name, email: users.email })
        .from(users)
        .where(eq(users.id, ctx.user.userId))
        .limit(1);
      if (!person) throw new TRPCError({ code: 'UNAUTHORIZED' });

      const [profile] = await db
        .select({ bio: talents.bio, category: talents.category, skills: talents.skills, location: talents.location })
        .from(talents)
        .where(eq(talents.userId, ctx.user.userId))
        .limit(1);

      try {
        return await db.transaction(async (tx) => {
          const [application] = await tx
            .insert(jobApplications)
            .values({
              jobId: job.id,
              userId: ctx.user.userId,
              applicantName: person.name,
              applicantEmail: person.email,
              applicantPhone: input.phone,
              coverNote: input.coverNote,
              cvLink: input.cvLink ?? null,
              profileSnapshot: profile ? { ...profile } : null,
            })
            .returning({ id: jobApplications.id, status: jobApplications.status });
          if (!application) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });

          await tx.insert(jobApplicationEvents).values({
            applicationId: application.id,
            actorUserId: ctx.user.userId,
            fromStatus: null,
            toStatus: 'submitted',
          });
          await tx
            .insert(jobTracker)
            .values({ userId: ctx.user.userId, jobId: job.id, stage: 'applied' })
            .onConflictDoUpdate({
              target: [jobTracker.userId, jobTracker.jobId],
              set: { stage: 'applied', archivedAt: null, updatedAt: now },
            });
          return application;
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'You have already applied for this job.' });
        }
        throw error;
      }
    }),

  withdrawApplication: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return db.transaction(async (tx) => {
      const [current] = await tx
        .select({ id: jobApplications.id, status: jobApplications.status })
        .from(jobApplications)
        .where(and(eq(jobApplications.id, input.id), eq(jobApplications.userId, ctx.user.userId)))
        .limit(1);
      if (!current) throw new TRPCError({ code: 'NOT_FOUND' });
      if (current.status === 'withdrawn' || current.status === 'hired') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'This application can no longer be withdrawn.' });
      }
      await tx
        .update(jobApplications)
        .set({ status: 'withdrawn', updatedAt: new Date() })
        .where(eq(jobApplications.id, current.id));
      await tx.insert(jobApplicationEvents).values({
        applicationId: current.id,
        actorUserId: ctx.user.userId,
        fromStatus: current.status,
        toStatus: 'withdrawn',
      });
      return { id: current.id, status: 'withdrawn' as const };
    });
  }),

  trackerList: authedProcedure.query(async ({ ctx }) => {
    return db
      .select({
        jobId: jobs.id,
        title: jobs.title,
        employerName: jobs.employerName,
        province: jobs.province,
        city: jobs.city,
        applyMethod: jobs.applyMethod,
        jobStatus: jobs.status,
        expiresAt: jobs.expiresAt,
        closesAt: jobs.closesAt,
        stage: jobTracker.stage,
        note: jobTracker.note,
        updatedAt: jobTracker.updatedAt,
        applicationId: jobApplications.id,
        applicationStatus: jobApplications.status,
      })
      .from(jobTracker)
      .innerJoin(jobs, eq(jobs.id, jobTracker.jobId))
      .leftJoin(jobApplications, and(
        eq(jobApplications.jobId, jobTracker.jobId),
        eq(jobApplications.userId, jobTracker.userId),
      ))
      .where(and(eq(jobTracker.userId, ctx.user.userId), isNull(jobTracker.archivedAt)))
      .orderBy(desc(jobTracker.updatedAt));
  }),

  trackerSave: authedProcedure
    .input(z.object({
      jobId: z.string().uuid(),
      stage: z.enum(TRACKER_STAGES).default('saved'),
      note: z.string().trim().max(1000).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      const [job] = await db
        .select({ id: jobs.id, status: jobs.status })
        .from(jobs)
        .where(eq(jobs.id, input.jobId))
        .limit(1);
      if (!job || job.status === 'pending_review' || job.status === 'rejected') {
        throw new TRPCError({ code: 'NOT_FOUND' });
      }
      const now = new Date();
      const [row] = await db
        .insert(jobTracker)
        .values({ userId: ctx.user.userId, jobId: job.id, stage: input.stage, note: input.note ?? null })
        .onConflictDoUpdate({
          target: [jobTracker.userId, jobTracker.jobId],
          set: {
            stage: input.stage,
            ...(input.note !== undefined ? { note: input.note || null } : {}),
            archivedAt: null,
            updatedAt: now,
          },
        })
        .returning({ jobId: jobTracker.jobId, stage: jobTracker.stage });
      return row;
    }),

  trackerRemove: authedProcedure.input(jobIdInput).mutation(async ({ ctx, input }) => {
    await db
      .update(jobTracker)
      .set({ archivedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(jobTracker.userId, ctx.user.userId), eq(jobTracker.jobId, input.jobId)));
    return { ok: true };
  }),

  // ───────── Employer ─────────

  employerContext: authedProcedure.query(async ({ ctx }) => {
    const membership = await employerMembership(ctx.user.userId);
    return {
      membership,
      plans: featuredPlans(),
      payments: payeeConfig(),
      hires: membership ? { ...(await hireUsage(db, membership.organizationId)), freeHires: FREE_HIRES } : null,
      hireCreditPrice: hireCreditPrice(),
      freePilot: freePilot(),
    };
  }),

  requestHireCredits: authedProcedure
    .input(z.object({
      credits: z.number().int().min(1).max(20),
      provider: z.enum(MOMO_PROVIDERS),
      payerPhone: phone,
      transactionRef: z.string().trim().regex(/^[A-Za-z0-9.\-]{4,80}$/, 'Enter the transaction ID from your SMS'),
    }))
    .mutation(async ({ ctx, input }) => {
      const membership = await requireEmployer(ctx.user.userId);
      const price = hireCreditPrice();
      if (!price || !payeeConfig().enabled) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'HIRE_CREDIT_UNAVAILABLE' });
      }
      try {
        return await db.transaction(async (tx) => {
          const ref = await claimMomoReference(tx, input.provider, input.transactionRef);
          const [row] = await tx
            .insert(hireCreditPurchases)
            .values({
              organizationId: membership.organizationId,
              requestedByUserId: ctx.user.userId,
              credits: input.credits,
              amount: input.credits * price,
              provider: input.provider,
              payerPhone: input.payerPhone,
              transactionRef: ref,
            })
            .returning({ id: hireCreditPurchases.id, status: hireCreditPurchases.status, amount: hireCreditPurchases.amount });
          return row;
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'MOMO_REF_USED' });
        }
        throw error;
      }
    }),

  listMine: authedProcedure.query(async ({ ctx }) => {
    const membership = await requireEmployer(ctx.user.userId);
    const rows = await db
      .select({
        id: jobs.id,
        title: jobs.title,
        status: jobs.status,
        reviewNote: jobs.reviewNote,
        applyMethod: jobs.applyMethod,
        publishedAt: jobs.publishedAt,
        expiresAt: jobs.expiresAt,
        closesAt: jobs.closesAt,
        featuredUntil: jobs.featuredUntil,
        viewCount: jobs.viewCount,
        applyClickCount: jobs.applyClickCount,
        createdAt: jobs.createdAt,
      })
      .from(jobs)
      .where(eq(jobs.organizationId, membership.organizationId))
      .orderBy(desc(jobs.createdAt));

    const ids = rows.map((r) => r.id);
    const [applicantCounts, boosts] = ids.length
      ? await Promise.all([
          db
            .select({ jobId: jobApplications.jobId, total: count() })
            .from(jobApplications)
            .where(and(inArray(jobApplications.jobId, ids), confirmedAdult(jobApplications.userId)))
            .groupBy(jobApplications.jobId),
          db
            .select({
              id: jobBoosts.id,
              jobId: jobBoosts.jobId,
              planCode: jobBoosts.planCode,
              amount: jobBoosts.amount,
              status: jobBoosts.status,
              reviewNote: jobBoosts.reviewNote,
              createdAt: jobBoosts.createdAt,
            })
            .from(jobBoosts)
            .where(inArray(jobBoosts.jobId, ids))
            .orderBy(desc(jobBoosts.createdAt)),
        ])
      : [[], []];

    const countByJob = new Map(applicantCounts.map((c) => [c.jobId, Number(c.total)]));
    return rows.map((row) => ({
      ...row,
      applicantCount: countByJob.get(row.id) ?? 0,
      latestBoost: boosts.find((b) => b.jobId === row.id) ?? null,
    }));
  }),

  getForEdit: authedProcedure.input(idInput).query(async ({ ctx, input }) => {
    const membership = await requireEmployer(ctx.user.userId);
    await requireOwnJob(input.id, membership.organizationId);
    const [job] = await db.select().from(jobs).where(eq(jobs.id, input.id)).limit(1);
    if (!job) throw new TRPCError({ code: 'NOT_FOUND' });
    return job;
  }),

  create: authedProcedure.input(employerJobInput).mutation(async ({ ctx, input }) => {
    const membership = await requireEmployer(ctx.user.userId);
    refuseUnlessOpenToAll({ ...input, employerName: membership.organizationName });
    const now = new Date();
    const verified = membership.verificationStatus === 'verified';
    const [job] = await db
      .insert(jobs)
      .values({
        source: 'employer',
        organizationId: membership.organizationId,
        postedByUserId: ctx.user.userId,
        employerName: membership.organizationName,
        ...commonColumns(input),
        status: verified ? 'open' : 'pending_review',
        publishedAt: verified ? now : null,
        expiresAt: new Date(now.getTime() + LISTING_LIFETIME_DAYS * DAY_MS),
      })
      .returning({ id: jobs.id, status: jobs.status });
    return job;
  }),

  update: authedProcedure
    .input(z.object({ id: z.string().uuid(), job: employerJobInput }))
    .mutation(async ({ ctx, input }) => {
      const membership = await requireEmployer(ctx.user.userId);
      const existing = await requireOwnJob(input.id, membership.organizationId);
      if (existing.status === 'closed') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Closed jobs cannot be edited.' });
      }
      refuseUnlessOpenToAll({ ...input.job, employerName: membership.organizationName });
      const verified = membership.verificationStatus === 'verified';
      // Unverified organisations go back through review after an edit, so an
      // approved listing cannot be rewritten into something else.
      const nextStatus = verified && existing.status === 'open' ? 'open' : 'pending_review';
      const [job] = await db
        .update(jobs)
        .set({
          ...commonColumns(input.job),
          status: nextStatus,
          ...(nextStatus === 'pending_review' ? { publishedAt: null } : {}),
          reviewNote: null,
          updatedAt: new Date(),
        })
        .where(eq(jobs.id, input.id))
        .returning({ id: jobs.id, status: jobs.status });
      return job;
    }),

  close: authedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const membership = await requireEmployer(ctx.user.userId);
    await requireOwnJob(input.id, membership.organizationId);
    await db.update(jobs).set({ status: 'closed', updatedAt: new Date() }).where(eq(jobs.id, input.id));
    return { id: input.id, status: 'closed' as const };
  }),

  applicants: authedProcedure.input(jobIdInput).query(async ({ ctx, input }) => {
    const membership = await requireEmployer(ctx.user.userId);
    await requireOwnJob(input.jobId, membership.organizationId);
    const verified = membership.verificationStatus === 'verified';
    const rows = await db
      .select({
        id: jobApplications.id,
        applicantName: jobApplications.applicantName,
        applicantEmail: jobApplications.applicantEmail,
        applicantPhone: jobApplications.applicantPhone,
        coverNote: jobApplications.coverNote,
        cvLink: jobApplications.cvLink,
        profileSnapshot: jobApplications.profileSnapshot,
        status: jobApplications.status,
        createdAt: jobApplications.createdAt,
        talentId: talents.id,
      })
      .from(jobApplications)
      .leftJoin(talents, eq(talents.userId, jobApplications.userId))
      .where(and(eq(jobApplications.jobId, input.jobId), confirmedAdult(jobApplications.userId)))
      .orderBy(desc(jobApplications.createdAt));
    // The same rule as talent.getForEmployer, so the page never offers a CV that will not open.
    return rows.map((row) => ({ ...row, cvOpens: verified && row.talentId !== null && row.status !== 'withdrawn' && row.status !== 'not_selected' }));
  }),

  setApplicationStatus: authedProcedure
    .input(z.object({ applicationId: z.string().uuid(), status: z.enum(EMPLOYER_SETTABLE_STATUSES) }))
    .mutation(async ({ ctx, input }) => {
      const membership = await requireEmployer(ctx.user.userId);
      return db.transaction(async (tx) => {
        const [current] = await tx
          .select({ id: jobApplications.id, status: jobApplications.status, organizationId: jobs.organizationId, applicantUserId: jobApplications.userId })
          .from(jobApplications)
          .innerJoin(jobs, eq(jobs.id, jobApplications.jobId))
          .where(eq(jobApplications.id, input.applicationId))
          .limit(1);
        if (!current || current.organizationId !== membership.organizationId) {
          throw new TRPCError({ code: 'NOT_FOUND' });
        }
        // PDR-0037: an applicant who has not confirmed their age is hidden from employers,
        // so the employer cannot progress or hire them either.
        const [applicantConfirmed] = await tx
          .select({ userId: ageConfirmations.userId })
          .from(ageConfirmations)
          .where(eq(ageConfirmations.userId, current.applicantUserId))
          .limit(1);
        if (!applicantConfirmed) throw new TRPCError({ code: 'NOT_FOUND' });
        if (current.status === 'withdrawn') {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'The applicant withdrew this application.' });
        }
        if (current.status === input.status) return { id: current.id, status: current.status };
        if (input.status === 'hired') {
          // PDR-0021 §3: two free hires, then confirmed hire credit. Locked per
          // organisation so two simultaneous hires cannot both use the last one.
          await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${membership.organizationId}))`);
          const usage = await hireUsage(tx, membership.organizationId);
          // Re-hiring someone already counted costs nothing more.
          if (!freePilot() && !(await wasEverHired(tx, current.id)) && usage.used >= usage.allowance) {
            throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'HIRE_LIMIT' });
          }
        }
        await tx
          .update(jobApplications)
          .set({ status: input.status, updatedAt: new Date() })
          .where(eq(jobApplications.id, current.id));
        await tx.insert(jobApplicationEvents).values({
          applicationId: current.id,
          actorUserId: ctx.user.userId,
          fromStatus: current.status,
          toStatus: input.status,
        });
        return { id: current.id, status: input.status };
      });
    }),

  requestFeatured: authedProcedure
    .input(z.object({
      jobId: z.string().uuid(),
      planCode: z.enum(['featured_7', 'featured_30']),
      provider: z.enum(MOMO_PROVIDERS),
      payerPhone: phone,
      transactionRef: z.string().trim().regex(/^[A-Za-z0-9.\-]{4,80}$/, 'Enter the transaction ID from your SMS'),
    }))
    .mutation(async ({ ctx, input }) => {
      const membership = await requireEmployer(ctx.user.userId);
      const job = await requireOwnJob(input.jobId, membership.organizationId);
      if (job.status !== 'open' && job.status !== 'pending_review') {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only live or in-review jobs can be featured.' });
      }
      const payments = payeeConfig();
      if (!payments.enabled) {
        throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'Featured payments are not available yet.' });
      }
      const plan = featuredPlans().find((p) => p.code === input.planCode);
      if (!plan) throw new TRPCError({ code: 'BAD_REQUEST' });

      const [pending] = await db
        .select({ id: jobBoosts.id })
        .from(jobBoosts)
        .where(and(eq(jobBoosts.jobId, job.id), eq(jobBoosts.status, 'pending')))
        .limit(1);
      if (pending) {
        throw new TRPCError({ code: 'CONFLICT', message: 'A payment for this job is already awaiting confirmation.' });
      }

      try {
        return await db.transaction(async (tx) => {
          const ref = await claimMomoReference(tx, input.provider, input.transactionRef);
          const [boost] = await tx
            .insert(jobBoosts)
            .values({
              jobId: job.id,
              organizationId: membership.organizationId,
              requestedByUserId: ctx.user.userId,
              planCode: plan.code,
              days: plan.days,
              amount: plan.amount,
              provider: input.provider,
              payerPhone: input.payerPhone,
              transactionRef: ref,
            })
            .returning({ id: jobBoosts.id, status: jobBoosts.status });
          return boost;
        });
      } catch (error) {
        if (isUniqueViolation(error)) {
          throw new TRPCError({ code: 'CONFLICT', message: 'MOMO_REF_USED' });
        }
        throw error;
      }
    }),

  // ───────── Admin ─────────

  adminQueue: adminProcedure.query(async () => {
    const [pendingJobs, pendingBoosts, curated] = await Promise.all([
      db
        .select({
          id: jobs.id,
          title: jobs.title,
          employerName: jobs.employerName,
          description: jobs.description,
          requirements: jobs.requirements,
          skills: jobs.skills,
          reviewNote: jobs.reviewNote,
          applyMethod: jobs.applyMethod,
          applyUrl: jobs.applyUrl,
          applyEmail: jobs.applyEmail,
          createdAt: jobs.createdAt,
          verificationStatus: organizations.verificationStatus,
          contactEmail: organizations.contactEmail,
          contactPhone: organizations.contactPhone,
        })
        .from(jobs)
        .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
        .where(eq(jobs.status, 'pending_review'))
        .orderBy(asc(jobs.createdAt)),
      db
        .select({
          id: jobBoosts.id,
          jobId: jobBoosts.jobId,
          jobTitle: jobs.title,
          employerName: jobs.employerName,
          planCode: jobBoosts.planCode,
          days: jobBoosts.days,
          amount: jobBoosts.amount,
          currency: jobBoosts.currency,
          provider: jobBoosts.provider,
          payerPhone: jobBoosts.payerPhone,
          transactionRef: jobBoosts.transactionRef,
          createdAt: jobBoosts.createdAt,
        })
        .from(jobBoosts)
        .innerJoin(jobs, eq(jobs.id, jobBoosts.jobId))
        .where(eq(jobBoosts.status, 'pending'))
        .orderBy(asc(jobBoosts.createdAt)),
      db
        .select({
          id: jobs.id,
          title: jobs.title,
          employerName: jobs.employerName,
          sourceName: jobs.sourceName,
          status: jobs.status,
          expiresAt: jobs.expiresAt,
          applyClickCount: jobs.applyClickCount,
          reviewNote: jobs.reviewNote,
          sourceCheckedAt: jobs.sourceCheckedAt,
          sourceAttemptedAt: jobs.sourceAttemptedAt,
          sourceMisses: jobs.sourceMisses,
        })
        .from(jobs)
        .where(eq(jobs.source, 'curated'))
        .orderBy(desc(jobs.createdAt))
        .limit(100),
    ]);
    const pendingHireCredits = await db
      .select({
        id: hireCreditPurchases.id,
        organizationName: organizations.name,
        credits: hireCreditPurchases.credits,
        amount: hireCreditPurchases.amount,
        currency: hireCreditPurchases.currency,
        provider: hireCreditPurchases.provider,
        payerPhone: hireCreditPurchases.payerPhone,
        transactionRef: hireCreditPurchases.transactionRef,
        createdAt: hireCreditPurchases.createdAt,
      })
      .from(hireCreditPurchases)
      .innerJoin(organizations, eq(organizations.id, hireCreditPurchases.organizationId))
      .where(eq(hireCreditPurchases.status, 'pending'))
      .orderBy(asc(hireCreditPurchases.createdAt));
    return { pendingJobs: pendingJobs.map(({ reviewNote, skills, ...job }) => ({ ...job, doubt: doubtAbout({ ...job, skills, reviewNote }) })), pendingBoosts, curated, pendingHireCredits };
  }),

  adminReviewJob: adminProcedure
    .input(z.object({
      id: z.string().uuid(),
      decision: z.enum(['approve', 'reject']),
      note: z.string().trim().max(500).optional(),
      /** PDR-0074: the admin was shown the doubtful words and says they are about the work, not about who may apply. */
      openToAll: z.literal(true).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return db.transaction(async (tx) => {
        const now = new Date();
        let doubt: string | null = null;
        if (input.decision === 'approve') {
          const [waiting] = await tx.select({ title: jobs.title, employerName: jobs.employerName, description: jobs.description, requirements: jobs.requirements, skills: jobs.skills, reviewNote: jobs.reviewNote }).from(jobs).where(and(eq(jobs.id, input.id), eq(jobs.status, 'pending_review'))).for('update').limit(1);
          doubt = waiting ? doubtAbout(waiting) : null;
          if (doubt !== null && !input.openToAll) throw new TRPCError({ code: 'BAD_REQUEST', message: `JOB_SHUTS_PEOPLE_OUT: ${doubt}` });
        }
        const [job] = await tx
          .update(jobs)
          .set(input.decision === 'approve'
            ? {
                status: 'open',
                // A job that was only held goes back with the dates it had.
                publishedAt: sql`coalesce(${jobs.publishedAt}, now())`,
                expiresAt: sql`case when ${jobs.publishedAt} is null or ${jobs.expiresAt} <= now() then now() + make_interval(days => ${LISTING_LIFETIME_DAYS}) else ${jobs.expiresAt} end`,
                reviewNote: null,
                updatedAt: now,
              }
            : { status: 'rejected', reviewNote: input.note ?? null, updatedAt: now })
          .where(and(eq(jobs.id, input.id), eq(jobs.status, 'pending_review')))
          .returning({ id: jobs.id, status: jobs.status });
        if (!job) throw new TRPCError({ code: 'CONFLICT', message: 'This job is no longer awaiting review.' });
        await tx.insert(jobAuditLog).values({
          actorUserId: ctx.user.userId,
          action: `job.${input.decision}`,
          entityType: 'job',
          entityId: job.id,
          detail: doubt !== null ? { openToAll: doubt, ...(input.note ? { note: input.note } : {}) } : input.note ? { note: input.note } : null,
        });
        return job;
      });
    }),

  adminReviewBoost: adminProcedure
    .input(z.object({
      id: z.string().uuid(),
      decision: z.enum(['confirm', 'reject']),
      note: z.string().trim().max(500).optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      return db.transaction(async (tx) => {
        const now = new Date();
        const [boost] = await tx
          .update(jobBoosts)
          .set({
            status: input.decision === 'confirm' ? 'confirmed' : 'rejected',
            reviewedByUserId: ctx.user.userId,
            reviewedAt: now,
            reviewNote: input.note ?? null,
            updatedAt: now,
          })
          .where(and(eq(jobBoosts.id, input.id), eq(jobBoosts.status, 'pending')))
          .returning({ id: jobBoosts.id, jobId: jobBoosts.jobId, days: jobBoosts.days, status: jobBoosts.status });
        if (!boost) throw new TRPCError({ code: 'CONFLICT', message: 'This payment is no longer pending.' });

        if (boost.status === 'confirmed') {
          // Stack on any remaining Featured time rather than overwrite it.
          await tx
            .update(jobs)
            .set({
              featuredUntil: sql`greatest(coalesce(${jobs.featuredUntil}, now()), now()) + make_interval(days => ${boost.days})`,
              updatedAt: now,
            })
            .where(eq(jobs.id, boost.jobId));
        }
        await tx.insert(jobAuditLog).values({
          actorUserId: ctx.user.userId,
          action: `boost.${input.decision}`,
          entityType: 'job_boost',
          entityId: boost.id,
          detail: input.note ? { note: input.note } : null,
        });
        return boost;
      });
    }),

  adminReviewHireCredit: adminProcedure
    .input(z.object({ id: z.string().uuid(), decision: z.enum(['confirm', 'reject']), note: z.string().trim().max(500).optional() }))
    .mutation(async ({ ctx, input }) => {
      return db.transaction(async (tx) => {
        const now = new Date();
        const [row] = await tx
          .update(hireCreditPurchases)
          .set({
            status: input.decision === 'confirm' ? 'confirmed' : 'rejected',
            reviewedByUserId: ctx.user.userId,
            reviewedAt: now,
            reviewNote: input.note ?? null,
            updatedAt: now,
          })
          .where(and(eq(hireCreditPurchases.id, input.id), eq(hireCreditPurchases.status, 'pending')))
          .returning({ id: hireCreditPurchases.id, status: hireCreditPurchases.status, credits: hireCreditPurchases.credits });
        if (!row) throw new TRPCError({ code: 'CONFLICT', message: 'NO_LONGER_PENDING' });
        await tx.insert(jobAuditLog).values({
          actorUserId: ctx.user.userId,
          action: `hire_credit.${input.decision}`,
          entityType: 'hire_credit_purchase',
          entityId: row.id,
          detail: input.note ? { note: input.note } : null,
        });
        return row;
      });
    }),

  adminCreateCurated: adminProcedure.input(curatedJobInput).mutation(async ({ ctx, input }) => {
    const job = await publishCurated(ctx.user.userId, input);
    startDetails(null);
    return job;
  }),

  /**
   * Publishes the drafts an admin was just shown and agreed to, exactly as drafted (PDR-0040).
   * Only drafts with nothing to check: any warning, a passed deadline or an old draft is left
   * for the form. What was skipped is reported, never hidden.
   */
  adminPublishReady: adminProcedure
    .input(z.object({ posts: z.array(z.object({ id: z.string().uuid(), index: z.number().int().min(0).max(49) })).min(1).max(PUBLISH_READY_MAX) }))
    .mutation(async ({ ctx, input }) => {
      const rows = await db.select().from(jobDrafts).where(and(inArray(jobDrafts.id, input.posts.map((post) => post.id)), eq(jobDrafts.status, 'pending')));
      const byId = new Map(rows.map((row) => [row.id, row]));
      const result = { published: 0, left: 0 };
      for (const { id, index } of input.posts) {
        const row = byId.get(id);
        const draft = row && Array.isArray(row.drafts) ? (row.drafts as VacancyDraft[])[index] : undefined;
        if (!row || !draft || !readyToPublish(draft, row.createdAt)) {
          result.left += 1;
          continue;
        }
        // Each post stands alone: one that cannot be published never hides that others were.
        try {
          await publishCurated(ctx.user.userId, curatedJobInput.parse(fromDraft(row, draft, index)), true);
          result.published += 1;
        } catch (error) {
          if (!(error instanceof TRPCError) && !(error instanceof z.ZodError)) console.error('[jobs.adminPublishReady]', id, index, error);
          result.left += 1;
        }
      }
      if (result.published > 0) startDetails(null);
      return result;
    }),

  /** PDR-0065: an admin has opened the linked document and says whether members see it, on every job of that advert. */
  adminShowDocument: adminProcedure.input(z.object({ id: z.string().uuid(), show: z.boolean() }).strict()).mutation(async ({ ctx, input }) => {
    return db.transaction(async (tx) => {
      const [job] = await tx.select({ detailsUrl: jobs.detailsUrl, sourceUrl: jobs.sourceUrl }).from(jobs).where(eq(jobs.id, input.id)).limit(1);
      if (!job?.detailsUrl || !job.sourceUrl) throw new TRPCError({ code: 'NOT_FOUND' });
      const rows = await tx.update(jobs).set({ detailsUrlShown: input.show, updatedAt: new Date() })
        .where(and(eq(jobs.sourceUrl, job.sourceUrl), eq(jobs.detailsUrl, job.detailsUrl))).returning({ id: jobs.id });
      await tx.insert(jobAuditLog).values(rows.map((row) => ({ actorUserId: ctx.user.userId, action: input.show ? 'job.document_show' : 'job.document_hide', entityType: 'job', entityId: row.id, detail: { url: job.detailsUrl } })));
      return { jobs: rows.length };
    });
  }),

  adminClose: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    return db.transaction(async (tx) => {
      const [job] = await tx
        .update(jobs)
        .set({ status: 'closed', updatedAt: new Date() })
        .where(eq(jobs.id, input.id))
        .returning({ id: jobs.id, status: jobs.status });
      if (!job) throw new TRPCError({ code: 'NOT_FOUND' });
      await tx.insert(jobAuditLog).values({
        actorUserId: ctx.user.userId,
        action: 'job.close',
        entityType: 'job',
        entityId: job.id,
        detail: null,
      });
      return job;
    });
  }),
});
