// What a Levav 28 week takes from the talent profile, so nobody describes their work twice
// (PDR-0039). The page shows exactly these details before the person agrees to send them.
import { createHash } from 'node:crypto';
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

/** Names the exact details a page showed, so nothing else can be sent on the strength of that page. */
export const profileVersion = (p: ProfileWork) => createHash('sha256').update(JSON.stringify([describeProfile(p), p.seniority])).digest('hex').slice(0, 32);

const tokens = (text: string) => text.normalize('NFKC').match(/[\p{L}\p{N}]+/gu) ?? [];
/** Matches a phrase whatever its hyphens, apostrophes, spaces or capitals. */
const phrase = (parts: string[]) => `(?<![\\p{L}\\p{N}])${parts.join('[^\\p{L}\\p{N}]*')}(?![\\p{L}\\p{N}])`;
const COMPANY_ENDING = /^(?:ltd|limited|plc|inc|company|co)$/i;
/** Entered as an employer, these say nothing about who the person is, and they are ordinary work words. */
const ORDINARY = /^(?:self|employed|freelance|freelancer|own|business|private|various|school|clinic|hospital|farm|shop|salon|garage|office|home|church|none|n|a)$/i;

/**
 * Takes the person's name, their listed employers, an "at Company" and any amount of money out of free
 * text. A single name goes only when punctuation sets it apart, so "Truck driver" survives for Grace Driver.
 */
export function anonymise(text: string, name: string, employers: readonly string[] = []): string {
  let out = text.normalize('NFKC');
  const cut = (pattern: string, flags = 'giu') => { out = out.replace(new RegExp(pattern, flags), ' '); };
  for (const employer of employers) {
    const parts = tokens(employer);
    while (parts.length > 1 && COMPANY_ENDING.test(parts.at(-1)!)) parts.pop();
    // An employer entered as the job itself ("Tailor") is not a name to hide.
    if (!parts.length || parts.every((x) => ORDINARY.test(x)) || tokens(out).join(' ').toLowerCase() === parts.join(' ').toLowerCase()) continue;
    cut(`${phrase(parts)}(?:['’]s\\b)?(?:\\s+(?:ltd|limited|plc|inc)\\b\\.?)?`);
  }
  const names = tokens(name);
  if (names.length > 1) {
    cut(phrase(names));
    cut(phrase([names[0]!, names.at(-1)!]));
    cut(phrase([names.at(-1)!, names[0]!]));
  }
  for (const one of names) {
    cut(`^\\s*${one}\\s*[,:|–—-]`);
    cut(`[,:|–—-]\\s*${one}\\s*$`);
  }
  // Only before a capital or a number: "at Zambeef" goes; "at primary level" and "skilled at Excel" stay.
  cut('(?<!\\b(?:[Ss]killed|[Gg]ood|[Gg]reat|[Ee]xpert|[Ee]xperienced))(?:(?:^|[\\s(])[Aa][Tt]\\s+|@\\s*)(?!(?:Grade|Level|Form|Primary|Secondary)\\b)(?:[Tt]he\\s+)?[\\p{Lu}\\p{N}][^,;|()–—]*\\)?', 'gu');
  // Three digits or more, so "K12" and "K9" stay.
  cut('(?<![\\p{L}\\p{N}])(?:ZMW|ZK|K|\\$|US\\$)\\s?(?:\\d[\\d,. ]*\\d{2}|\\d+(?:\\.\\d+)?k\\b)|\\d[\\d,.]*\\s?(?:kwacha|ZMW)\\b');
  // Contact details are redacted first, because these rules would break an address into parts.
  return out.replace(/\(\s*\)/g, ' ').replace(/\s{2,}/g, ' ').replace(/(?:\s+(?:at|for|with))?\s*(?=[,;:|])/giu, '').replace(/^[\s,;:|–—-]+|(?:[\s,;:|–—-]|\s(?:at|for|with|of|in))+$/giu, '');
}

/** Never reads the biography, pay, phone or private job status, and cleans the free text it does read. */
export async function profileWork(db: Db, userId: string): Promise<ProfileWork | null> {
  const [talent] = await db
    .select({ id: talents.id, name: talents.name, headline: talents.headline, skills: talents.skills, seniority: talents.seniority, province: talents.province })
    .from(talents).where(eq(talents.userId, userId)).limit(1);
  if (!talent?.headline) return null;
  const jobs = await db
    .select({ title: talentExperience.title, employer: talentExperience.organisationName }).from(talentExperience)
    .where(and(eq(talentExperience.talentId, talent.id), isNull(talentExperience.archivedAt)))
    .orderBy(desc(talentExperience.isCurrent), desc(talentExperience.startYear));
  const employers = jobs.map((j) => j.employer);
  const clean = (text: string) => anonymise(redactContact(text), talent.name ?? '', employers);
  const headline = clean(talent.headline);
  if (headline.length < 3) return null;
  return {
    headline,
    jobTitles: [...new Set(jobs.map((j) => clean(j.title)).filter(Boolean))].slice(0, 4),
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
