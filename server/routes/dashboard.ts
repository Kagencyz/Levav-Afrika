import { and, count, eq, isNull, notInArray } from 'drizzle-orm';
import { router, authedProcedure } from '../trpc.js';
import { db } from '../../db/connection.js';
import {
  contactRequests,
  jobApplications,
  jobTracker,
  organizationMembers,
  organizations,
  talents,
  userOnboarding,
  users,
} from '../../db/schema.js';

// Application statuses that mean the employer has finished with it.
const CLOSED_APPLICATION_STATUSES = ['hired', 'not_selected', 'withdrawn'] as const;

export const dashboardRouter = router({
  summary: authedProcedure.query(async ({ ctx }) => {
    const userId = ctx.user.userId;
    const [accountRows, onboardingRows, talentRows, membershipRows] = await Promise.all([
      db
        .select({ name: users.name, email: users.email, createdAt: users.createdAt })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1),
      db
        .select({
          goals: userOnboarding.goals,
          primaryGoal: userOnboarding.primaryGoal,
          personalStatus: userOnboarding.personalStatus,
          completedAt: userOnboarding.completedAt,
        })
        .from(userOnboarding)
        .where(eq(userOnboarding.userId, userId))
        .limit(1),
      db
        .select({
          id: talents.id,
          name: talents.name,
          bio: talents.bio,
          headline: talents.headline,
          province: talents.province,
          town: talents.town,
          skills: talents.skills,
          vettingStatus: talents.vettingStatus,
          openToEmployers: talents.openToEmployers,
          updatedAt: talents.updatedAt,
        })
        .from(talents)
        .where(eq(talents.userId, userId))
        .limit(1),
      db
        .select({
          id: organizationMembers.id,
          organizationId: organizations.id,
          organizationName: organizations.name,
          verificationStatus: organizations.verificationStatus,
          role: organizationMembers.orgRole,
          joinedAt: organizationMembers.joinedAt,
        })
        .from(organizationMembers)
        .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
        .where(
          and(
            eq(organizationMembers.userId, userId),
            eq(organizationMembers.status, 'active')
          )
        ),
    ]);

    const account = accountRows[0];
    const onboarding = onboardingRows[0] ?? null;
    const talentProfile = talentRows[0] ?? null;

    // Every figure below is a count of the member's own rows. Nothing is
    // estimated, and nothing appears that the member did not do (invariant 9).
    const [[applicationTotals], [activeApplications], [tracked], pendingRequests] = await Promise.all([
      db.select({ value: count() }).from(jobApplications).where(eq(jobApplications.userId, userId)),
      db
        .select({ value: count() })
        .from(jobApplications)
        .where(and(
          eq(jobApplications.userId, userId),
          notInArray(jobApplications.status, [...CLOSED_APPLICATION_STATUSES]),
        )),
      db
        .select({ value: count() })
        .from(jobTracker)
        .where(and(eq(jobTracker.userId, userId), isNull(jobTracker.archivedAt))),
      talentProfile
        ? db
          .select({ value: count() })
          .from(contactRequests)
          .where(and(
            eq(contactRequests.talentId, talentProfile.id),
            eq(contactRequests.status, 'pending'),
          ))
        : Promise.resolve([{ value: 0 }]),
    ]);

    return {
      account,
      onboarding,
      talentProfile,
      organizations: membershipRows,
      applications: {
        total: applicationTotals?.value ?? 0,
        active: activeApplications?.value ?? 0,
      },
      trackedJobs: tracked?.value ?? 0,
      pendingContactRequests: pendingRequests[0]?.value ?? 0,
    };
  }),
});
