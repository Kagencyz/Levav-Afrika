// PDR-0031: "Your matches" for the signed-in member. Reads only their own
// profile and the public open listings; every match carries its reasons.
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { aiMatchChoices, careerFamilies, careerRoles, jobReadings, jobs, organizations, roleAliases, talentExperience, talents, users } from '../../db/schema.js';
import { JOBS_PER_READ, MATCH_CONSENT_VERSION, jobSummary, aiMatchingOpen, matchAiConfig, profileVersion, readJobs, workSummary, type Reading } from './ai/readMatches.js';
import type { CallOptions } from './ai/kimi.js';
import { profileRows } from './cv/profileRows.js';
import { cardColumns, publiclyVisible } from './jobsQuery.js';
import {
  familiesForCategory,
  matchJob,
  readMatch,
  roleForOwnTitle,
  roleFromTitle,
  titleKey,
  type MatchNote,
  type MatchProfile,
  type MatchReason,
  type Seniority,
} from './matching.js';

/** The advert as AI would read it. Worked out by the database, so it is the same wherever it is asked. */
const jobVersion = sql<string>`md5(concat_ws('|', ${jobs.title}, ${jobs.category}, ${jobs.seniority}::text, ${jobs.skills}::text, ${jobs.requirements}, ${jobs.description}))`;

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

  const readings = await readingsFor(userId);
  const found = [];
  for (const card of cards) {
    // A job AI has read is decided by that reading. One it has not read yet is matched on words, as before.
    const reading = readings?.get(card.id);
    if (reading) {
      if (reading.fit !== 'none') found.push({ card, match: readMatch(profile, { seniority: card.seniority as Seniority, workMode: card.workMode, province: card.province, city: card.city }, reading) });
      continue;
    }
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

// ───────────────────────── Read by AI (PDR-0071) ─────────────────────────

/** The member's work as AI would read it, and the version of it. Null without a profile. */
async function ownWork(userId: string) {
  const [row] = await db.select({ talent: talents, account: users.name, email: users.email }).from(talents).innerJoin(users, eq(users.id, talents.userId)).where(eq(talents.userId, userId)).limit(1);
  if (!row) return null;
  const { experience, education } = await profileRows(row.talent.id);
  const work = workSummary({ names: [row.talent.name, row.account], email: row.email, phone: row.talent.phone, headline: row.talent.headline, bio: row.talent.bio, seniority: row.talent.seniority, skills: row.talent.skills, experience, education });
  const enough = work.work.length > 0 || work.skills.length > 0 || work.studies.length > 0;
  return { work, version: profileVersion(work), enough };
}

export async function aiMatchingOn(userId: string): Promise<boolean> {
  const [choice] = await db.select({ version: aiMatchChoices.consentVersion, stoppedAt: aiMatchChoices.stoppedAt }).from(aiMatchChoices).where(eq(aiMatchChoices.userId, userId)).limit(1);
  return Boolean(choice && choice.version === MATCH_CONSENT_VERSION && !choice.stoppedAt);
}

/** Readings of the profile as it is now. Null when the member has not chosen AI or it is switched off, so nothing of it is used. */
async function readingsFor(userId: string): Promise<Map<string, Reading> | null> {
  if (!(await aiMatchingOn(userId))) return null;
  // The release switch stops old readings too, so a bad batch can be withdrawn at once.
  const [account] = await db.select({ accessLevel: users.accessLevel }).from(users).where(eq(users.id, userId)).limit(1);
  if (!account || !aiMatchingOpen(account.accessLevel)) return null;
  const own = await ownWork(userId);
  if (!own) return null;
  const rows = (await db.select({ reading: jobReadings }).from(jobReadings).innerJoin(jobs, eq(jobs.id, jobReadings.jobId))
    .where(and(eq(jobReadings.userId, userId), eq(jobReadings.profileVersion, own.version), sql`${jobReadings.jobVersion} = ${jobVersion}`))).map((row) => row.reading);
  return new Map(rows.map((row) => [row.jobId, row.fit === 'none' ? { jobId: row.jobId, fit: 'none' } : { jobId: row.jobId, fit: row.fit as 'strong' | 'possible', cv: row.cvWords!, job: row.jobWords!, check: row.checkWords }]));
}

/** Open jobs AI has not yet read for this profile, newest first. */
async function unreadJobs(userId: string, version: string, now: Date) {
  return db.select({ id: jobs.id, version: jobVersion, title: jobs.title, category: jobs.category, seniority: jobs.seniority, skills: jobs.skills, requirements: jobs.requirements, description: jobs.description })
    .from(jobs)
    .where(and(publiclyVisible(now), sql`not exists (select 1 from ${jobReadings} where ${jobReadings.jobId} = ${jobs.id} and ${jobReadings.userId} = ${userId}::uuid and ${jobReadings.profileVersion} = ${version} and ${jobReadings.jobVersion} = ${jobVersion})`))
    .orderBy(desc(jobs.publishedAt), desc(jobs.id)).limit(CANDIDATE_LIMIT);
}

/** What the page needs to offer or continue the reading. */
export async function aiMatchStatus(userId: string, accessLevel: string, now = new Date()) {
  const [on, own] = await Promise.all([aiMatchingOn(userId), ownWork(userId)]);
  const available = aiMatchingOpen(accessLevel) && Boolean(own?.enough);
  return { available, on, unread: available && on ? (await unreadJobs(userId, own!.version, now)).length : 0 };
}

/** Reads the next jobs and keeps what was found. Returns how many are still unread. */
export async function readNextJobs(userId: string, options: CallOptions, now = new Date()): Promise<{ read: number; left: number }> {
  const own = await ownWork(userId);
  if (!own?.enough) return { read: 0, left: 0 };
  const waiting = await unreadJobs(userId, own.version, now);
  if (waiting.length === 0) return { read: 0, left: 0 };
  const batch = waiting.slice(0, JOBS_PER_READ);
  const versions = new Map(batch.map((job) => [job.id, job.version]));
  const readings = await readJobs(own.work, batch.map(jobSummary), options);
  const model = (options.config ?? matchAiConfig()).model;
  const kept = await db.transaction(async (tx) => {
    // They may have turned it off while the jobs were being read. The lock makes turning off wait, then clear what is saved here.
    const [choice] = await tx.select({ stoppedAt: aiMatchChoices.stoppedAt }).from(aiMatchChoices).where(eq(aiMatchChoices.userId, userId)).limit(1).for('update');
    if (!choice || choice.stoppedAt) return false;
    await tx.insert(jobReadings).values(readings.map((reading) => ({
    userId, jobId: reading.jobId, profileVersion: own.version, jobVersion: versions.get(reading.jobId)!, fit: reading.fit, model,
    cvWords: reading.fit === 'none' ? null : reading.cv, jobWords: reading.fit === 'none' ? null : reading.job, checkWords: reading.fit === 'none' ? null : reading.check,
  }))).onConflictDoUpdate({
    target: [jobReadings.userId, jobReadings.jobId],
    set: { profileVersion: sql`excluded.profile_version`, jobVersion: sql`excluded.job_version`, fit: sql`excluded.fit`, cvWords: sql`excluded.cv_words`, jobWords: sql`excluded.job_words`, checkWords: sql`excluded.check_words`, model: sql`excluded.model`, createdAt: now },
    });
    return true;
  });
  if (!kept) return { read: 0, left: 0 };
  return { read: readings.length, left: waiting.length - readings.length };
}

export async function chooseAiMatching(userId: string, on: boolean, now = new Date()) {
  if (on) {
    await db.insert(aiMatchChoices).values({ userId, consentVersion: MATCH_CONSENT_VERSION, agreedAt: now })
      .onConflictDoUpdate({ target: aiMatchChoices.userId, set: { consentVersion: MATCH_CONSENT_VERSION, agreedAt: now, stoppedAt: null } });
    return;
  }
  await db.transaction(async (tx) => {
    await tx.update(aiMatchChoices).set({ stoppedAt: now }).where(and(eq(aiMatchChoices.userId, userId), isNull(aiMatchChoices.stoppedAt)));
    // What was found goes too: no words from their profile stay behind.
    await tx.update(jobReadings).set({ profileVersion: '', jobVersion: '', fit: 'none', cvWords: null, jobWords: null, checkWords: null }).where(eq(jobReadings.userId, userId));
  });
}
