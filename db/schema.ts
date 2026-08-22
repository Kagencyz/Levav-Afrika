import { sql } from 'drizzle-orm';
import {
  pgTable,
  uuid,
  text,
  varchar,
  jsonb,
  timestamp,
  pgEnum,
  uniqueIndex,
  check,
  pgPolicy,
  pgRole,
  index,
  integer,
  boolean,
  date,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import { anonRole, authUid, authUsers, authenticatedRole } from 'drizzle-orm/supabase';

// Stage B: only the four approved foundational entities are modeled here.
// Levav 28, Learn, QuickWork, SkillSpace, Impact, Champions, subscriptions,
// payments, jobs, applications, messaging, reviews, and WRI are intentionally
// NOT part of this schema — see docs/DOMAIN_MODEL.md and docs/NEXT_MILESTONE.md.

// Restricted runtime role used by the Hono/tRPC server (Slice 1 auth
// architecture — see docs/full-stack/*.md). NOT service_role, NOT postgres.
// `.existing()`: this is a typed REFERENCE for policy `to:` clauses only —
// Drizzle's PgRoleConfig has no `login`/password concept, so letting
// drizzle-kit generate `CREATE ROLE` from this declaration would produce a
// role that can't authenticate. The real `CREATE ROLE levav_app LOGIN` (no
// password — set out-of-band per environment, never committed) is
// hand-written in the custom grants migration instead.
//
// Grants + the policies below define exactly what this role may touch.
// Application-level ownership/membership checks in tRPC remain the load-
// bearing authorization boundary for everything this role does — policies
// granted `TO levavAppRole` are a reviewable formality (Postgres denies by
// default once RLS is enabled with no matching policy), not row-level
// tenancy enforcement. Real per-row `auth.uid()` enforcement is what the
// `authenticatedRole` policies below provide, for the Storage/gateway path.
export const levavAppRole = pgRole('levav_app').existing();

// Platform-level access only — NOT a business identity. Whether a user "is a
// talent" is derived from the existence of a row in `talents` (userId FK);
// whether a user "is on an organization's team", and in what capacity, is
// derived from `organizationMembers` (userId FK + orgRole). Neither is stored
// here, so a person can hold both without an artificial single-role choice,
// and there is no redundant flag that could drift out of sync with those
// tables. `accessLevel` only answers "how much platform-wide access does this
// account have" — everything else is a join, not a column.
export const userAccessLevelEnum = pgEnum('user_access_level', ['standard', 'admin']);

export const orgTypeEnum = pgEnum('org_type', [
  'company',
  'church',
  'non_profit',
  'government',
  'school',
  'university',
  'agency',
  'startup',
  'other',
]);
export const orgVerificationEnum = pgEnum('org_verification_status', [
  'pending',
  'in_review',
  'verified',
  'rejected',
]);
export const orgRoleEnum = pgEnum('org_role', ['owner', 'admin', 'recruiter', 'member']);
export const orgMemberStatusEnum = pgEnum('org_member_status', ['invited', 'active', 'removed']);

// Onboarding preference capture: situation, posture and intentions are three
// separate axes. They are preference data, NOT identity — business
// capabilities remain derived from `talents` / `organizationMembers` rows.
export const employmentSituationEnum = pgEnum('employment_situation', [
  'employed',
  'self_employed',
  'running_organisation',
  'freelancing',
  'studying',
  'not_working',
  'career_break',
]);

export const opportunityPostureEnum = pgEnum('opportunity_posture', [
  'actively_seeking',
  'open_to_opportunities',
  'not_seeking',
]);

export const workModeEnum = pgEnum('work_mode', ['remote', 'hybrid', 'on_site']);

export const careerSeniorityEnum = pgEnum('career_seniority', [
  'entry',
  'mid',
  'senior',
  'lead',
  'executive',
]);

export const profileVisibilityEnum = pgEnum('profile_visibility', [
  'public',
  'signed_in',
  'private',
]);

export const profileClaimStateEnum = pgEnum('profile_claim_state', ['self_declared']);

export const users = pgTable(
  'users',
  {
    // Equals auth.users.id — set only by the handle_new_user() trigger on
    // signup (custom grants migration), never generated here and never
    // written by the app directly.
    id: uuid('id')
      .primaryKey()
      .references(() => authUsers.id, { onDelete: 'cascade' }),
    email: varchar('email', { length: 255 }).notNull(),
    // password_hash removed: Supabase Auth (auth.users) owns password
    // storage/hashing entirely as of the Slice 1 auth architecture — see
    // docs/full-stack/*.md.
    name: varchar('name', { length: 255 }).notNull(),
    // Platform-level access tier only. See the comment on userAccessLevelEnum
    // above — business identity (talent / employer team member) is derived
    // from related tables, never stored here.
    accessLevel: userAccessLevelEnum('access_level').notNull().default('standard'),
    // Soft-delete: identity records are never hard-deleted by normal product
    // flows. A hard DELETE remains possible (e.g. legal erasure requests) —
    // see the FK cascade behavior below — but is not the expected path.
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('users_email_unique').on(table.email),
    check('users_email_normalized', sql`${table.email} = lower(${table.email})`),
    // Real, auth.uid()-scoped policy — protects the Storage/gateway path.
    pgPolicy('users_select_own', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${table.id} = ${authUid}`,
    }),
    // Formality only, not tenancy enforcement — see the levavAppRole comment
    // above. SELECT-only: no insert/update/delete policy exists here because
    // none is granted either; the signup/email-sync triggers (security
    // definer) are the only writers to this table.
    pgPolicy('users_service_select', {
      for: 'select',
      to: levavAppRole,
      using: sql`true`,
    }),
  ]
).enableRLS();

export const talents = pgTable(
  'talents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    bio: text('bio'),
    headline: varchar('headline', { length: 180 }),
    about: text('about'),
    photoKey: varchar('photo_key', { length: 500 }),
    coverImageKey: varchar('cover_image_key', { length: 500 }),
    careerRoleId: uuid('career_role_id').references(() => careerRoles.id),
    selfDescribedTitle: varchar('self_described_title', { length: 180 }),
    basicsClaimState: profileClaimStateEnum('basics_claim_state').notNull().default('self_declared'),
    profileVisibility: profileVisibilityEnum('profile_visibility').notNull().default('private'),
    basicsVisibility: profileVisibilityEnum('basics_visibility').notNull().default('private'),
    experienceVisibility: profileVisibilityEnum('experience_visibility').notNull().default('private'),
    educationVisibility: profileVisibilityEnum('education_visibility').notNull().default('private'),
    projectsVisibility: profileVisibilityEnum('projects_visibility').notNull().default('private'),
    certificationsVisibility: profileVisibilityEnum('certifications_visibility').notNull().default('private'),
    linksVisibility: profileVisibilityEnum('links_visibility').notNull().default('private'),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    location: varchar('location', { length: 255 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Enforces the 1:1 User<->Talent invariant from docs/DOMAIN_MODEL.md.
    // The existence of this row IS the "talent" business capability — see
    // the comment on userAccessLevelEnum above.
    uniqueIndex('talents_user_id_unique').on(table.userId),
    index('talents_career_role_idx').on(table.careerRoleId),
    pgPolicy('talents_select_own', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${table.userId} = ${authUid}`,
    }),
    pgPolicy('talents_insert_own', {
      for: 'insert',
      to: authenticatedRole,
      withCheck: sql`${table.userId} = ${authUid}`,
    }),
    pgPolicy('talents_update_own', {
      for: 'update',
      to: authenticatedRole,
      using: sql`${table.userId} = ${authUid}`,
      withCheck: sql`${table.userId} = ${authUid}`,
    }),
    // Separately named, deliberately permissive service-path policies for
    // the direct tRPC connection (levav_app) — split by operation (rather
    // than one `for: 'all'` policy) so DELETE is denied independently at
    // both the RLS layer and the grant layer, not dependent on the grant
    // alone. NOT tenant-isolation controls — see the levavAppRole comment
    // on `users` above. Real ownership enforcement for this path is tRPC's
    // authedProcedure checks; these policies only exist because Postgres
    // denies-by-default once RLS is enabled with no matching policy for a
    // role. No `talents_service_delete` policy exists, deliberately — see
    // the matching grant, which also never includes DELETE.
    pgPolicy('talents_service_select', {
      for: 'select',
      to: levavAppRole,
      using: sql`true`,
    }),
    pgPolicy('talents_service_insert', {
      for: 'insert',
      to: levavAppRole,
      withCheck: sql`true`,
    }),
    pgPolicy('talents_service_update', {
      for: 'update',
      to: levavAppRole,
      using: sql`true`,
      withCheck: sql`true`,
    }),
  ]
).enableRLS();

