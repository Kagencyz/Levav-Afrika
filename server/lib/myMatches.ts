// PDR-0031: "Your matches" for the signed-in member. Reads only their own
// profile and the public open listings; every match carries its reasons.
import { and, desc, eq, isNull } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { careerFamilies, careerRoles, jobs, organizations, roleAliases, talentExperience, talents } from '../../db/schema.js';
import { cardColumns, publiclyVisible } from './jobsQuery.js';
import {
  familiesForCategory,
  matchJob,
  roleForOwnTitle,
  roleFromTitle,
  titleKey,
  type MatchNote,
  type MatchProfile,
  type MatchReason,
  type Seniority,
} from './matching.js';

/** Open listings considered per request, newest first. */
const CANDIDATE_LIMIT = 500;
/** Matches returned, closest first. */
export const MATCH_LIMIT = 30;

type Card = Awaited<ReturnType<typeof openCards>>[number];

export type MatchesResult =
  | { state: 'noProfile'; total: 0; matches: [] }
  | { state: 'thin'; total: 0; matches: [] }
  | { state: 'ok'; total: number; matches: { job: Omit<Card, 'roleId' | 'category'>; reasons: MatchReason[]; notes: MatchNote[] }[] };

function openCards(now: Date) {
  return db
    .select({ ...cardColumns, roleId: jobs.roleId, category: jobs.category })
    .from(jobs)
    .leftJoin(organizations, eq(organizations.id, jobs.organizationId))
    .where(publiclyVisible(now))
    .orderBy(desc(jobs.publishedAt), desc(jobs.id))
    .limit(CANDIDATE_LIMIT);
}

export async function findMatches(userId: string, { now = new Date(), limit = MATCH_LIMIT } = {}): Promise<MatchesResult> {
  const [talent] = await db
    .select({
      id: talents.id,
      roleId: talents.roleId,
      seniority: talents.seniority,
      province: talents.province,
      skills: talents.skills,
      roleName: careerRoles.name,
      familySlug: careerFamilies.slug,
      familyName: careerFamilies.name,
    })
    .from(talents)
    .leftJoin(careerRoles, eq(careerRoles.id, talents.roleId))
    .leftJoin(careerFamilies, eq(careerFamilies.id, careerRoles.familyId))
    .where(eq(talents.userId, userId))
    .limit(1);
  if (!talent) return { state: 'noProfile', total: 0, matches: [] };

  const [experience, roles, aliases, cards] = await Promise.all([
    db
      .select({ title: talentExperience.title })
      .from(talentExperience)
      .where(and(eq(talentExperience.talentId, talent.id), isNull(talentExperience.archivedAt))),
    db
      .select({ id: careerRoles.id, name: careerRoles.name, familySlug: careerFamilies.slug })
      .from(careerRoles)
      .innerJoin(careerFamilies, eq(careerFamilies.id, careerRoles.familyId))
      .where(eq(careerRoles.active, true)),
    db.select({ roleId: roleAliases.roleId, normalized: roleAliases.normalizedAlias }).from(roleAliases).where(eq(roleAliases.active, true)),
    openCards(now),
  ]);

  const skills = (Array.isArray(talent.skills) ? talent.skills : []).filter((skill) => typeof skill === 'string' && skill.trim() !== '');
  if (!talent.roleId && skills.length === 0 && experience.every((entry) => entry.title.trim() === '')) return { state: 'thin', total: 0, matches: [] };

  const names = [...roles.map((role) => ({ normalized: titleKey(role.name), roleId: role.id })), ...aliases];
  const familyOf = new Map(roles.map((role) => [role.id, role.familySlug]));
  const profile: MatchProfile = {
    roleId: talent.roleId,
    roleName: talent.roleName,
    familySlug: talent.familySlug,
    familyName: talent.familyName,
    seniority: talent.seniority as Seniority | null,
    province: talent.province,
    skills,
    // The member's titles are used as written: a role only when the title is exactly that role.
    experience: experience.map((entry) => ({ title: entry.title, roleId: roleForOwnTitle(entry.title, names) })),
  };

  const found = [];
  for (const card of cards) {
    const roleId = card.roleId ?? roleFromTitle(card.title, names);
    const family = roleId ? familyOf.get(roleId) : undefined;
    const match = matchJob(profile, {
      roleId,
      familySlugs: family ? [family] : familiesForCategory(card.category),
      category: card.category,
      title: card.title,
      seniority: card.seniority as Seniority,
      province: card.province,
      city: card.city,
      workMode: card.workMode,
      skills: Array.isArray(card.skills) ? card.skills : [],
    });
    if (match) found.push({ card, match });
  }
  // Closest first; among equals, the newest listing first (cards are already newest first).
  found.sort((a, b) => b.match.weight - a.match.weight);

  return {
    state: 'ok',
    total: found.length,
    matches: found.slice(0, limit).map(({ card, match }) => {
      const { roleId: _role, category: _category, ...job } = card;
      return { job, reasons: match.reasons, notes: match.notes };
    }),
  };
}
