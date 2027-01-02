// PDR-0033 step 1: QuickWork availability, tasks and talent cards.
// Only vetted talent who have signed the current pledge can list their time or
// see open tasks. Any signed-in member can post a task and browse talent cards.
// Visitors see nothing. Every rule is enforced here, not in the page (SEC-004).
import { shutsPeopleOut } from '../lib/openToAll.js';
import { belowMinimum } from '../lib/quickworkAgreement.js';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, gte, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { careerRoles, pledgeSignatures, quickworkAvailability, quickworkTasks, talents } from '../../db/schema.js';
import { confirmedAdult, requireAdult } from '../lib/ageGate.js';
import { JOB_CATEGORIES, ZAMBIA_PROVINCES } from '../lib/jobsCatalog.js';
import { hasAtMostTwoDecimals } from '../lib/kwacha.js';
import { lusakaToday } from '../lib/lusakaDate.js';
import { approvedPhotoSha, photoUrlOrNull } from '../lib/talentPhoto.js';
import { refuseContact, taskTaken } from '../lib/quickOffer.js';
import { cardSamples, standingOf, withUrls } from '../lib/quickworkShowcase.js';
import { requirePledge } from '../lib/requirePledge.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';
import { authedProcedure, router } from '../trpc.js';

const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
const PAGE_SIZE = 24;
export const MAX_OPEN_TASKS = 20;
export const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
/** Kwacha with at most two decimals, stored as whole ngwee. */
export const kwacha = z.number().positive().max(1_000_000).refine(hasAtMostTwoDecimals, 'At most two decimals');
export const toNgwee = (value: number) => Math.round(value * 100);
/** A real calendar date between 2000 and 2100: "2026-02-30" and "0000-01-01" are refused. */
export const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const [year, month, day] = value.split('-').map(Number) as [number, number, number];
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return year >= 2000 && year <= 2100 && parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}, 'Not a date');
/** Postgres cannot store a NUL character; refuse it as bad input rather than failing later. */
const noNul = (value: string) => !value.includes('\u0000');
export const text = (min: number, max: number) => z.string().trim().min(min).max(max).refine(noNul, 'Contains a character that cannot be saved');
export const shortText = (max: number) => text(2, max);
const today = () => lusakaToday();

const listingInput = z
  .object({
    offer: shortText(160),
    category: z.enum(JOB_CATEGORIES),
    categoryDetail: shortText(60).nullish(),
    skills: z.array(text(1, 60)).max(12).default([]),
    windows: z
      .array(z.object({ day: z.enum(DAYS), from: time, to: time }).refine((window) => window.from < window.to, 'Ends before it starts'))
      .min(1)
      .max(14),
    availableFrom: isoDate.nullish(),
    availableUntil: isoDate.nullish(),
    rate: kwacha,
    rateUnit: z.enum(['hour', 'day', 'job']),
    minHours: z.number().int().min(1).max(744).nullish(),
    maxHours: z.number().int().min(1).max(744).nullish(),
    province: z.enum(ZAMBIA_PROVINCES).nullish(),
    town: text(0, 120).nullish(),
    onSite: z.boolean(),
    remote: z.boolean(),
  })
.refine((input) => input.category !== 'other' || input.categoryDetail, { message: 'Say what kind of work it is', path: ['categoryDetail'] })
  .refine((input) => input.onSite || input.remote, { message: 'Choose on site, remote or both', path: ['onSite'] })
  .refine((input) => !input.onSite || input.province, { message: 'Where can you work on site?', path: ['province'] })
  .refine((input) => !input.minHours || !input.maxHours || input.maxHours >= input.minHours, { message: 'Most hours is below fewest', path: ['maxHours'] })
  .refine((input) => !input.availableFrom || !input.availableUntil || input.availableUntil >= input.availableFrom, { message: 'Ends before it starts', path: ['availableUntil'] });