const ownedProfileItemPolicies = (name: string, ownerColumn: AnyPgColumn, talentColumn: AnyPgColumn) => {
  const ownsTalent = sql`exists (select 1 from ${talents} where ${talents.id} = ${talentColumn} and ${talents.userId} = ${authUid})`;
  return [
  pgPolicy(`${name}_select_own`, {
    for: 'select' as const,
    to: authenticatedRole,
    using: sql`${ownerColumn} = ${authUid} and ${ownsTalent}`,
  }),
  pgPolicy(`${name}_insert_own`, {
    for: 'insert' as const,
    to: authenticatedRole,
    withCheck: sql`${ownerColumn} = ${authUid} and ${ownsTalent}`,
  }),
  pgPolicy(`${name}_update_own`, {
    for: 'update' as const,
    to: authenticatedRole,
    using: sql`${ownerColumn} = ${authUid} and ${ownsTalent}`,
    withCheck: sql`${ownerColumn} = ${authUid} and ${ownsTalent}`,
  }),
  // Deliberately no DELETE policy. API deletion is constrained by the
  // delete_owned_profile_item function as well as by its owner predicate.
  pgPolicy(`${name}_service_select`, {
    for: 'select' as const,
    to: levavAppRole,
    using: sql`true`,
  }),
  pgPolicy(`${name}_service_insert`, {
    for: 'insert' as const,
    to: levavAppRole,
    withCheck: sql`true`,
  }),
  pgPolicy(`${name}_service_update`, {
    for: 'update' as const,
    to: levavAppRole,
    using: sql`true`,
    withCheck: sql`true`,
  }),
  ];
};

