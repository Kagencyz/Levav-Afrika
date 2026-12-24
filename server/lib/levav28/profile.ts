// What a Levav 28 week takes from the talent profile, so nobody describes their work twice
// (PDR-0039). The page shows exactly these details before the person agrees to send them.
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { db as connectedDb } from '../../../db/connection.js';
import { talentExperience, talents } from '../../../db/schema.js';
import { redactContact } from '../ai/kimi.js';
import type { Seniority } from './generate.js';

type Db = typeof connectedDb;

const POSITION: Record<string, Seniority> = { entry: 'starting', mid: 'doing', senior: 'doing', lead: 'supervising', executive: 'heading' };

export interface ProfileWork {
  headline: string;
  jobTitles: string[];
  skills: string[];
  province: string | null;
  /** Null when the profile does not say, so the person is asked. */
  seniority: Seniority | null;
}

/** Removes the person's own name, in case they wrote it in a headline. */
export function withoutName(text: string, name: string): string {
  const parts = name.split(/\s+/).filter((p) => p.length > 2).map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!parts.length) return text;
  return text.replace(new RegExp(`(?<![\\p{L}])(?:${parts.join('|')})(?![\\p{L}])`, 'giu'), '').replace(/\s{2,}/g, ' ').replace(/^[\s,:|–-]+|[\s,:|–-]+$/g, '');
}

/** Leaves out the name, contact details, employers, pay, biography and private job status. */
export async function profileWork(db: Db, userId: string): Promise<ProfileWork | null> {
  const [talent] = await db
    .select({ id: talents.id, name: talents.name, headline: talents.headline, skills: talents.skills, seniority: talents.seniority, province: talents.province })
    .from(talents).where(eq(talents.userId, userId)).limit(1);
  if (!talent?.headline) return null;
  const jobs = await db
    .select({ title: talentExperience.title }).from(talentExperience)
    .where(and(eq(talentExperience.talentId, talent.id), isNull(talentExperience.archivedAt)))
    .orderBy(desc(talentExperience.isCurrent), desc(talentExperience.startYear)).limit(4);
  const clean = (text: string) => redactContact(withoutName(text, talent.name ?? ''));
  const headline = clean(talent.headline);
  if (headline.length < 3) return null;
  return {
    headline,
    jobTitles: [...new Set(jobs.map((j) => clean(j.title)).filter(Boolean))],
    skills: (talent.skills ?? []).slice(0, 12).map(clean).filter(Boolean),
    province: talent.province,
    seniority: (talent.seniority && POSITION[talent.seniority]) || null,
  };
}

/** The same details as plain lines for the writer. */
export const describeProfile = (p: ProfileWork): string => [
  p.headline,
  p.jobTitles.length ? `Jobs held, latest first: ${p.jobTitles.join('; ')}` : '',
  p.skills.length ? `Skills: ${p.skills.join(', ')}` : '',
  p.province ? `Province: ${p.province}` : '',
].filter(Boolean).join('\n');