const taskInput = z
  .object({
    title: shortText(160),
    details: text(20, 4000),
    doneMeans: text(10, 600),
    category: z.enum(JOB_CATEGORIES),
    categoryDetail: shortText(60).nullish(),
    province: z.enum(ZAMBIA_PROVINCES).nullish(),
    town: text(0, 120).nullish(),
    remote: z.boolean(),
    startsOn: isoDate,
    hours: z.number().int().min(1).max(744),
    budget: kwacha,
    budgetUnit: z.enum(['hour', 'day', 'job']),
  })
.refine((input) => input.category !== 'other' || input.categoryDetail, { message: 'Say what kind of work it is', path: ['categoryDetail'] })
  .refine((input) => input.remote || input.province, { message: 'Where is the work?', path: ['province'] })
  .refine((input) => input.startsOn >= today(), { message: 'Choose today or a later date', path: ['startsOn'] });

/** Why a member can or cannot take part as QuickWork talent. */
async function talentStanding(userId: string) {
  const [talent] = await db
    .select({ id: talents.id, vettingStatus: talents.vettingStatus })
    .from(talents)
    .where(eq(talents.userId, userId))
    .limit(1);
  if (!talent) return { talentId: null, reason: 'QW_NEEDS_PROFILE' as const };
  if (talent.vettingStatus !== 'vetted') return { talentId: talent.id, reason: 'QW_NEEDS_VETTING' as const };
  const [signed] = await db
    .select({ id: pledgeSignatures.id })
    .from(pledgeSignatures)
    .where(and(eq(pledgeSignatures.userId, userId), eq(pledgeSignatures.version, PLEDGE_VERSION)))
    .limit(1);
  if (!signed) return { talentId: talent.id, reason: 'PLEDGE_REQUIRED' as const };
  return { talentId: talent.id, reason: null };
}

export async function requireQuickworkTalent(userId: string): Promise<string> {
  const standing = await talentStanding(userId);
  if (standing.reason) throw new TRPCError({ code: 'FORBIDDEN', message: standing.reason });
  return standing.talentId!;
}

const listingColumns = {
  id: quickworkAvailability.id,
  offer: quickworkAvailability.offer,
  category: quickworkAvailability.category,
  categoryDetail: quickworkAvailability.categoryDetail,
  skills: quickworkAvailability.skills,
  windows: quickworkAvailability.windows,
  availableFrom: quickworkAvailability.availableFrom,
  availableUntil: quickworkAvailability.availableUntil,
  rateNgwee: quickworkAvailability.rateNgwee,
  rateUnit: quickworkAvailability.rateUnit,
  minHours: quickworkAvailability.minHours,
  maxHours: quickworkAvailability.maxHours,
  province: quickworkAvailability.province,
  town: quickworkAvailability.town,
  onSite: quickworkAvailability.onSite,
  remote: quickworkAvailability.remote,
  status: quickworkAvailability.status,
  updatedAt: quickworkAvailability.updatedAt,
};

const taskColumns = {
  id: quickworkTasks.id,
  title: quickworkTasks.title,
  details: quickworkTasks.details,
  doneMeans: quickworkTasks.doneMeans,
  category: quickworkTasks.category,
  categoryDetail: quickworkTasks.categoryDetail,
  province: quickworkTasks.province,
  town: quickworkTasks.town,
  remote: quickworkTasks.remote,
  startsOn: quickworkTasks.startsOn,
  hours: quickworkTasks.hours,
  budgetNgwee: quickworkTasks.budgetNgwee,
  budgetUnit: quickworkTasks.budgetUnit,
  status: quickworkTasks.status,
  createdAt: quickworkTasks.createdAt,
};

const browseInput = z.object({
  category: z.enum(JOB_CATEGORIES).optional(),
  /** Typed when the type is "other". */
  work: text(0, 60).optional(),
  province: z.enum(ZAMBIA_PROVINCES).optional(),
  remote: z.boolean().optional(),
  page: z.number().int().min(1).max(200).default(1),
});

/**
 * The type of work asked for. Words typed under "other" are looked for in every type, because the same work may be
 * listed under a named one: each word must appear in what the person wrote about the work.
 */