const profileItemIdentity = () => ({
  id: uuid('id').primaryKey().defaultRandom(),
  talentId: uuid('talent_id').notNull().references(() => talents.id, { onDelete: 'cascade' }),
  ownerUserId: uuid('owner_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  claimState: profileClaimStateEnum('claim_state').notNull().default('self_declared'),
  visibility: profileVisibilityEnum('visibility').notNull().default('private'),
  displayOrder: integer('display_order').notNull().default(0),
  featured: boolean('featured').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const profileExperiences = pgTable('profile_experiences', {
  ...profileItemIdentity(),
  title: varchar('title', { length: 180 }).notNull(),
  organisation: varchar('organisation', { length: 255 }).notNull(),
  description: text('description'),
  startDate: date('start_date'),
  endDate: date('end_date'),
  current: boolean('current').notNull().default(false),
}, (table) => [
  index('profile_experiences_talent_order_idx').on(table.talentId, table.displayOrder),
  index('profile_experiences_owner_user_idx').on(table.ownerUserId),
  ...ownedProfileItemPolicies('profile_experiences', table.ownerUserId, table.talentId),
]).enableRLS();

export const profileEducation = pgTable('profile_education', {
  ...profileItemIdentity(),
  institution: varchar('institution', { length: 255 }).notNull(),
  qualification: varchar('qualification', { length: 255 }).notNull(),
  fieldOfStudy: varchar('field_of_study', { length: 255 }),
  startDate: date('start_date'),
  endDate: date('end_date'),
}, (table) => [
  index('profile_education_talent_order_idx').on(table.talentId, table.displayOrder),
  index('profile_education_owner_user_idx').on(table.ownerUserId),
  ...ownedProfileItemPolicies('profile_education', table.ownerUserId, table.talentId),
]).enableRLS();

export const profileProjects = pgTable('profile_projects', {
  ...profileItemIdentity(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  projectUrl: varchar('project_url', { length: 500 }),
  startedAt: date('started_at'),
  completedAt: date('completed_at'),
}, (table) => [
  index('profile_projects_talent_order_idx').on(table.talentId, table.displayOrder),
  index('profile_projects_owner_user_idx').on(table.ownerUserId),
  ...ownedProfileItemPolicies('profile_projects', table.ownerUserId, table.talentId),
]).enableRLS();

export const profileCertifications = pgTable('profile_certifications', {
  ...profileItemIdentity(),
  name: varchar('name', { length: 255 }).notNull(),
  issuer: varchar('issuer', { length: 255 }),
  issuedAt: date('issued_at'),
  expiresAt: date('expires_at'),
  credentialUrl: varchar('credential_url', { length: 500 }),
}, (table) => [
  index('profile_certifications_talent_order_idx').on(table.talentId, table.displayOrder),
  index('profile_certifications_owner_user_idx').on(table.ownerUserId),
  ...ownedProfileItemPolicies('profile_certifications', table.ownerUserId, table.talentId),
]).enableRLS();

export const profileLinks = pgTable('profile_links', {
  ...profileItemIdentity(),
  label: varchar('label', { length: 120 }).notNull(),
  url: varchar('url', { length: 500 }).notNull(),
}, (table) => [
  index('profile_links_talent_order_idx').on(table.talentId, table.displayOrder),
  index('profile_links_owner_user_idx').on(table.ownerUserId),
  ...ownedProfileItemPolicies('profile_links', table.ownerUserId, table.talentId),
]).enableRLS();

// Shared upload throttle state. Keeping this in Postgres makes the limit hold
// across Vercel function restarts and concurrent instances.
export const profileUploadLimits = pgTable('profile_upload_limits', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  windowStartedAt: timestamp('window_started_at', { withTimezone: true }).notNull().defaultNow(),
  uploadCount: integer('upload_count').notNull().default(0),
}, (table) => [
  check('profile_upload_limits_count_nonnegative', sql`${table.uploadCount} >= 0`),
  pgPolicy('profile_upload_limits_service_select', {
    for: 'select', to: levavAppRole, using: sql`true`,
  }),
  pgPolicy('profile_upload_limits_service_insert', {
    for: 'insert', to: levavAppRole, withCheck: sql`true`,
  }),
  pgPolicy('profile_upload_limits_service_update', {
    for: 'update', to: levavAppRole, using: sql`true`, withCheck: sql`true`,
  }),
]).enableRLS();

export const userOnboarding = pgTable(
  'user_onboarding',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // The three preference axes are deliberately independent. None grants a
    // capability; those remain derived from talents / organisation membership.
    intentions: jsonb('intentions').$type<string[]>().notNull().default([]),
    primaryIntention: varchar('primary_intention', { length: 40 }),
    employmentSituation: employmentSituationEnum('employment_situation'),
    situationInferred: boolean('situation_inferred').notNull().default(false),
    situationConfirmedAt: timestamp('situation_confirmed_at', { withTimezone: true }),
    opportunityPosture: opportunityPostureEnum('opportunity_posture'),

    // Career answers are nullable because career onboarding is resumable and
    // skippable. Draft input is kept separate until the member confirms it.
    careerDraft: jsonb('career_draft').$type<Record<string, unknown>>(),
    careerFamilyId: uuid('career_family_id').references(() => careerFamilies.id),
    careerRoleId: uuid('career_role_id').references(() => careerRoles.id),
    selfDescribedTitle: varchar('self_described_title', { length: 180 }),
    targetRoleId: uuid('target_role_id').references(() => careerRoles.id),
    seniority: careerSeniorityEnum('seniority'),
    industryId: uuid('industry_id').references(() => industries.id),
    workMode: workModeEnum('work_mode'),
    taxonomyVersion: integer('taxonomy_version'),
    careerConfirmedAt: timestamp('career_confirmed_at', { withTimezone: true }),
    currentStep: varchar('current_step', { length: 40 }).notNull().default('intentions'),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // One onboarding record per user; re-running onboarding updates it.
    uniqueIndex('user_onboarding_user_id_unique').on(table.userId),
    pgPolicy('user_onboarding_select_own', {
      for: 'select',
      to: authenticatedRole,
      using: sql`${table.userId} = ${authUid}`,
    }),
    pgPolicy('user_onboarding_insert_own', {
      for: 'insert',
      to: authenticatedRole,
      withCheck: sql`${table.userId} = ${authUid}`,
    }),
    pgPolicy('user_onboarding_update_own', {
      for: 'update',
      to: authenticatedRole,
      using: sql`${table.userId} = ${authUid}`,
      withCheck: sql`${table.userId} = ${authUid}`,
    }),
    pgPolicy('user_onboarding_service_select', {
      for: 'select',
      to: levavAppRole,
      using: sql`true`,
    }),
    pgPolicy('user_onboarding_service_insert', {
      for: 'insert',
      to: levavAppRole,
      withCheck: sql`true`,
    }),
    pgPolicy('user_onboarding_service_update', {
      for: 'update',
      to: levavAppRole,
      using: sql`true`,
      withCheck: sql`true`,
    }),
  ]
).enableRLS();

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 255 }).notNull(),
    organizationType: orgTypeEnum('organization_type').notNull(),
    industry: varchar('industry', { length: 120 }),
    size: varchar('size', { length: 60 }),
    registrationNumber: varchar('registration_number', { length: 120 }),
    website: varchar('website', { length: 500 }),
    description: text('description'),
    businessAddress: varchar('business_address', { length: 500 }),
    city: varchar('city', { length: 120 }),
    country: varchar('country', { length: 120 }),
    contactName: varchar('contact_name', { length: 255 }),
    contactTitle: varchar('contact_title', { length: 120 }),
    contactEmail: varchar('contact_email', { length: 320 }),
    contactPhone: varchar('contact_phone', { length: 40 }),
    verificationStatus: orgVerificationEnum('verification_status').notNull().default('pending'),
    businessDocuments: jsonb('business_documents').$type<string[]>().notNull().default([]),
    // Archival instead of hard delete — an organization going through dispute
    // or offboarding shouldn't disappear outright.
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    // Slice 1 conservative model — service-path only, per
    // docs/full-stack/ORGANIZATION_DOMAIN_MODEL.md §1: these policies grant
    // levav_app no row-level discrimination and are not an authorization
    // mechanism. Real authorization (organization creation, updates,
    // membership, ownership transfer) is entirely Hono/tRPC's
    // responsibility — see that document's Organization domain API. No
    // authenticated-role policy exists yet (the Data API is disabled, so
    // one would currently be evaluated by nothing) and no delete policy
    // exists at all, matching the grant, which never includes DELETE.
    pgPolicy('organizations_service_select', {
      for: 'select',
      to: levavAppRole,
      using: sql`true`,
    }),
    pgPolicy('organizations_service_insert', {
      for: 'insert',
      to: levavAppRole,
      withCheck: sql`true`,
    }),
    pgPolicy('organizations_service_update', {
      for: 'update',
      to: levavAppRole,
      using: sql`true`,
      withCheck: sql`true`,
    }),
  ]
).enableRLS();

