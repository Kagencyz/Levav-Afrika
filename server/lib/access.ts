// Server-side access decisions shared by routers (PDR-0021). Each question is
// answered in exactly one place so the rules cannot drift between endpoints.
import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { organizationMembers, organizations, talents } from '../../db/schema.js';

export const EMPLOYER_ROLES = ['owner', 'admin', 'recruiter'] as const;

/** Free hires every organisation gets before paid hire credit is needed. */
export { FREE_HIRES } from './jobsCatalog.js';

export interface EmployerMembership {
  organizationId: string;
  organizationName: string;
  verificationStatus: 'pending' | 'in_review' | 'verified' | 'rejected';
  role: string;
}

/** The caller's active hiring membership, verified or not. */
export async function employerMembership(userId: string): Promise<EmployerMembership | null> {
  const rows = await db
    .select({
      organizationId: organizations.id,
      organizationName: organizations.name,
      verificationStatus: organizations.verificationStatus,
      role: organizationMembers.orgRole,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .where(and(
      eq(organizationMembers.userId, userId),
      eq(organizationMembers.status, 'active'),
      inArray(organizationMembers.orgRole, [...EMPLOYER_ROLES]),
      isNull(organizations.archivedAt),
    ))
    // Someone in several organisations acts for a verified one first, then the
    // one they joined earliest, so the choice is stable between calls.
    .orderBy(
      sql`CASE ${organizations.verificationStatus} WHEN 'verified' THEN 0 ELSE 1 END`,
      asc(organizationMembers.joinedAt),
      asc(organizations.id),
    )
    .limit(1);
  return rows[0] ?? null;
}

/**
 * Talent profiles are visible only to members of a Levav-verified
 * organisation (PDR-0021 §1). Admins are handled by the caller.
 */
export async function requireVerifiedEmployer(userId: string): Promise<EmployerMembership> {
  const membership = await employerMembership(userId);
  if (!membership || membership.verificationStatus !== 'verified') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'VERIFIED_EMPLOYER_ONLY',
    });
  }
  return membership;
}

export async function talentForUser(userId: string) {
  const [row] = await db
    .select({ id: talents.id, vettingStatus: talents.vettingStatus })
    .from(talents)
    .where(eq(talents.userId, userId))
    .limit(1);
  return row ?? null;
}

export async function isVettedTalent(userId: string): Promise<boolean> {
  const talent = await talentForUser(userId);
  return talent?.vettingStatus === 'vetted';
}
