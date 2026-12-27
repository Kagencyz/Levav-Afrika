// What goes on a member's CV: only what is on their own profile (invariant 9).
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../../../db/connection.js';
import { talents, users } from '../../../db/schema.js';
import { profileRows } from './profileRows.js';

const text = z.string().nullable();
/** Also the shape kept with a sent application, so an old one can always be read back. */
export const cvSchema = z.object({
  name: z.string(),
  headline: text,
  location: text,
  phone: text,
  email: z.string(),
  summary: text,
  skills: z.array(z.string()),
  languages: z.array(z.string()),
  experience: z.array(z.object({ title: z.string(), organisationName: z.string(), startYear: z.number(), endYear: z.number().nullable(), isCurrent: z.boolean(), description: text })),
  education: z.array(z.object({ institution: z.string(), qualification: z.string(), fieldOfStudy: text, startYear: z.number().nullable(), endYear: z.number().nullable(), /** Absent on applications sent before PDR-0054. */ certificateSeen: z.boolean().optional() })),
  checked: z.boolean(),
});
export type CvDetails = z.infer<typeof cvSchema>;

export async function cvFor(userId: string): Promise<CvDetails | null> {
  const [row] = await db.select({ talent: talents, email: users.email }).from(talents).innerJoin(users, eq(users.id, talents.userId)).where(eq(talents.userId, userId)).limit(1);
  if (!row) return null;
  const { talent } = row;
  const { experience, education } = await profileRows(talent.id);
  // The schema keeps the CV's own fields and drops everything else.
  return cvSchema.parse({
    name: talent.name,
    headline: talent.headline,
    location: [...new Set([talent.town, talent.province].filter(Boolean))].join(', ') || null,
    phone: talent.phone,
    email: row.email,
    summary: talent.bio,
    skills: talent.skills,
    languages: talent.languages,
    experience,
    education: education.map((item) => ({ ...item, certificateSeen: item.certificateSeenAt !== null })),
    checked: talent.vettingStatus === 'vetted',
  });
}