function workFilters(input: { category?: string; work?: string }, category: PgColumn, words: SQL): SQL[] {
  if (!input.category) return [];
  const typed = input.category === 'other' ? (input.work ?? '').split(/[\s,;]+/).filter(Boolean) : [];
  if (typed.length === 0) return [eq(category, input.category)];
  return typed.map((word) => sql`${words} ilike ${`%${word.replace(/[\\%_]/g, (match) => `\\${match}`)}%`}`);
}

/** PDR-0074: no task chooses people by sex, age, marriage, faith, tribe, looks or HIV status. */
function refuseUnlessOpenToAll(task: { title: string; categoryDetail?: string | null; details: string; doneMeans?: string | null }) {
  const words = shutsPeopleOut({ title: task.title, description: [task.categoryDetail, task.details].filter(Boolean).join('\n'), requirements: task.doneMeans });
  if (words !== null) throw new TRPCError({ code: 'BAD_REQUEST', message: `QW_SHUTS_PEOPLE_OUT: ${words}` });
}

export const quickworkRouter = router({
  /** The caller's standing as QuickWork talent, and their listing if they have one. */
  myListing: authedProcedure.query(async ({ ctx }) => {
    const standing = await talentStanding(ctx.user.userId);
    const [listing] = standing.talentId
      ? await db.select(listingColumns).from(quickworkAvailability).where(eq(quickworkAvailability.talentId, standing.talentId)).limit(1)
      : [];
    return { eligible: standing.reason === null, reason: standing.reason, listing: listing ?? null };
  }),

  /** Creates or updates the caller's availability. Verified, pledged talent only. */
  saveListing: authedProcedure.input(listingInput).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    const talentId = await requireQuickworkTalent(ctx.user.userId);
    refuseContact(input.offer, input.categoryDetail, input.town, ...input.skills);
    const values = {
      offer: input.offer,
      category: input.category,
      categoryDetail: input.category === 'other' ? input.categoryDetail! : null,
      skills: [...new Set(input.skills)],
      windows: input.windows,
      availableFrom: input.availableFrom ?? null,
      availableUntil: input.availableUntil ?? null,
      rateNgwee: toNgwee(input.rate),
      rateUnit: input.rateUnit,
      minHours: input.minHours ?? null,
      maxHours: input.maxHours ?? null,
      province: input.province ?? null,
      town: input.town?.trim() || null,
      onSite: input.onSite,
      remote: input.remote,
      updatedAt: new Date(),
    };
    const [row] = await db
      .insert(quickworkAvailability)
      .values({ talentId, userId: ctx.user.userId, ...values })
      .onConflictDoUpdate({ target: quickworkAvailability.talentId, set: values })
      .returning(listingColumns);
    return row!;
  }),

  /** Pause or resume. Pausing keeps the listing and its history; resuming needs standing again. */
  setListingStatus: authedProcedure.input(z.object({ status: z.enum(['active', 'paused']) })).mutation(async ({ ctx, input }) => {
    if (input.status === 'active') await requireAdult(ctx.user.userId);
    const talentId = input.status === 'active'
      ? await requireQuickworkTalent(ctx.user.userId)
      : (await talentStanding(ctx.user.userId)).talentId;
    if (!talentId) throw new TRPCError({ code: 'NOT_FOUND' });
    const [row] = await db
      .update(quickworkAvailability)
      .set({ status: input.status, updatedAt: new Date() })
      .where(and(eq(quickworkAvailability.talentId, talentId), eq(quickworkAvailability.userId, ctx.user.userId)))
      .returning({ status: quickworkAvailability.status });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    return row;
  }),

  /**
   * Talent cards for signed-in members. Only active listings of talent who are
   * still vetted, and not past their end date. No contact details, no earnings.
   */
  browseTalent: authedProcedure.input(browseInput).query(async ({ ctx, input }) => {
    await requirePledge(ctx.user.userId);
    const filters: SQL[] = [
      eq(quickworkAvailability.status, 'active'),
      eq(talents.vettingStatus, 'vetted'),
      // Only talent who have signed the current pledge are shown (PDR-0033 §1).
      sql`exists (select 1 from pledge_signatures p where p.user_id = ${quickworkAvailability.userId} and p.version = ${PLEDGE_VERSION})`,
      or(isNull(quickworkAvailability.availableUntil), gte(quickworkAvailability.availableUntil, today()))!,
    ];
    filters.push(...workFilters(input, quickworkAvailability.category, sql`concat_ws(' ', ${quickworkAvailability.categoryDetail}, ${quickworkAvailability.offer}, (select string_agg(skill, ' ') from jsonb_array_elements_text(${quickworkAvailability.skills}) skill))`));
    if (input.province) filters.push(or(eq(quickworkAvailability.province, input.province), eq(quickworkAvailability.remote, true))!);
    if (input.remote) filters.push(eq(quickworkAvailability.remote, true));
    filters.push(confirmedAdult(talents.userId));
    const where = and(...filters);
    const [rows, [{ total = 0 } = {}]] = await Promise.all([
      db
        .select({
          ...listingColumns,
          talentId: talents.id,
          name: talents.name,
          roleName: careerRoles.name,
          photoSha: approvedPhotoSha(talents.id),
          standing: standingOf(talents.id),
          samples: cardSamples(talents.id),
          isMine: sql<boolean>`${talents.userId} = ${ctx.user.userId}`,
        })
        .from(quickworkAvailability)
        .innerJoin(talents, eq(talents.id, quickworkAvailability.talentId))
        .leftJoin(careerRoles, eq(careerRoles.id, talents.roleId))
        .where(where)
        .orderBy(desc(quickworkAvailability.updatedAt), asc(quickworkAvailability.id))
        .limit(PAGE_SIZE)
        .offset((input.page - 1) * PAGE_SIZE),
      db.select({ total: count() }).from(quickworkAvailability).innerJoin(talents, eq(talents.id, quickworkAvailability.talentId)).where(where),
    ]);
    return {
      total: Number(total),
      page: input.page,
      pageSize: PAGE_SIZE,
      // Every card here is live, so an approved photo is visible to any signed-in member (PDR-0035).
      items: rows.map(({ status: _status, photoSha, samples, ...row }) => ({ ...row, samples: withUrls(samples), photoUrl: photoUrlOrNull(row.talentId, photoSha), verified: true as const })),
    };
  }),

  /** Any signed-in member can post a task. */
  createTask: authedProcedure.input(taskInput).mutation(async ({ ctx, input }) => {
    // Checked before the transaction opens: the gate reads on the pool, and taking a second
    // connection from inside a transaction can exhaust the pool and stall concurrent requests.
    await requireAdult(ctx.user.userId);
    await requirePledge(ctx.user.userId);
    refuseContact(input.title, input.categoryDetail, input.details, input.doneMeans, input.town);
    refuseUnlessOpenToAll(input);
    if (belowMinimum(input.budget, input.budgetUnit, input.hours)) throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'QW_TASK_MIN' });
    return db.transaction(async (tx) => {
      // Serialised per member, so parallel requests cannot pass the cap together.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`qw-tasks:${ctx.user.userId}`}))`);
      const [{ open = 0 } = {}] = await tx
        .select({ open: count() })
        .from(quickworkTasks)
        .where(and(eq(quickworkTasks.clientUserId, ctx.user.userId), eq(quickworkTasks.status, 'open')));
      if (Number(open) >= MAX_OPEN_TASKS) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'QW_TOO_MANY_TASKS' });
      const [row] = await tx
        .insert(quickworkTasks)
        .values({
          clientUserId: ctx.user.userId,
          title: input.title,
          details: input.details,
          doneMeans: input.doneMeans,
          category: input.category,
          categoryDetail: input.category === 'other' ? input.categoryDetail! : null,
          province: input.province ?? null,
          town: input.town?.trim() || null,
          remote: input.remote,
          startsOn: input.startsOn,
          hours: input.hours,
          budgetNgwee: toNgwee(input.budget),
          budgetUnit: input.budgetUnit,
        })
        .returning(taskColumns);
      return row!;
    });
  }),

  myTasks: authedProcedure.query(({ ctx }) =>
    db.select({ ...taskColumns, canReopen: sql<boolean>`${quickworkTasks.status} = 'closed' and ${quickworkTasks.startsOn} >= ${today()}::date and not ${taskTaken(quickworkTasks.id)}` }).from(quickworkTasks).where(eq(quickworkTasks.clientUserId, ctx.user.userId)).orderBy(desc(quickworkTasks.createdAt)).limit(100)),

  closeTask: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    const [row] = await db
      .update(quickworkTasks)
      .set({ status: 'closed', updatedAt: new Date() })
      .where(and(eq(quickworkTasks.id, input.id), eq(quickworkTasks.clientUserId, ctx.user.userId), eq(quickworkTasks.status, 'open')))
      .returning({ id: quickworkTasks.id, status: quickworkTasks.status });
    if (!row) throw new TRPCError({ code: 'NOT_FOUND' });
    return row;
  }),

  /** Puts a closed task back up, for example when an agreement was cancelled and the work still needs someone. */
  reopenTask: authedProcedure.input(z.object({ id: z.string().uuid() })).mutation(async ({ ctx, input }) => {
    await requireAdult(ctx.user.userId);
    await requirePledge(ctx.user.userId);
    return db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`qw-tasks:${ctx.user.userId}`}))`);
      const [task] = await tx.select({ id: quickworkTasks.id, title: quickworkTasks.title, categoryDetail: quickworkTasks.categoryDetail, details: quickworkTasks.details, doneMeans: quickworkTasks.doneMeans, startsOn: quickworkTasks.startsOn, taken: sql<boolean>`${taskTaken(quickworkTasks.id)}` }).from(quickworkTasks)
        .where(and(eq(quickworkTasks.id, input.id), eq(quickworkTasks.clientUserId, ctx.user.userId), eq(quickworkTasks.status, 'closed'))).for('update').limit(1);
      if (!task || task.taken || task.startsOn < today()) throw new TRPCError({ code: 'NOT_FOUND' });
      refuseUnlessOpenToAll(task);
      const [{ open = 0 } = {}] = await tx.select({ open: count() }).from(quickworkTasks).where(and(eq(quickworkTasks.clientUserId, ctx.user.userId), eq(quickworkTasks.status, 'open')));
      if (Number(open) >= MAX_OPEN_TASKS) throw new TRPCError({ code: 'TOO_MANY_REQUESTS', message: 'QW_TOO_MANY_TASKS' });
      await tx.update(quickworkTasks).set({ status: 'open', updatedAt: new Date() }).where(eq(quickworkTasks.id, task.id));
      return { id: task.id, status: 'open' as const };
    });
  }),

  /** Open tasks, for verified, pledged talent only. Client identity is not shown before booking. */
  browseTasks: authedProcedure.input(browseInput).query(async ({ ctx, input }) => {
    await requireQuickworkTalent(ctx.user.userId);
    const filters: SQL[] = [eq(quickworkTasks.status, 'open'), gte(quickworkTasks.startsOn, today())];
    filters.push(...workFilters(input, quickworkTasks.category, sql`concat_ws(' ', ${quickworkTasks.categoryDetail}, ${quickworkTasks.title}, ${quickworkTasks.details})`));
    if (input.province) filters.push(or(eq(quickworkTasks.province, input.province), eq(quickworkTasks.remote, true))!);
    if (input.remote) filters.push(eq(quickworkTasks.remote, true));
    filters.push(confirmedAdult(quickworkTasks.clientUserId));
    const where = and(...filters);
    const [rows, [{ total = 0 } = {}]] = await Promise.all([
      db.select(taskColumns).from(quickworkTasks).where(where).orderBy(asc(quickworkTasks.startsOn), desc(quickworkTasks.createdAt)).limit(PAGE_SIZE).offset((input.page - 1) * PAGE_SIZE),
      db.select({ total: count() }).from(quickworkTasks).where(where),
    ]);
    return { total: Number(total), page: input.page, pageSize: PAGE_SIZE, items: rows };
  }),
});

