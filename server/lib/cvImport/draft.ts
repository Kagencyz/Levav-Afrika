/**
 * The CV reader's contract. The AI returns `aiCvSchema`; `toDraft` turns that
 * into a draft the member reviews. Nothing here writes to the database: every
 * field reaches the profile only through the existing save procedures, after
 * the member has checked it (PDR-0016: Levav interprets, the person confirms).
 */
import { z } from 'zod';
import { SENIORITIES, ZAMBIA_PROVINCES } from '../jobsCatalog.js';
import { TALENT_LANGUAGES } from '../talentCatalog.js';

const text = (max: number) => z.string().trim().max(max * 2).nullable().optional();
const yearish = z.union([z.number(), z.string()]).nullable().optional();

export const aiCvSchema = z.object({
  headline: text(160),
  summary: text(1200),
  skills: z.array(z.string()).max(60).default([]),
  province: z.string().nullable().optional(),
  town: text(120),
  seniority: z.string().nullable().optional(),
  languages: z.array(z.string()).max(20).default([]),
  experience: z.array(z.object({
    title: z.string(),
    organisation: z.string(),
    startYear: yearish,
    endYear: yearish,
    isCurrent: z.boolean().nullable().optional(),
    description: text(2000),
  })).max(25).default([]),
  education: z.array(z.object({
    institution: z.string(),
    qualification: z.string(),
    fieldOfStudy: text(160),
    startYear: yearish,
    endYear: yearish,
  })).max(15).default([]),
});
export type AiCv = z.infer<typeof aiCvSchema>;

export interface CvDraft {
  headline: string | null;
  summary: string | null;
  skills: string[];
  province: (typeof ZAMBIA_PROVINCES)[number] | null;
  town: string | null;
  seniority: (typeof SENIORITIES)[number] | null;
  languages: (typeof TALENT_LANGUAGES)[number][];
  experience: {
    title: string;
    organisationName: string;
    startYear: number | null;
    endYear: number | null;
    isCurrent: boolean;
    description: string | null;
  }[];
  education: {
    institution: string;
    qualification: string;
    fieldOfStudy: string | null;
    startYear: number | null;
    endYear: number | null;
  }[];
}

const clip = (value: string | null | undefined, max: number) => {
  const v = value?.replace(/\s+/g, ' ').trim();
  return v ? v.slice(0, max) : null;
};
const clipBlock = (value: string | null | undefined, max: number) => {
  const v = value?.trim();
  return v ? v.slice(0, max) : null;
};

function pick<T extends string>(options: readonly T[], value: string | null | undefined): T | null {
  if (!value) return null;
  const wanted = value.trim().toLowerCase().replace(/[\s_]+/g, '-');
  return options.find((o) => o.toLowerCase().replace(/[\s_]+/g, '-') === wanted) ?? null;
}

function toYear(value: number | string | null | undefined, now: number, futureAllowance: number): number | null {
  const n = typeof value === 'string' ? Number.parseInt(value.match(/\d{4}/)?.[0] ?? '', 10) : value;
  if (typeof n !== 'number' || !Number.isInteger(n)) return null;
  return n >= 1950 && n <= now + futureAllowance ? n : null;
}

export function toDraft(ai: AiCv, now = new Date().getFullYear()): CvDraft {
  const seenSkills = new Set<string>();
  const skills: string[] = [];
  for (const raw of ai.skills) {
    const skill = clip(raw, 60);
    if (!skill || seenSkills.has(skill.toLowerCase())) continue;
    seenSkills.add(skill.toLowerCase());
    skills.push(skill);
    if (skills.length === 30) break;
  }

  const languages = [...new Set(ai.languages.map((l) => pick(TALENT_LANGUAGES, l)).filter((l): l is NonNullable<typeof l> => l !== null))];

  const experience = ai.experience
    .map((e) => {
      const startYear = toYear(e.startYear, now, 0);
      const isCurrent = Boolean(e.isCurrent);
      let endYear = isCurrent ? null : toYear(e.endYear, now, 0);
      if (startYear !== null && endYear !== null && endYear < startYear) endYear = null;
      return {
        title: clip(e.title, 160) ?? '',
        organisationName: clip(e.organisation, 200) ?? '',
        startYear,
        endYear,
        isCurrent,
        description: clipBlock(e.description, 2000),
      };
    })
    .filter((e) => e.title.length >= 2 && e.organisationName.length >= 2)
    .slice(0, 15);

  const education = ai.education
    .map((e) => {
      const startYear = toYear(e.startYear, now, 6);
      let endYear = toYear(e.endYear, now, 6);
      if (startYear !== null && endYear !== null && endYear < startYear) endYear = null;
      return {
        institution: clip(e.institution, 200) ?? '',
        qualification: clip(e.qualification, 200) ?? '',
        fieldOfStudy: clip(e.fieldOfStudy, 160),
        startYear,
        endYear,
      };
    })
    .filter((e) => e.institution.length >= 2 && e.qualification.length >= 2)
    .slice(0, 10);

  const headline = clip(ai.headline, 160);
  return {
    headline: headline && headline.length >= 3 ? headline : null,
    summary: clipBlock(ai.summary, 1200),
    skills,
    province: pick(ZAMBIA_PROVINCES, ai.province),
    town: clip(ai.town, 120),
    seniority: pick(SENIORITIES, ai.seniority),
    languages,
    experience,
    education,
  };
}

export const CV_READER_INSTRUCTIONS = `You read CVs for Levav, a jobs platform in Zambia.
Return one JSON object with exactly these keys:
headline (string or null): the person's current or target role in a few words, e.g. "Electrician, industrial wiring".
summary (string or null): at most four sentences in the first person, using only what the CV says.
skills (array of strings): concrete skills named in the CV, each a few words. No soft-skill clichés the CV does not support.
province (string or null): one of ${ZAMBIA_PROVINCES.join(', ')}, only if the CV states a place in it.
town (string or null): the town or city the CV gives as where the person lives.
seniority (string or null): one of ${SENIORITIES.join(', ')}, judged from years and responsibility; null if unclear.
languages (array of strings): languages the CV says the person speaks.
experience (array): each {title, organisation, startYear, endYear, isCurrent, description}. Years as four-digit numbers or null. description: what they did, from the CV, at most five short lines.
education (array): each {institution, qualification, fieldOfStudy, startYear, endYear}.
Rules: use only facts written in the CV. Never invent, infer or embellish employers, titles, dates, grades or skills. If something is missing or unclear, use null or leave it out. Personal contact details have been removed; do not try to restore them. Reply with the JSON object only.`;
