// The one definition of "which talent an employer can see" and how it is filtered. Used by the
// employer talent search (talent.search) and by saved employer search profiles (employerSearch), so the
// two cannot drift. Every result is discoverable: vetted, opted in to employers, and an adult (PDR-0035).
import { and, count, desc, asc, eq, ilike, inArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../db/connection.js';
import { talents } from '../../db/schema.js';
import { confirmedAdult } from './ageGate.js';
import { SENIORITIES, ZAMBIA_PROVINCES } from './jobsCatalog.js';
import { TALENT_AVAILABILITY, TALENT_LANGUAGES, TALENT_PAGE_SIZE } from './talentCatalog.js';
import { approvedPhotoSha, photoUrlOrNull } from './talentPhoto.js';

/** The filter vocabulary shared by live search and saved profiles. Every field is optional. */
export const talentSearchFilters = z.object({
  q: z.string().trim().max(120).optional(),
  provinces: z.array(z.enum(ZAMBIA_PROVINCES)).max(10).optional(),
  seniorities: z.array(z.enum(SENIORITIES)).max(5).optional(),
  availability: z.array(z.enum(TALENT_AVAILABILITY)).max(4).optional(),
  languages: z.array(z.enum(TALENT_LANGUAGES)).max(12).optional(),
});
export type TalentSearchFilters = z.infer<typeof talentSearchFilters>;

/**
 * What a saved employer profile may hold: no unknown fields, and at least one criterion, so a profile never
 * silently matches every discoverable talent.
 */
export const savedTalentSearchFilters = talentSearchFilters
  .strict()
  .refine((filters) => criteriaUsed(filters).length > 0, { message: 'AT_LEAST_ONE_CRITERION' });

/** Criteria names, in the order they are shown to an employer. */
export const CRITERIA = ['keyword', 'province', 'seniority', 'availability', 'language'] as const;
export type Criterion = (typeof CRITERIA)[number];

/** Which criteria a filter set uses. Each result matches every criterion listed here. */
export function criteriaUsed(filters: TalentSearchFilters): Criterion[] {
  const used: Criterion[] = [];
  if (filters.q) used.push('keyword');
  if (filters.provinces?.length) used.push('province');
  if (filters.seniorities?.length) used.push('seniority');
  if (filters.availability?.length) used.push('availability');
  if (filters.languages?.length) used.push('language');
  return used;
}

export const employerCardColumns = {
  id: talents.id,
  name: talents.name,
  headline: talents.headline,
  province: talents.province,
  town: talents.town,
  seniority: talents.seniority,
  skills: talents.skills,
  languages: talents.languages,
  availability: talents.availability,
  expectedPayMin: talents.expectedPayMin,
  updatedAt: talents.updatedAt,
};

/** Talent an employer may see: vetted, opted in to employers, and an adult. Contact details are never selected. */
export const discoverable = and(
  eq(talents.vettingStatus, 'vetted'),
  eq(talents.openToEmployers, true),
  confirmedAdult(talents.userId),
) as SQL;

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`);
}

export function talentSearchConditions(filters: TalentSearchFilters): SQL[] {
  const conditions: SQL[] = [discoverable];
  if (filters.q) {
    const term = `%${escapeLike(filters.q)}%`;
    conditions.push(or(
      ilike(talents.name, term),
      ilike(talents.headline, term),
      ilike(talents.town, term),
      sql`${talents.skills}::text ILIKE ${term}`,
    ) as SQL);
  }
  if (filters.provinces?.length) conditions.push(inArray(talents.province, filters.provinces));
  if (filters.seniorities?.length) conditions.push(inArray(talents.seniority, filters.seniorities));
  if (filters.availability?.length) conditions.push(inArray(talents.availability, filters.availability));
  if (filters.languages?.length) {
    // Any of the chosen languages; values are bound parameters.
    conditions.push(sql`${talents.languages} ?| ARRAY[${sql.join(filters.languages.map((l) => sql`${l}`), sql`, `)}]::text[]`);
  }
  return conditions;
}

/** One page of discoverable talent for a filter set, ordered by availability then recency. */
export async function runTalentSearch(filters: TalentSearchFilters, page: number) {
  const where = and(...talentSearchConditions(filters));
  const [rows, totals] = await Promise.all([
    db
      .select({ ...employerCardColumns, photoSha: approvedPhotoSha(talents.id) })
      .from(talents)
      .where(where)
      .orderBy(
        sql`CASE ${talents.availability} WHEN 'now' THEN 0 WHEN 'within_month' THEN 1 WHEN 'open_to_offers' THEN 2 ELSE 3 END`,
        desc(talents.updatedAt),
        asc(talents.id),
      )
      .limit(TALENT_PAGE_SIZE)
      .offset((page - 1) * TALENT_PAGE_SIZE),
    db.select({ total: count() }).from(talents).where(where),
  ]);
  const items = rows.map(({ photoSha, ...row }) => ({ ...row, photoUrl: photoUrlOrNull(row.id, photoSha) }));
  return { items, total: Number(totals[0]?.total ?? 0), page, pageSize: TALENT_PAGE_SIZE };
}