export const organizationMembers = pgTable(
  'organization_members',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id')
      .notNull()
      .references(() => organizations.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Org-scoped role — distinct from users.accessLevel (platform-level).
    // The existence of a row here IS the "employer team member" business
    // capability — see the comment on userAccessLevelEnum above.
    orgRole: orgRoleEnum('org_role').notNull().default('member'),
    // Membership lifecycle uses status, not deletion — removing a member
    // sets status: 'removed' rather than deleting the row, preserving
    // historical membership records.
    status: orgMemberStatusEnum('status').notNull().default('invited'),
    // Provenance: who invited this member. Nullable — null means a founding
    // member (self-created when the organization was registered, not invited
    // by anyone). SET NULL on delete, not CASCADE: deleting the *inviter's*
    // account must never delete the *invitee's* membership — those are
    // independent facts, and this FK references a different user than the
    // row's own subject (table.userId).
    invitedByUserId: uuid('invited_by_user_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    invitedAt: timestamp('invited_at', { withTimezone: true }),
    joinedAt: timestamp('joined_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Enforces "one membership per user per organization" from docs/DOMAIN_MODEL.md.
    // Also serves organizationId-first lookups — no separate index is added
    // for userId-alone lookups since no access path in this milestone needs it.
    uniqueIndex('org_member_unique').on(table.organizationId, table.userId),
    index('org_members_user_id_idx').on(table.userId),
    index('org_members_invited_by_user_id_idx').on(table.invitedByUserId),
    // Slice 1 conservative model — service-path only, per
    // docs/full-stack/ORGANIZATION_DOMAIN_MODEL.md. Deliberately NOT the
    // authenticated-role policies proposed and rejected earlier in this
    // design process (founding-owner insert, invitation-provenance insert,
    // role-transition update) — those encode real, still-partially-open
    // business rules (§4-§7 of that document) and are implemented only in
    // Hono/tRPC, not here, while the Data API stays disabled. No
    // org_members_select_own policy either — deferred per that document's
    // §3 (correct-but-inert while nothing evaluates it). No delete policy,
    // matching the grant, which never includes DELETE.
    pgPolicy('org_members_service_select', {
      for: 'select',
      to: levavAppRole,
      using: sql`true`,
    }),
    pgPolicy('org_members_service_insert', {
      for: 'insert',
      to: levavAppRole,
      withCheck: sql`true`,
    }),
    pgPolicy('org_members_service_update', {
      for: 'update',
      to: levavAppRole,
      using: sql`true`,
      withCheck: sql`true`,
    }),
  ]
).enableRLS();

const publicTaxonomyPolicies = (name: string) => [
  pgPolicy(`${name}_public_select`, {
    for: 'select' as const,
    to: [anonRole, authenticatedRole],
    using: sql`true`,
  }),
  pgPolicy(`${name}_service_select`, {
    for: 'select' as const,
    to: levavAppRole,
    using: sql`true`,
  }),
  pgPolicy(`${name}_service_insert`, {
    for: 'insert' as const,
    to: levavAppRole,
    withCheck: sql`true`,
  }),
  pgPolicy(`${name}_service_update`, {
    for: 'update' as const,
    to: levavAppRole,
    using: sql`true`,
    withCheck: sql`true`,
  }),
];

export const careerFamilies = pgTable(
  'career_families',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 100 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    version: integer('version').notNull().default(1),
    active: boolean('active').notNull().default(true),
    supersedesId: uuid('supersedes_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('career_families_slug_version_unique').on(table.slug, table.version),
    index('career_families_active_idx').on(table.active),
    ...publicTaxonomyPolicies('career_families'),
  ],
).enableRLS();

export const careerRoles = pgTable(
  'career_roles',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    familyId: uuid('family_id').notNull().references(() => careerFamilies.id),
    slug: varchar('slug', { length: 120 }).notNull(),
    name: varchar('name', { length: 180 }).notNull(),
    seniority: careerSeniorityEnum('seniority').notNull(),
    version: integer('version').notNull().default(1),
    active: boolean('active').notNull().default(true),
    supersedesId: uuid('supersedes_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('career_roles_slug_version_unique').on(table.slug, table.version),
    index('career_roles_family_active_idx').on(table.familyId, table.active),
    ...publicTaxonomyPolicies('career_roles'),
  ],
).enableRLS();

export const industries = pgTable(
  'industries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: varchar('slug', { length: 120 }).notNull(),
    name: varchar('name', { length: 180 }).notNull(),
    version: integer('version').notNull().default(1),
    active: boolean('active').notNull().default(true),
    supersedesId: uuid('supersedes_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('industries_slug_version_unique').on(table.slug, table.version),
    index('industries_active_idx').on(table.active),
    ...publicTaxonomyPolicies('industries'),
  ],
).enableRLS();

export const roleAliases = pgTable(
  'role_aliases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    roleId: uuid('role_id').notNull().references(() => careerRoles.id),
    alias: varchar('alias', { length: 180 }).notNull(),
    normalizedAlias: varchar('normalized_alias', { length: 180 }).notNull(),
    language: varchar('language', { length: 20 }).notNull().default('en'),
    region: varchar('region', { length: 80 }),
    version: integer('version').notNull().default(1),
    active: boolean('active').notNull().default(true),
    supersedesId: uuid('supersedes_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('role_aliases_value_region_version_unique').on(
      table.normalizedAlias,
      table.region,
      table.version,
    ),
    index('role_aliases_role_active_idx').on(table.roleId, table.active),
    index('role_aliases_normalized_idx').on(table.normalizedAlias),
    ...publicTaxonomyPolicies('role_aliases'),
  ],
).enableRLS();

export const taxonomyAuditLog = pgTable(
  'taxonomy_audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').notNull().references(() => users.id),
    action: varchar('action', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    before: jsonb('before'),
    after: jsonb('after'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('taxonomy_audit_actor_idx').on(table.actorUserId),
    index('taxonomy_audit_entity_idx').on(table.entityType, table.entityId),
    pgPolicy('taxonomy_audit_service_select', {
      for: 'select',
      to: levavAppRole,
      using: sql`true`,
    }),
    pgPolicy('taxonomy_audit_service_insert', {
      for: 'insert',
      to: levavAppRole,
      withCheck: sql`true`,
    }),
  ],
).enableRLS();
