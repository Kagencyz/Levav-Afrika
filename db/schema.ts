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
  foreignKey,
  customType,
  pgPolicy,
  pgRole,
  index,
  integer,
  smallint,
  boolean,
  date,
  type AnyPgColumn,
  primaryKey,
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

// Onboarding preference capture (upgrade brief §3): what the user wants to
// do (goals, multi-select) and their personal status. This is preference
// data, NOT identity — business capabilities remain derived from `talents` /
// `organizationMembers` rows per the domain model.
export const personalStatusEnum = pgEnum('personal_status', [
  'employed',
  'unemployed',
  'self_employed',
  'freelancing',
  'studying',
  'volunteering',
  'changing_careers',
  'returning_to_work',
  'running_organization',
]);

export const careerSeniorityEnum = pgEnum('career_seniority', [
  'entry',
  'mid',
  'senior',
  'lead',
  'executive',
]);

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

// WP-0701 Be found (PDR-0021)
export const talentVettingEnum = pgEnum('talent_vetting_status', ['draft', 'pending', 'vetted', 'rejected']);
export const talentAvailabilityEnum = pgEnum('talent_availability', ['now', 'within_month', 'open_to_offers', 'not_looking']);

export const talents = pgTable(
  'talents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 255 }).notNull(),
    bio: text('bio'),
    category: varchar('category', { length: 120 }),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    location: varchar('location', { length: 255 }),
    // ── WP-0701 Be found. All self-declared by the member (PROF-001).
    headline: varchar('headline', { length: 160 }),
    province: varchar('province', { length: 80 }),
    town: varchar('town', { length: 120 }),
    roleId: uuid('role_id').references((): AnyPgColumn => careerRoles.id),
    seniority: careerSeniorityEnum('seniority'),
    languages: jsonb('languages').$type<string[]>().notNull().default([]),
    availability: talentAvailabilityEnum('availability').notNull().default('not_looking'),
    /** Whole ZMW per month. Shown to verified employers as "from". */
    expectedPayMin: integer('expected_pay_min'),
    cvLink: varchar('cv_link', { length: 1000 }),
    /** Private: released to an employer only when the member accepts a contact request. */
    phone: varchar('phone', { length: 40 }),
    /** PDR-0056: written once by the member and fitted to each job. Private: only they read it here. */
    mainLetter: text('main_letter'),
    openToEmployers: boolean('open_to_employers').notNull().default(false),
    vettingStatus: talentVettingEnum('vetting_status').notNull().default('draft'),
    vettingNote: varchar('vetting_note', { length: 500 }),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    vettedAt: timestamp('vetted_at', { withTimezone: true }),
    vettedByUserId: uuid('vetted_by_user_id').references((): AnyPgColumn => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('talents_discovery_idx').on(table.vettingStatus, table.openToEmployers),
    // Enforces the 1:1 User<->Talent invariant from docs/DOMAIN_MODEL.md.
    // The existence of this row IS the "talent" business capability — see
    // the comment on userAccessLevelEnum above.
    uniqueIndex('talents_user_id_unique').on(table.userId),
    check('talents_main_letter_length', sql`${table.mainLetter} IS NULL OR char_length(${table.mainLetter}) BETWEEN 1 AND 3000`),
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

export const userOnboarding = pgTable(
  'user_onboarding',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Multi-select signup goals (slugs, e.g. 'find-job', 'develop').
    // Validated against the canonical list in server/routes/onboarding.ts.
    goals: jsonb('goals').$type<string[]>().notNull().default([]),
    // First selected goal — drives the user's first-run routing.
    primaryGoal: varchar('primary_goal', { length: 40 }).notNull(),
    personalStatus: personalStatusEnum('personal_status').notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }).notNull().defaultNow(),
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

// ─────────────────────────────────────────────────────────────────────
// Jobs MVP (PDR-0018, WP-0601)
// ─────────────────────────────────────────────────────────────────────
// Service-path-only tables, same conservative model as organizations:
// levav_app is the only grantee; authorization lives in server/routes/jobs.ts.
// No DELETE policy or grant on any of them — lifecycle is status, not deletion.

const servicePolicies = (name: string) => [
  pgPolicy(`${name}_service_select`, { for: 'select' as const, to: levavAppRole, using: sql`true` }),
  pgPolicy(`${name}_service_insert`, { for: 'insert' as const, to: levavAppRole, withCheck: sql`true` }),
  pgPolicy(`${name}_service_update`, {
    for: 'update' as const,
    to: levavAppRole,
    using: sql`true`,
    withCheck: sql`true`,
  }),
];

export const jobSourceEnum = pgEnum('job_source', ['employer', 'curated']);
export const jobStatusEnum = pgEnum('job_status', ['pending_review', 'open', 'closed', 'rejected']);
export const employmentTypeEnum = pgEnum('employment_type', [
  'full_time',
  'part_time',
  'contract',
  'temporary',
  'internship',
]);
export const workModeEnum = pgEnum('work_mode', ['on_site', 'hybrid', 'remote']);
export const salaryPeriodEnum = pgEnum('salary_period', ['hour', 'day', 'month', 'year']);
export const applyMethodEnum = pgEnum('apply_method', ['levav', 'external_url', 'email']);
export const applicationStatusEnum = pgEnum('application_status', [
  'submitted',
  'reviewing',
  'shortlisted',
  'interview',
  'offered',
  'hired',
  'not_selected',
  'withdrawn',
]);
export const trackerStageEnum = pgEnum('job_tracker_stage', [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'closed',
]);
export const boostStatusEnum = pgEnum('job_boost_status', ['pending', 'confirmed', 'rejected']);
export const momoProviderEnum = pgEnum('momo_provider', ['mtn_momo', 'airtel_money']);

export const jobs = pgTable(
  'jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    source: jobSourceEnum('source').notNull(),
    // Null for curated vacancies — the employer is not a Levav organisation.
    organizationId: uuid('organization_id').references(() => organizations.id),
    postedByUserId: uuid('posted_by_user_id').notNull().references(() => users.id),
    employerName: varchar('employer_name', { length: 255 }).notNull(),
    title: varchar('title', { length: 200 }).notNull(),
    description: text('description').notNull(),
    requirements: text('requirements'),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    category: varchar('category', { length: 80 }).notNull(),
    roleId: uuid('role_id').references(() => careerRoles.id),
    employmentType: employmentTypeEnum('employment_type').notNull(),
    workMode: workModeEnum('work_mode').notNull(),
    seniority: careerSeniorityEnum('seniority').notNull(),
    country: varchar('country', { length: 80 }).notNull().default('Zambia'),
    province: varchar('province', { length: 80 }),
    city: varchar('city', { length: 120 }),
    // Whole currency units. Null when the employer/source states no salary —
    // Levav never estimates one (COMP-003).
    salaryMin: integer('salary_min'),
    salaryMax: integer('salary_max'),
    salaryCurrency: varchar('salary_currency', { length: 3 }).notNull().default('ZMW'),
    salaryPeriod: salaryPeriodEnum('salary_period'),
    applyMethod: applyMethodEnum('apply_method').notNull(),
    applyUrl: varchar('apply_url', { length: 1000 }),
    applyEmail: varchar('apply_email', { length: 320 }),
    // Curated provenance — required for source = 'curated' (DB check below).
    sourceName: varchar('source_name', { length: 255 }),
    sourceUrl: varchar('source_url', { length: 1000 }),
    status: jobStatusEnum('status').notNull().default('pending_review'),
    reviewNote: varchar('review_note', { length: 500 }),
    closesAt: timestamp('closes_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    featuredUntil: timestamp('featured_until', { withTimezone: true }),
    // Curated listings (PDR-0029): when a check last reached the original advert and
    // got a verdict, when one was last attempted (queue order), and how many
    // verdicts in a row found it missing.
    sourceCheckedAt: timestamp('source_checked_at', { withTimezone: true }),
    sourceAttemptedAt: timestamp('source_attempted_at', { withTimezone: true }),
    sourceMisses: integer('source_misses').notNull().default(0),
    // PDR-0065: when the whole advert was written out, tries so far, and the employer's own document if the advert links one.
    detailsReadAt: timestamp('details_read_at', { withTimezone: true }),
    detailsAttemptedAt: timestamp('details_attempted_at', { withTimezone: true }),
    detailsAttempts: integer('details_attempts').notNull().default(0),
    detailsUrl: varchar('details_url', { length: 1000 }),
    /** Members see the document once Levav has read it and it names the job, or an admin has checked it. */
    detailsUrlShown: boolean('details_url_shown').notNull().default(false),
    viewCount: integer('view_count').notNull().default(0),
    applyClickCount: integer('apply_click_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('jobs_status_published_idx').on(table.status, table.publishedAt),
    index('jobs_curated_check_idx').on(table.source, table.status, table.sourceAttemptedAt),
    check('jobs_source_misses_non_negative', sql`${table.sourceMisses} >= 0`),
    index('jobs_org_idx').on(table.organizationId),
    index('jobs_featured_idx').on(table.featuredUntil),
    check(
      'jobs_source_shape',
      sql`(${table.source} = 'employer' AND ${table.organizationId} IS NOT NULL)
        OR (${table.source} = 'curated' AND ${table.sourceUrl} IS NOT NULL AND ${table.sourceName} IS NOT NULL)`,
    ),
    check(
      'jobs_apply_shape',
      sql`(${table.applyMethod} = 'levav' AND ${table.source} = 'employer')
        OR (${table.applyMethod} = 'external_url' AND ${table.applyUrl} IS NOT NULL)
        OR (${table.applyMethod} = 'email' AND ${table.applyEmail} IS NOT NULL)`,
    ),
    check(
      'jobs_salary_shape',
      sql`(${table.salaryMin} IS NULL OR ${table.salaryMin} >= 0)
        AND (${table.salaryMax} IS NULL OR ${table.salaryMin} IS NULL OR ${table.salaryMax} >= ${table.salaryMin})
        AND ((${table.salaryMin} IS NULL AND ${table.salaryMax} IS NULL) OR ${table.salaryPeriod} IS NOT NULL)`,
    ),
    ...servicePolicies('jobs'),
  ],
).enableRLS();

export const jobApplications = pgTable(
  'job_applications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id').notNull().references(() => jobs.id),
    userId: uuid('user_id').notNull().references(() => users.id),
    // Snapshot at submission so the employer sees what the person sent,
    // even if the profile changes later (JOB-001 evidence snapshot spirit).
    applicantName: varchar('applicant_name', { length: 255 }).notNull(),
    applicantEmail: varchar('applicant_email', { length: 320 }).notNull(),
    applicantPhone: varchar('applicant_phone', { length: 40 }).notNull(),
    coverNote: text('cover_note').notNull(),
    cvLink: varchar('cv_link', { length: 1000 }),
    profileSnapshot: jsonb('profile_snapshot').$type<Record<string, unknown>>(),
    status: applicationStatusEnum('status').notNull().default('submitted'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('job_applications_job_user_unique').on(table.jobId, table.userId),
    index('job_applications_user_idx').on(table.userId),
    ...servicePolicies('job_applications'),
  ],
).enableRLS();

// Append-only pipeline history — JOB-001 "employer pipeline state is auditable".
export const jobApplicationEvents = pgTable(
  'job_application_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    applicationId: uuid('application_id').notNull().references(() => jobApplications.id),
    actorUserId: uuid('actor_user_id').notNull().references(() => users.id),
    fromStatus: applicationStatusEnum('from_status'),
    toStatus: applicationStatusEnum('to_status').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('job_application_events_app_idx').on(table.applicationId),
    pgPolicy('job_application_events_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('job_application_events_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// The seeker's private tracker — works for external and Levav applications alike.
export const jobTracker = pgTable(
  'job_tracker',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    jobId: uuid('job_id').notNull().references(() => jobs.id),
    stage: trackerStageEnum('stage').notNull().default('saved'),
    note: varchar('note', { length: 1000 }),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('job_tracker_user_job_unique').on(table.userId, table.jobId),
    ...servicePolicies('job_tracker'),
  ],
).enableRLS();

// Featured placement paid by mobile money, confirmed by an admin (PDR-0018 §3).
export const jobBoosts = pgTable(
  'job_boosts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    jobId: uuid('job_id').notNull().references(() => jobs.id),
    organizationId: uuid('organization_id').notNull().references(() => organizations.id),
    requestedByUserId: uuid('requested_by_user_id').notNull().references(() => users.id),
    planCode: varchar('plan_code', { length: 40 }).notNull(),
    days: integer('days').notNull(),
    // Price captured at request time, in whole ZMW.
    amount: integer('amount').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('ZMW'),
    provider: momoProviderEnum('provider').notNull(),
    payerPhone: varchar('payer_phone', { length: 40 }).notNull(),
    transactionRef: varchar('transaction_ref', { length: 80 }).notNull(),
    status: boostStatusEnum('status').notNull().default('pending'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNote: varchar('review_note', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // A mobile-money reference can be claimed once.
    uniqueIndex('job_boosts_provider_ref_unique').on(table.provider, table.transactionRef),
    index('job_boosts_status_idx').on(table.status),
    check('job_boosts_amount_positive', sql`${table.amount} > 0 AND ${table.days} > 0`),
    ...servicePolicies('job_boosts'),
  ],
).enableRLS();

export const jobAuditLog = pgTable(
  'job_audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Null only for system actions such as 'job.auto_close' (PDR-0029); every human action names its actor.
    actorUserId: uuid('actor_user_id').references(() => users.id),
    action: varchar('action', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    detail: jsonb('detail'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('job_audit_entity_idx').on(table.entityType, table.entityId),
    check('job_audit_actor_required', sql`${table.actorUserId} IS NOT NULL OR ${table.action} IN ('job.auto_close', 'job.auto_details')`),
    pgPolicy('job_audit_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('job_audit_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// ─────────────────────────────────────────────────────────────────────
// WP-0701 Be found (PDR-0021): profile rows, consent-based contact,
// hire credits, admin audit. Service-path only; no DELETE anywhere —
// profile rows are archived, requests change status.
// ─────────────────────────────────────────────────────────────────────

export const contactRequestStatusEnum = pgEnum('contact_request_status', ['pending', 'accepted', 'declined', 'withdrawn']);

export const talentExperience = pgTable(
  'talent_experience',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    talentId: uuid('talent_id').notNull().references(() => talents.id),
    title: varchar('title', { length: 160 }).notNull(),
    organisationName: varchar('organisation_name', { length: 200 }).notNull(),
    startYear: integer('start_year').notNull(),
    endYear: integer('end_year'),
    isCurrent: boolean('is_current').notNull().default(false),
    description: text('description'),
    // PROF-001 / DATA-MODEL-003: member-entered claims are marked as such in the data.
    selfDeclared: boolean('self_declared').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('talent_experience_talent_idx').on(table.talentId),
    check('talent_experience_years', sql`${table.startYear} BETWEEN 1950 AND 2100 AND (${table.endYear} IS NULL OR ${table.endYear} >= ${table.startYear})`),
    ...servicePolicies('talent_experience'),
  ],
).enableRLS();

export const talentEducation = pgTable(
  'talent_education',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    talentId: uuid('talent_id').notNull().references(() => talents.id),
    institution: varchar('institution', { length: 200 }).notNull(),
    qualification: varchar('qualification', { length: 200 }).notNull(),
    fieldOfStudy: varchar('field_of_study', { length: 160 }),
    startYear: integer('start_year'),
    endYear: integer('end_year'),
    selfDeclared: boolean('self_declared').notNull().default(true),
    displayOrder: integer('display_order').notNull().default(0),
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('talent_education_talent_idx').on(table.talentId),
    ...servicePolicies('talent_education'),
  ],
).enableRLS();

export const contactRequests = pgTable(
  'contact_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    talentId: uuid('talent_id').notNull().references(() => talents.id),
    organizationId: uuid('organization_id').notNull().references(() => organizations.id),
    requestedByUserId: uuid('requested_by_user_id').notNull().references(() => users.id),
    jobId: uuid('job_id').references(() => jobs.id),
    message: text('message').notNull(),
    status: contactRequestStatusEnum('status').notNull().default('pending'),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('contact_requests_talent_idx').on(table.talentId, table.status),
    index('contact_requests_org_idx').on(table.organizationId),
    // One open request per organisation and person.
    uniqueIndex('contact_requests_one_pending').on(table.talentId, table.organizationId).where(sql`status = 'pending'`),
    ...servicePolicies('contact_requests'),
  ],
).enableRLS();

export const hireCreditPurchases = pgTable(
  'hire_credit_purchases',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id').notNull().references(() => organizations.id),
    requestedByUserId: uuid('requested_by_user_id').notNull().references(() => users.id),
    credits: integer('credits').notNull(),
    amount: integer('amount').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('ZMW'),
    provider: momoProviderEnum('provider').notNull(),
    payerPhone: varchar('payer_phone', { length: 40 }).notNull(),
    transactionRef: varchar('transaction_ref', { length: 80 }).notNull(),
    status: boostStatusEnum('status').notNull().default('pending'),
    reviewedByUserId: uuid('reviewed_by_user_id').references(() => users.id),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewNote: varchar('review_note', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('hire_credit_provider_ref_unique').on(table.provider, table.transactionRef),
    index('hire_credit_org_idx').on(table.organizationId, table.status),
    check('hire_credit_positive', sql`${table.credits} > 0 AND ${table.amount} > 0`),
    ...servicePolicies('hire_credit_purchases'),
  ],
).enableRLS();

export const adminAuditLog = pgTable(
  'admin_audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: uuid('actor_user_id').notNull().references(() => users.id),
    action: varchar('action', { length: 80 }).notNull(),
    entityType: varchar('entity_type', { length: 80 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    detail: jsonb('detail'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('admin_audit_entity_idx').on(table.entityType, table.entityId),
    pgPolicy('admin_audit_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('admin_audit_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// ───────────────────────── Evidence Graph (WP-0201/0202) ─────────────────────────
// specs/product-contracts/EVIDENCE_GRAPH_CONTRACT_v1.md. Append-only: the app
// role may update only status and visibility on a node (column grants in the
// migration). No DELETE anywhere. Confidence and scores never live on a node.

export const evidenceLevelEnum = pgEnum('evidence_level', ['E0', 'E1', 'E2', 'E3', 'E4']);
export const evidenceKindEnum = pgEnum('evidence_kind', ['observation', 'evaluation']);
export const evidenceStatusEnum = pgEnum('evidence_status', ['pending', 'active', 'disputed', 'quarantined', 'withdrawn', 'superseded']);
export const evidenceVisibilityEnum = pgEnum('evidence_visibility', ['private', 'members', 'public']);
export const actorRelationshipEnum = pgEnum('evidence_actor_relationship', ['client', 'supervisor', 'employer', 'peer', 'system', 'self']);
export const domainEventStatusEnum = pgEnum('domain_event_status', ['pending', 'processed', 'parked']);

const DIMENSION_LIST_SQL = `ARRAY['critical_thinking','problem_solving','initiative_ownership','reliability_execution','communication','collaboration_teamwork','adaptability_learning','professional_discipline','leadership_readiness','contribution_service']::text[]`;

/** Versioned vocabulary of evidence types (WP-0201 decision 1: reference table, not enum). */
export const evidenceTypes = pgTable(
  'evidence_types',
  {
    key: varchar('key', { length: 80 }).primaryKey(),
    level: evidenceLevelEnum('level').notNull(),
    kind: evidenceKindEnum('kind').notNull(),
    description: varchar('description', { length: 300 }).notNull(),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    pgPolicy('evidence_types_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
  ],
).enableRLS();

/** The outbox. Producers write here in the same transaction as their domain change. */
export const domainEvents = pgTable(
  'domain_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    subjectUserId: uuid('subject_user_id').references(() => users.id),
    payload: jsonb('payload').notNull(),
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull(),
    status: domainEventStatusEnum('status').notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    lastError: varchar('last_error', { length: 1000 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    processedAt: timestamp('processed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('domain_events_idempotency_unique').on(table.idempotencyKey),
    index('domain_events_pending_idx').on(table.status, table.createdAt),
    index('domain_events_subject_idx').on(table.subjectUserId, table.eventType),
    pgPolicy('domain_events_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('domain_events_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
    pgPolicy('domain_events_service_update', { for: 'update', to: levavAppRole, using: sql`true`, withCheck: sql`true` }),
  ],
).enableRLS();

export const evidenceNodes = pgTable(
  'evidence_nodes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectUserId: uuid('subject_user_id').notNull().references(() => users.id),
    level: evidenceLevelEnum('level').notNull(),
    kind: evidenceKindEnum('kind').notNull(),
    evidenceType: varchar('evidence_type', { length: 80 }).notNull().references(() => evidenceTypes.key),
    sourceSystem: varchar('source_system', { length: 60 }).notNull(),
    sourceRef: varchar('source_ref', { length: 200 }).notNull(),
    sourceEventId: uuid('source_event_id').notNull().references(() => domainEvents.id),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    /** Model identity for instrument-produced evaluations (e.g. an AI rater). */
    actorModel: varchar('actor_model', { length: 120 }),
    actorRelationship: actorRelationshipEnum('actor_relationship').notNull(),
    occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
    workContext: jsonb('work_context').notNull().default(sql`'{}'::jsonb`),
    eligibleDimensions: text('eligible_dimensions').array().notNull().default(sql`ARRAY[]::text[]`),
    payload: jsonb('payload').notNull(),
    instrumentVersion: varchar('instrument_version', { length: 120 }),
    visibility: evidenceVisibilityEnum('visibility').notNull().default('private'),
    status: evidenceStatusEnum('status').notNull().default('active'),
    statusChangedAt: timestamp('status_changed_at', { withTimezone: true }).notNull().defaultNow(),
    supersedesId: uuid('supersedes_id').references((): AnyPgColumn => evidenceNodes.id),
    idempotencyKey: varchar('idempotency_key', { length: 200 }).notNull(),
  },
  (table) => [
    uniqueIndex('evidence_nodes_idempotency_unique').on(table.idempotencyKey),
    index('evidence_nodes_subject_idx').on(table.subjectUserId, table.status),
    index('evidence_nodes_source_idx').on(table.sourceSystem, table.sourceRef),
    check('evidence_dimensions_valid', sql.raw(`eligible_dimensions <@ ${DIMENSION_LIST_SQL}`)),
    // An evaluation must name its rubric and its rater (contract §4).
    check('evidence_evaluation_instrument', sql`${table.kind} <> 'evaluation' OR (${table.instrumentVersion} IS NOT NULL AND (${table.actorUserId} IS NOT NULL OR ${table.actorModel} IS NOT NULL))`),
    pgPolicy('evidence_nodes_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('evidence_nodes_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
    pgPolicy('evidence_nodes_service_update', { for: 'update', to: levavAppRole, using: sql`true`, withCheck: sql`true` }),
  ],
).enableRLS();

/** Every status transition, forever (contract §6). Insert and read only. */
export const evidenceStatusHistory = pgTable(
  'evidence_status_history',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    nodeId: uuid('node_id').notNull().references(() => evidenceNodes.id),
    fromStatus: evidenceStatusEnum('from_status'),
    toStatus: evidenceStatusEnum('to_status').notNull(),
    actorUserId: uuid('actor_user_id').references(() => users.id),
    reason: varchar('reason', { length: 80 }).notNull(),
    note: varchar('note', { length: 1000 }),
    // clock_timestamp, not now(): transitions in one transaction keep their real order.
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`clock_timestamp()`),
  },
  (table) => [
    index('evidence_status_history_node_idx').on(table.nodeId, table.createdAt),
    pgPolicy('evidence_status_history_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('evidence_status_history_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// ───────────────────────── WRI snapshots (WP-0303) ─────────────────────────
// Immutable. Insert and read only: a model change writes new snapshots and
// never rewrites the past (WRI-004, §48).

export const wriSnapshots = pgTable(
  'wri_snapshots',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    subjectUserId: uuid('subject_user_id').notNull().references(() => users.id),
    modelVersion: varchar('model_version', { length: 40 }).notNull(),
    coefficientsHash: varchar('coefficients_hash', { length: 64 }).notNull(),
    triggerEventId: uuid('trigger_event_id').references(() => domainEvents.id),
    evidenceWindowStart: timestamp('evidence_window_start', { withTimezone: true }),
    evidenceWindowEnd: timestamp('evidence_window_end', { withTimezone: true }),
    outputs: jsonb('outputs').notNull(),
    contributions: jsonb('contributions').notNull(),
    excluded: jsonb('excluded').notNull(),
    /** Every rubric and instrument version that contributed (WRI spec §7). */
    rubricVersions: text('rubric_versions').array().notNull().default(sql`ARRAY[]::text[]`),
    computedAt: timestamp('computed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('wri_snapshots_subject_idx').on(table.subjectUserId, table.computedAt),
    pgPolicy('wri_snapshots_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('wri_snapshots_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// ───────────────────────── AI usage (PDR-0026) ─────────────────────────
// Two rows per AI feature use: 'started', written under a per-member lock
// before any work (the daily limit counts these, so parallel requests cannot
// overrun it), then one outcome row with the tokens and estimated cost of
// every provider call the use made. Append-only for the app role; holds no
// prompt or reply.
export const aiFeatureEnum = pgEnum('ai_feature', ['cv_import', 'job_check', 'job_read', 'levav28', 'cover_letter', 'cv_improve', 'levav28_coach', 'job_match', 'talent_brief']);
export const aiOutcomeEnum = pgEnum('ai_outcome', ['started', 'ok', 'invalid_output', 'provider_error', 'rejected_input']);

export const aiUsage = pgTable(
  'ai_usage',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // Null only for the automatic morning scout (PDR-0030); every member action names its user.
    userId: uuid('user_id').references(() => users.id),
    feature: aiFeatureEnum('feature').notNull(),
    outcome: aiOutcomeEnum('outcome').notNull(),
    model: varchar('model', { length: 80 }).notNull(),
    promptTokens: integer('prompt_tokens').notNull().default(0),
    completionTokens: integer('completion_tokens').notNull().default(0),
    /** Estimated cost in millionths of a US dollar, from the provider's published rates. */
    costMicroUsd: integer('cost_micro_usd').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('ai_usage_user_feature_idx').on(table.userId, table.feature, table.createdAt),
    check('ai_usage_non_negative', sql`${table.promptTokens} >= 0 AND ${table.completionTokens} >= 0 AND ${table.costMicroUsd} >= 0`),
    check('ai_usage_user_required', sql`${table.userId} IS NOT NULL OR ${table.feature} IN ('job_check', 'job_read')`),
    pgPolicy('ai_usage_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('ai_usage_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// ───────────────────────── Job sources (PDR-0028) ─────────────────────────
// Listing pages the job scout reads. Admin-managed; the scout never crawls
// beyond a source's listing page and the advert pages an admin chooses to read.
export const jobSourceKindEnum = pgEnum('job_source_kind', ['board', 'employer', 'government', 'ngo']);
/** How a source is read (PDR-0030): an HTML listing page, or an RSS/Atom feed. */
export const jobSourceListingEnum = pgEnum('job_source_listing', ['page', 'feed']);

export const jobSources = pgTable(
  'job_sources',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    name: varchar('name', { length: 160 }).notNull(),
    kind: jobSourceKindEnum('kind').notNull(),
    listingUrl: varchar('listing_url', { length: 1000 }).notNull(),
    listingType: jobSourceListingEnum('listing_type').notNull().default('page'),
    // A feed whose every item is a single job advert (e.g. a WP Job Manager job feed): no AI needed to pick adverts.
    jobsOnly: boolean('jobs_only').notNull().default(false),
    active: boolean('active').notNull().default(true),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    lastFoundCount: integer('last_found_count'),
    /** Why the last check failed (a scout.error code), or null if it succeeded (PDR-0030). */
    lastError: varchar('last_error', { length: 60 }),
    /** When the last failed check happened (last_checked_at can be a backdated claim, PDR-0030 §7). */
    lastErrorAt: timestamp('last_error_at', { withTimezone: true }),
    createdByUserId: uuid('created_by_user_id').references(() => users.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('job_sources_listing_url_unique').on(table.listingUrl),
    check('job_sources_https', sql`${table.listingUrl} ~ '^https?://'`),
    pgPolicy('job_sources_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('job_sources_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
    pgPolicy('job_sources_service_update', { for: 'update', to: levavAppRole, using: sql`true`, withCheck: sql`true` }),
  ],
).enableRLS();

// ───────────────────────── Morning scout queue (PDR-0030) ─────────────────────────
// One row per advert page the scout has found. 'queued' rows are read by the
// next scheduled slot; 'pending' rows hold drafts waiting for an admin; nothing
// is published from here: publishing goes through jobs.adminCreateCurated.
export const jobDraftStatusEnum = pgEnum('job_draft_status', ['queued', 'pending', 'published', 'skipped', 'failed']);

export const jobDrafts = pgTable(
  'job_drafts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sourceId: uuid('source_id').references(() => jobSources.id),
    sourceName: varchar('source_name', { length: 160 }).notNull(),
    advertUrl: varchar('advert_url', { length: 1000 }).notNull(),
    advertTitle: varchar('advert_title', { length: 300 }).notNull(),
    status: jobDraftStatusEnum('status').notNull().default('queued'),
    /** The checked drafts for this advert page (VacancyDraft[]), set when status becomes 'pending'. */
    drafts: jsonb('drafts'),
    /** Which posts went live: { "<post index>": "<job id>" }. Recorded on publish, so an edited title still counts (PDR-0030 §7). */
    publishedJobIds: jsonb('published_job_ids').default({}).notNull(),
    /** The page address that finally answered, after redirects. */
    pageUrl: varchar('page_url', { length: 1000 }),
    errorCode: varchar('error_code', { length: 60 }),
    attempts: integer('attempts').notNull().default(0),
    decidedByUserId: uuid('decided_by_user_id').references(() => users.id),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('job_drafts_advert_url_unique').on(table.advertUrl),
    index('job_drafts_status_idx').on(table.status, table.createdAt),
    check('job_drafts_attempts_non_negative', sql`${table.attempts} >= 0`),
    pgPolicy('job_drafts_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('job_drafts_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
    pgPolicy('job_drafts_service_update', { for: 'update', to: levavAppRole, using: sql`true`, withCheck: sql`true` }),
  ],
).enableRLS();

// PDR-0032: the Levav Pledge. One row per member per pledge version, kept for good:
// who signed, the name they typed, when, and which wording they agreed to.
// A commitment to a standard, not a contract, and never an input to WRI.
export const pledgeSignatures = pgTable(
  'pledge_signatures',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    version: varchar('version', { length: 20 }).notNull(),
    signedName: varchar('signed_name', { length: 120 }).notNull(),
    signedAt: timestamp('signed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('pledge_signatures_user_version_unique').on(table.userId, table.version),
    check('pledge_signatures_name_not_blank', sql`length(trim(${table.signedName})) >= 2`),
    pgPolicy('pledge_signatures_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('pledge_signatures_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// PDR-0008 / PDR-0034: payments through a provider adapter (Lenco first).
// Amounts are whole ngwee (K1 = 100 ngwee), priced by the server, never by the browser.
export const paymentPurposeEnum = pgEnum('payment_purpose', [
  'featured_job',
  'hire_credit',
  'subscription',
  'cv_extra',
  'quickwork_booking',
]);
export const paymentStatusEnum = pgEnum('payment_status', [
  'initiated',
  'pending',
  'awaiting_approval',
  'successful',
  'failed',
  'needs_review',
]);
export const payoutStatusEnum = pgEnum('payout_status', ['initiated', 'pending', 'successful', 'failed', 'needs_review']);
export const mobileOperatorEnum = pgEnum('mobile_operator', ['mtn', 'airtel', 'zamtel']);

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** Levav's own reference, sent to the provider. Letters, digits and '_' only. */
    reference: varchar('reference', { length: 64 }).notNull(),
    provider: varchar('provider', { length: 20 }).notNull(),
    purpose: paymentPurposeEnum('purpose').notNull(),
    /** The thing being paid for (a job, a booking…), when there is one. */
    subjectId: uuid('subject_id'),
    payerUserId: uuid('payer_user_id').notNull().references(() => users.id),
    amountNgwee: integer('amount_ngwee').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('ZMW'),
    phone: varchar('phone', { length: 20 }).notNull(),
    operator: mobileOperatorEnum('operator').notNull(),
    status: paymentStatusEnum('status').notNull().default('initiated'),
    providerId: varchar('provider_id', { length: 80 }),
    providerReference: varchar('provider_reference', { length: 80 }),
    feeNgwee: integer('fee_ngwee'),
    /** Internal only (provider text or a Levav code). Never sent to the browser. */
    failureReason: varchar('failure_reason', { length: 200 }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    /** Set once what was paid for has been delivered; a successful payment without it is retried. */
    fulfilledAt: timestamp('fulfilled_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payments_reference_unique').on(table.reference),
    index('payments_payer_idx').on(table.payerUserId, table.createdAt),
    index('payments_status_idx').on(table.status, table.updatedAt),
    check('payments_amount_positive', sql`${table.amountNgwee} > 0`),
    ...servicePolicies('payments'),
  ],
).enableRLS();

export const payouts = pgTable(
  'payouts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    reference: varchar('reference', { length: 64 }).notNull(),
    provider: varchar('provider', { length: 20 }).notNull(),
    /** What the payout settles (a QuickWork booking), when there is one. */
    subjectId: uuid('subject_id'),
    recipientUserId: uuid('recipient_user_id').notNull().references(() => users.id),
    amountNgwee: integer('amount_ngwee').notNull(),
    currency: varchar('currency', { length: 3 }).notNull().default('ZMW'),
    phone: varchar('phone', { length: 20 }).notNull(),
    operator: mobileOperatorEnum('operator').notNull(),
    status: payoutStatusEnum('status').notNull().default('initiated'),
    providerId: varchar('provider_id', { length: 80 }),
    providerReference: varchar('provider_reference', { length: 80 }),
    feeNgwee: integer('fee_ngwee'),
    failureReason: varchar('failure_reason', { length: 200 }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payouts_reference_unique').on(table.reference),
    index('payouts_recipient_idx').on(table.recipientUserId, table.createdAt),
    check('payouts_amount_positive', sql`${table.amountNgwee} > 0`),
    ...servicePolicies('payouts'),
  ],
).enableRLS();

/** Every signed notification from a provider, kept as received. Insert-only: the audit trail. */
export const paymentEvents = pgTable(
  'payment_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: varchar('provider', { length: 20 }).notNull(),
    eventType: varchar('event_type', { length: 60 }).notNull(),
    reference: varchar('reference', { length: 64 }),
    payload: jsonb('payload').notNull(),
    /** sha256 of the event's identity (type, reference, status, provider id): one row per real event. */
    payloadSha256: varchar('payload_sha256', { length: 64 }).notNull(),
    /** What Levav did with it: applied, duplicate, unknown_reference, mismatch… */
    outcome: varchar('outcome', { length: 40 }).notNull(),
    receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('payment_events_payload_unique').on(table.provider, table.payloadSha256),
    index('payment_events_reference_idx').on(table.reference),
    pgPolicy('payment_events_service_select', { for: 'select', to: levavAppRole, using: sql`true` }),
    pgPolicy('payment_events_service_insert', { for: 'insert', to: levavAppRole, withCheck: sql`true` }),
  ],
).enableRLS();

// PDR-0033: QuickWork. "Capable and available. Not idle."
export const quickworkRateUnitEnum = pgEnum('quickwork_rate_unit', ['hour', 'day', 'job']);
export const quickworkListingStatusEnum = pgEnum('quickwork_listing_status', ['active', 'paused']);
export const quickworkTaskStatusEnum = pgEnum('quickwork_task_status', ['open', 'closed']);

/** A verified talent's open time and terms. One per talent; pausing keeps it and its history. */
export const quickworkAvailability = pgTable(
  'quickwork_availability',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    talentId: uuid('talent_id').notNull().references(() => talents.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** What they do, in one line: "Bookkeeping for small businesses". */
    offer: varchar('offer', { length: 160 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    /** What the work is, in the person's words, when the type is "other" (PDR-0068). */
    categoryDetail: varchar('category_detail', { length: 60 }),
    skills: jsonb('skills').$type<string[]>().notNull().default([]),
    /** Weekly open windows: [{ day: 'mon'…'sun', from: '09:00', to: '12:00' }]. */
    windows: jsonb('windows').$type<{ day: string; from: string; to: string }[]>().notNull().default([]),
    availableFrom: date('available_from'),
    availableUntil: date('available_until'),
    rateNgwee: integer('rate_ngwee').notNull(),
    rateUnit: quickworkRateUnitEnum('rate_unit').notNull(),
    minHours: integer('min_hours'),
    maxHours: integer('max_hours'),
    province: varchar('province', { length: 80 }),
    town: varchar('town', { length: 120 }),
    onSite: boolean('on_site').notNull().default(true),
    remote: boolean('remote').notNull().default(false),
    status: quickworkListingStatusEnum('status').notNull().default('active'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('quickwork_availability_talent_unique').on(table.talentId),
    index('quickwork_availability_browse_idx').on(table.status, table.category, table.province),
    check('quickwork_availability_rate_positive', sql`${table.rateNgwee} > 0`),
    check('quickwork_availability_mode', sql`${table.onSite} OR ${table.remote}`),
    check('quickwork_availability_hours', sql`(${table.minHours} IS NULL OR ${table.minHours} > 0) AND (${table.maxHours} IS NULL OR ${table.minHours} IS NULL OR ${table.maxHours} >= ${table.minHours})`),
    ...servicePolicies('quickwork_availability'),
  ],
).enableRLS();

/** A client's task: what needs doing, when and where, the budget and what counts as done. */
export const quickworkTasks = pgTable(
  'quickwork_tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clientUserId: uuid('client_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 160 }).notNull(),
    details: text('details').notNull(),
    doneMeans: varchar('done_means', { length: 600 }).notNull(),
    category: varchar('category', { length: 40 }).notNull(),
    /** What the work is, in the person's words, when the type is "other" (PDR-0068). */
    categoryDetail: varchar('category_detail', { length: 60 }),
    province: varchar('province', { length: 80 }),
    town: varchar('town', { length: 120 }),
    remote: boolean('remote').notNull().default(false),
    startsOn: date('starts_on').notNull(),
    hours: integer('hours').notNull(),
    budgetNgwee: integer('budget_ngwee').notNull(),
    budgetUnit: quickworkRateUnitEnum('budget_unit').notNull(),
    status: quickworkTaskStatusEnum('status').notNull().default('open'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quickwork_tasks_browse_idx').on(table.status, table.startsOn),
    index('quickwork_tasks_client_idx').on(table.clientUserId, table.createdAt),
    check('quickwork_tasks_budget_positive', sql`${table.budgetNgwee} > 0`),
    check('quickwork_tasks_hours', sql`${table.hours} BETWEEN 1 AND 744`),
    check('quickwork_tasks_place', sql`${table.remote} OR ${table.province} IS NOT NULL`),
    ...servicePolicies('quickwork_tasks'),
  ],
).enableRLS();

/** Raw bytes. Only for small, server-made images (a 320 px WebP is ~15-25 KB). */
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => 'bytea' });

export const talentPhotoStatusEnum = pgEnum('talent_photo_status', ['pending', 'approved', 'rejected', 'removed']);

/**
 * A talent's own photo (PDR-0035). One row per talent. The image is always re-encoded on the
 * server (metadata such as GPS location is dropped) and is shown to others only once an admin
 * has approved it, because it sits next to the Verified mark. Removing it clears the bytes.
 */
export const talentPhotos = pgTable(
  'talent_photos',
  {
    talentId: uuid('talent_id').primaryKey().references(() => talents.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    image: bytea('image'),
    /** sha256 of the stored bytes: the cache version in the photo URL. */
    sha256: varchar('sha256', { length: 64 }),
    bytes: integer('bytes'),
    status: talentPhotoStatusEnum('status').notNull().default('pending'),
    reviewNote: varchar('review_note', { length: 200 }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('talent_photos_status_idx').on(table.status, table.updatedAt),
    check('talent_photos_bytes_present', sql`(${table.status} = 'removed') = (${table.image} IS NULL)`),
    check('talent_photos_size', sql`${table.bytes} IS NULL OR ${table.bytes} BETWEEN 1 AND 200000`),
    ...servicePolicies('talent_photos'),
  ],
).enableRLS();

export const educationProofStatusEnum = pgEnum('education_proof_status', ['pending', 'seen', 'rejected', 'removed']);

/**
 * A photo of a certificate for one entry under Education (PDR-0054). Only the member and an admin can
 * open it, and the picture is cleared as soon as an admin has decided: what stays is who looked, when,
 * and exactly which words they compared. If the member edits those words later, the mark lapses.
 */
export const educationProofs = pgTable(
  'education_proofs',
  {
    educationId: uuid('education_id').primaryKey().references(() => talentEducation.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    image: bytea('image'),
    /** sha256 of the stored picture. Kept after the picture is cleared, as the record of what was looked at. */
    sha256: varchar('sha256', { length: 64 }),
    /** New for each upload, so a decision counts only for the picture and the words that were on the admin's screen. */
    version: uuid('version').notNull(),
    /** The member's name and the entry's words when the picture was sent. */
    claim: jsonb('claim').$type<{ name: string; institution: string; qualification: string; fieldOfStudy: string | null; startYear: number | null; endYear: number | null }>().notNull(),
    status: educationProofStatusEnum('status').notNull().default('pending'),
    reviewNote: varchar('review_note', { length: 200 }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('education_proofs_status_idx').on(table.status, table.updatedAt),
    index('education_proofs_user_idx').on(table.userId, table.updatedAt),
    check('education_proofs_image_only_pending', sql`(${table.status} = 'pending') = (${table.image} IS NOT NULL)`),
    check('education_proofs_size', sql`${table.image} IS NULL OR octet_length(${table.image}) BETWEEN 1 AND 1500000`),
    ...servicePolicies('education_proofs'),
  ],
).enableRLS();

// ── QuickWork booking (PDR-0036) ─────────────────────────────────────────────

/** A member's verified mobile number. One account per number, so reviews cannot come from extra accounts. */
export const phoneVerifications = pgTable(
  'phone_verifications',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    /** National form, e.g. 0971234567. */
    phone: varchar('phone', { length: 20 }).notNull(),
    verifiedAt: timestamp('verified_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex('phone_verifications_phone_unique').on(table.phone), ...servicePolicies('phone_verifications')],
).enableRLS();

/** One SMS code. Only a hash is stored; it expires after 10 minutes and allows five tries. */
export const phoneChallenges = pgTable(
  'phone_challenges',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    phone: varchar('phone', { length: 20 }).notNull(),
    codeHash: varchar('code_hash', { length: 64 }).notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    consumedAt: timestamp('consumed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('phone_challenges_user_idx').on(table.userId, table.createdAt),
    index('phone_challenges_phone_idx').on(table.phone, table.createdAt),
    ...servicePolicies('phone_challenges'),
  ],
).enableRLS();

export const quickworkBookingStatusEnum = pgEnum('quickwork_booking_status', [
  'requested', 'accepted', 'declined', 'cancelled', 'started', 'no_show', 'done', 'completed', 'paid',
]);

/** A booking: the task card both sides accept is the agreement (PDR-0033 §5, PDR-0036). */
export const quickworkBookings = pgTable(
  'quickwork_bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    clientUserId: uuid('client_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    talentId: uuid('talent_id').notNull().references(() => talents.id, { onDelete: 'cascade' }),
    talentUserId: uuid('talent_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    taskId: uuid('task_id').references(() => quickworkTasks.id, { onDelete: 'set null' }),
    title: varchar('title', { length: 160 }).notNull(),
    details: text('details').notNull(),
    doneMeans: varchar('done_means', { length: 600 }).notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    hours: integer('hours').notNull(),
    province: varchar('province', { length: 80 }),
    town: varchar('town', { length: 120 }),
    remote: boolean('remote').notNull().default(false),
    priceNgwee: integer('price_ngwee').notNull(),
    priceUnit: quickworkRateUnitEnum('price_unit').notNull(),
    cancellationPolicy: varchar('cancellation_policy', { length: 20 }).notNull().default('free_24h'),
    paymentRoute: varchar('payment_route', { length: 20 }).notNull().default('direct'),
    status: quickworkBookingStatusEnum('status').notNull().default('requested'),
    declineNote: varchar('decline_note', { length: 200 }),
    respondedAt: timestamp('responded_at', { withTimezone: true }),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    cancelledByUserId: uuid('cancelled_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    cancelledLate: boolean('cancelled_late').notNull().default(false),
    startedAt: timestamp('started_at', { withTimezone: true }),
    arrivalConfirmedAt: timestamp('arrival_confirmed_at', { withTimezone: true }),
    noShowAt: timestamp('no_show_at', { withTimezone: true }),
    doneAt: timestamp('done_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    clientPaidAt: timestamp('client_paid_at', { withTimezone: true }),
    talentReceivedAt: timestamp('talent_received_at', { withTimezone: true }),
    /** Given by the client and not checked, only while SMS checks are off (PDR-0041). */
    clientPhone: varchar('client_phone', { length: 20 }),
    agreementVersion: varchar('agreement_version', { length: 40 }),
    clientSignedName: varchar('client_signed_name', { length: 120 }),
    clientSignedAt: timestamp('client_signed_at', { withTimezone: true }),
    talentSignedName: varchar('talent_signed_name', { length: 120 }),
    talentSignedAt: timestamp('talent_signed_at', { withTimezone: true }),
    /** Paid directly between the two people. Levav records it and never holds it. */
    depositNgwee: integer('deposit_ngwee'),
    depositPaidAt: timestamp('deposit_paid_at', { withTimezone: true }),
    depositReceivedAt: timestamp('deposit_received_at', { withTimezone: true }),
    paidAt: timestamp('paid_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quickwork_bookings_client_idx').on(table.clientUserId, table.createdAt),
    index('quickwork_bookings_talent_idx').on(table.talentUserId, table.createdAt),
    check('quickwork_bookings_price_positive', sql`${table.priceNgwee} > 0`),
    check('quickwork_bookings_deposit_range', sql`${table.depositNgwee} IS NULL OR ${table.depositNgwee} BETWEEN 1 AND ${table.priceNgwee}`),
    check('quickwork_bookings_hours', sql`${table.hours} BETWEEN 1 AND 744`),
    check('quickwork_bookings_place', sql`${table.remote} OR ${table.province} IS NOT NULL`),
    check('quickwork_bookings_not_self', sql`${table.clientUserId} <> ${table.talentUserId}`),
    ...servicePolicies('quickwork_bookings'),
  ],
).enableRLS();

/** Insert-only history of every booking change (PDR-0033 §5). */
export const quickworkOfferStatusEnum = pgEnum('quickwork_offer_status', ['sent', 'withdrawn']);

/** A QuickOffer: one talent's price and start for one posted task (PDR-0063). Only the client and that talent see it. */
export const quickworkOffers = pgTable(
  'quickwork_offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    taskId: uuid('task_id').notNull().references(() => quickworkTasks.id, { onDelete: 'cascade' }),
    talentId: uuid('talent_id').notNull().references(() => talents.id, { onDelete: 'cascade' }),
    talentUserId: uuid('talent_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** For the whole task, never a rate. */
    priceNgwee: integer('price_ngwee').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    message: varchar('message', { length: 600 }).notNull(),
    status: quickworkOfferStatusEnum('status').notNull().default('sent'),
    /** The request the client sent from this offer. Changing the offer clears it. */
    bookingId: uuid('booking_id').references(() => quickworkBookings.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('quickwork_offers_one_each').on(table.taskId, table.talentUserId),
    index('quickwork_offers_talent_idx').on(table.talentUserId, table.updatedAt),
    index('quickwork_offers_booking_idx').on(table.bookingId),
    check('quickwork_offers_price_min', sql`${table.priceNgwee} >= 100000`),
    ...servicePolicies('quickwork_offers'),
  ],
).enableRLS();

export const quickworkNoticeKindEnum = pgEnum('quickwork_notice_kind', ['offer_received', 'offer_chosen', 'booking_requested', 'booking_accepted', 'booking_declined', 'booking_cancelled', 'deposit_sent', 'deposit_received', 'work_started', 'work_done', 'work_accepted', 'payment_confirmed', 'payment_settled', 'no_show', 'no_show_withdrawn', 'review_received']);

/** What happened on QuickWork that a member should hear about (PDR-0064). Written with the step itself. */
export const quickworkNotices = pgTable(
  'quickwork_notices',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** Whose step caused it, so one person cannot use up everyone's emails. */
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    kind: quickworkNoticeKindEnum('kind').notNull(),
    taskId: uuid('task_id').references(() => quickworkTasks.id, { onDelete: 'cascade' }),
    bookingId: uuid('booking_id').references(() => quickworkBookings.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    seenAt: timestamp('seen_at', { withTimezone: true }),
    /** When Levav decided to email it. Also what the daily limits count. */
    emailedAt: timestamp('emailed_at', { withTimezone: true }),
  },
  (table) => [
    index('quickwork_notices_user_idx').on(table.userId, table.createdAt),
    index('quickwork_notices_emailed_idx').on(table.emailedAt),
    check('quickwork_notices_about_something', sql`${table.taskId} is not null or ${table.bookingId} is not null`),
    ...servicePolicies('quickwork_notices'),
  ],
).enableRLS();

export const quickworkBookingEvents = pgTable(
  'quickwork_booking_events',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id').notNull().references(() => quickworkBookings.id, { onDelete: 'cascade' }),
    actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
    event: varchar('event', { length: 40 }).notNull(),
    detail: jsonb('detail'),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quickwork_booking_events_booking_idx').on(table.bookingId, table.at),
    // Insert-only: no update policy, matching the grants.
    ...servicePolicies('quickwork_booking_events').slice(0, 2),
  ],
).enableRLS();

export const workSampleStatusEnum = pgEnum('work_sample_status', ['pending', 'approved', 'rejected', 'removed']);

/**
 * A picture of work a talent has done (PDR-0067). Self-declared: always labelled as added by the member, never
 * as verified, and never read by WRI. Always re-made on the server, and shown to others only once an admin has
 * approved it. Removing one clears both pictures.
 */
export const quickworkWorkSamples = pgTable(
  'quickwork_work_samples',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    talentId: uuid('talent_id').notNull().references(() => talents.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 80 }).notNull(),
    about: varchar('about', { length: 300 }),
    image: bytea('image'),
    /** Small square for cards, so a list of talent stays light on mobile data. */
    thumb: bytea('thumb'),
    sha256: varchar('sha256', { length: 64 }).notNull(),
    status: workSampleStatusEnum('status').notNull().default('pending'),
    reviewNote: varchar('review_note', { length: 200 }),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    reviewedBy: uuid('reviewed_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('quickwork_work_samples_talent_idx').on(table.talentId, table.createdAt),
    index('quickwork_work_samples_status_idx').on(table.status, table.createdAt),
    check('quickwork_work_samples_size', sql`${table.image} IS NULL OR octet_length(${table.image}) <= 700000`),
    check('quickwork_work_samples_thumb_size', sql`${table.thumb} IS NULL OR octet_length(${table.thumb}) <= 80000`),
    check('quickwork_work_samples_pictures', sql`${table.status} = 'removed' OR (${table.image} IS NOT NULL AND ${table.thumb} IS NOT NULL)`),
    ...servicePolicies('quickwork_work_samples'),
  ],
).enableRLS();

export const reviewStartEnum = pgEnum('quickwork_review_start', ['on_time', 'little_late', 'late']);
export const reviewCompletionEnum = pgEnum('quickwork_review_completion', ['fully', 'mostly', 'partly', 'not_done']);
export const reviewStatusEnum = pgEnum('quickwork_review_status', ['shown', 'removed']);

/**
 * The client's closing review of one paid booking (PDR-0033 §6, PDR-0067). One for each booking. The client's
 * answers can never be changed: the grants allow updates only to the talent's reply and to Levav's check of it.
 */
export const quickworkReviews = pgTable(
  'quickwork_reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id').notNull().references(() => quickworkBookings.id, { onDelete: 'cascade' }),
    clientUserId: uuid('client_user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    talentId: uuid('talent_id').notNull().references(() => talents.id, { onDelete: 'cascade' }),
    startedOn: reviewStartEnum('started_on').notNull(),
    completion: reviewCompletionEnum('completion').notNull(),
    quality: smallint('quality').notNull(),
    communication: smallint('communication').notNull(),
    initiative: smallint('initiative').notNull(),
    bookAgain: boolean('book_again').notNull(),
    comment: varchar('comment', { length: 600 }),
    status: reviewStatusEnum('status').notNull().default('shown'),
    reply: varchar('reply', { length: 400 }),
    repliedAt: timestamp('replied_at', { withTimezone: true }),
    reportNote: varchar('report_note', { length: 400 }),
    reportedAt: timestamp('reported_at', { withTimezone: true }),
    decidedAt: timestamp('decided_at', { withTimezone: true }),
    decidedBy: uuid('decided_by').references(() => users.id, { onDelete: 'set null' }),
    decisionNote: varchar('decision_note', { length: 200 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('quickwork_reviews_one_each').on(table.bookingId),
    index('quickwork_reviews_talent_idx').on(table.talentId, table.createdAt),
    check('quickwork_reviews_points', sql`${table.quality} BETWEEN 1 AND 5 AND ${table.communication} BETWEEN 1 AND 5 AND ${table.initiative} BETWEEN 1 AND 5`),
    ...servicePolicies('quickwork_reviews'),
  ],
).enableRLS();

// Member confirmation that they are 18 or older (age gate). One row per member,
// written once and never changed: insert-only, matching the grants.
export const ageConfirmations = pgTable(
  'age_confirmations',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  () => [
    // Insert-only: no update policy, matching the grants.
    ...servicePolicies('age_confirmations').slice(0, 2),
  ],
).enableRLS();

// Levav 28 level confirmation: the person confirms their own level (PDR-0016). Insert-only, one row
// per confirmation. Attempts must point at a confirmation for the same person and level.
export const levav28LevelConfirmations = pgTable(
  'levav28_level_confirmations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    level: text('level').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    // Target of the attempts' composite key: the confirmation must belong to the same person and level.
    uniqueIndex('levav28_level_confirmations_key').on(table.id, table.userId, table.level),
    check(
      'levav28_level_confirmations_level_known',
      sql`${table.level} in ('staff_accountant', 'senior_accountant', 'accounting_manager', 'stores_supervisor', 'stores_manager')`,
    ),
    pgPolicy('levav28_level_confirmations_service_select', { for: 'select' as const, to: levavAppRole, using: sql`${table.userId} = app_current_user_id()` }),
    pgPolicy('levav28_level_confirmations_service_insert', { for: 'insert' as const, to: levavAppRole, withCheck: sql`${table.userId} = app_current_user_id()` }),
  ],
).enableRLS();

// Levav 28 practice attempts: one row per scripted day answered. Append-only:
// no update or delete policy or grant for the app role, and a trigger refuses
// UPDATE and TRUNCATE for every role. Practice only (mode is constrained): an
// attempt is never evidence and nothing in WRI reads this table (PDR-0023).
export const levav28Attempts = pgTable(
  'levav28_attempts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    attemptId: uuid('attempt_id').notNull(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    confirmationId: uuid('confirmation_id').notNull(),
    mode: text('mode').notNull().default('practice'),
    packId: text('pack_id').notNull(),
    level: text('level').notNull(),
    day: integer('day').notNull(),
    eventId: text('event_id').notNull(),
    optionId: text('option_id').notNull(),
    kpi: text('kpi').notNull(),
    outcome: text('outcome').notNull(),
    dimensions: text('dimensions').array().notNull(),
    runnerVersion: text('runner_version').notNull(),
    followUps: text('follow_ups').notNull(),
    recordedAt: timestamp('recorded_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'levav28_attempts_confirmation_fk',
      columns: [table.confirmationId, table.userId, table.level],
      foreignColumns: [levav28LevelConfirmations.id, levav28LevelConfirmations.userId, levav28LevelConfirmations.level],
    }),
    // One answer per scripted day, per person and attempt. Scoping the key to the owner means one
    // person can never claim or block another person's attempt id.
    uniqueIndex('levav28_attempts_user_attempt_day_once').on(table.userId, table.attemptId, table.day),
    index('levav28_attempts_user_recorded_idx').on(table.userId, table.recordedAt),
    check('levav28_attempts_mode_practice', sql`${table.mode} = 'practice'`),
    check(
      'levav28_attempts_pack_matches_level',
      sql`(${table.packId} = 'accountant.staff.v1' and ${table.level} in ('staff_accountant', 'senior_accountant'))
        or (${table.packId} = 'accountant.head.v1' and ${table.level} = 'accounting_manager')
        or (${table.packId} = 'stores.staff.v1' and ${table.level} = 'stores_supervisor')
        or (${table.packId} = 'stores.head.v1' and ${table.level} = 'stores_manager')`,
    ),
    check(
      'levav28_attempts_pack_known',
      sql`${table.packId} in ('accountant.staff.v1', 'accountant.head.v1', 'stores.staff.v1', 'stores.head.v1')`,
    ),
    check(
      'levav28_attempts_level_known',
      sql`${table.level} in ('staff_accountant', 'senior_accountant', 'accounting_manager', 'stores_supervisor', 'stores_manager')`,
    ),
    check('levav28_attempts_day_range', sql`${table.day} between 1 and 5`),
    check('levav28_attempts_outcome_known', sql`${table.outcome} in ('sound', 'partial', 'unsound')`),
    check('levav28_attempts_dimensions_present', sql`cardinality(${table.dimensions}) >= 1`),
    // Follow-ups stay unwritten until an AI provider is approved (see day.ts).
    check('levav28_attempts_follow_ups_not_configured', sql`${table.followUps} = 'not_configured'`),
    pgPolicy('levav28_attempts_service_select', { for: 'select' as const, to: levavAppRole, using: sql`${table.userId} = app_current_user_id()` }),
    pgPolicy('levav28_attempts_service_insert', { for: 'insert' as const, to: levavAppRole, withCheck: sql`${table.userId} = app_current_user_id()` }),
  ],
).enableRLS();

// Levav 28 practice weeks (PDR-0039): one simulated workplace per row, written for the person's own
// work or taken from a scripted pack. What the person typed is not stored. Insert-only, and practice
// only: nothing in WRI reads these three tables. A week with no day yet is a proposal the person has
// not accepted (PDR-0016).
export const levav28Weeks = pgTable(
  'levav28_weeks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    packId: text('pack_id'),
    seniority: text('seniority').notNull(),
    setting: jsonb('setting').notNull(),
    model: text('model'),
    /** Which consent wording the person agreed to before their words went to the AI provider. */
    consentVersion: text('consent_version'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('levav28_weeks_owner_key').on(table.id, table.userId),
    index('levav28_weeks_user_created_idx').on(table.userId, table.createdAt),
    check('levav28_weeks_source_complete', sql`(${table.source} = 'generated' and ${table.packId} is null and ${table.model} is not null and ${table.consentVersion} is not null)
        or (${table.source} = 'scripted' and ${table.packId} is not null and ${table.model} is null)`),
    check('levav28_weeks_seniority_known', sql`${table.seniority} in ('starting', 'doing', 'supervising', 'heading')`),
    pgPolicy('levav28_weeks_owner_select', { for: 'select' as const, to: levavAppRole, using: sql`${table.userId} = app_current_user_id()` }),
    pgPolicy('levav28_weeks_owner_insert', { for: 'insert' as const, to: levavAppRole, withCheck: sql`${table.userId} = app_current_user_id()` }),
  ],
).enableRLS();

// One day of a week, with its rubric. The rubric is stored before the person answers and never changes.
export const levav28WeekDays = pgTable(
  'levav28_week_days',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    weekId: uuid('week_id').notNull(),
    userId: uuid('user_id').notNull(),
    day: integer('day').notNull(),
    content: jsonb('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'levav28_week_days_week_fk',
      columns: [table.weekId, table.userId],
      foreignColumns: [levav28Weeks.id, levav28Weeks.userId],
    }).onDelete('cascade'),
    uniqueIndex('levav28_week_days_once').on(table.weekId, table.userId, table.day),
    check('levav28_week_days_range', sql`${table.day} between 1 and 5`),
    pgPolicy('levav28_week_days_owner_select', { for: 'select' as const, to: levavAppRole, using: sql`${table.userId} = app_current_user_id()` }),
    pgPolicy('levav28_week_days_owner_insert', { for: 'insert' as const, to: levavAppRole, withCheck: sql`${table.userId} = app_current_user_id()` }),
  ],
).enableRLS();

// The person's one answer to a day.
export const levav28WeekAnswers = pgTable(
  'levav28_week_answers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    weekId: uuid('week_id').notNull(),
    userId: uuid('user_id').notNull(),
    day: integer('day').notNull(),
    optionId: text('option_id').notNull(),
    outcome: text('outcome').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'levav28_week_answers_day_fk',
      columns: [table.weekId, table.userId, table.day],
      foreignColumns: [levav28WeekDays.weekId, levav28WeekDays.userId, levav28WeekDays.day],
    }).onDelete('cascade'),
    uniqueIndex('levav28_week_answers_once').on(table.weekId, table.userId, table.day),
    check('levav28_week_answers_outcome_known', sql`${table.outcome} in ('sound', 'partial', 'unsound')`),
    pgPolicy('levav28_week_answers_owner_select', { for: 'select' as const, to: levavAppRole, using: sql`${table.userId} = app_current_user_id()` }),
    pgPolicy('levav28_week_answers_owner_insert', { for: 'insert' as const, to: levavAppRole, withCheck: sql`${table.userId} = app_current_user_id()` }),
  ],
).enableRLS();

/**
 * PDR-0069: one exchange with the Levav 28 coach about one decision. Rows are only added. `said` is what
 * the person typed, without contact details, and is empty when the coach stopped to point them to help.
 */
export const levav28CoachTurns = pgTable(
  'levav28_coach_turns',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    weekId: uuid('week_id').notNull(),
    userId: uuid('user_id').notNull(),
    day: integer('day').notNull(),
    step: integer('step').notNull(),
    said: varchar('said', { length: 1600 }),
    reply: jsonb('reply').notNull(),
    model: text('model').notNull(),
    promptVersion: text('prompt_version').notNull(),
    consentVersion: text('consent_version').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'levav28_coach_turns_answer_fk',
      columns: [table.weekId, table.userId, table.day],
      foreignColumns: [levav28WeekAnswers.weekId, levav28WeekAnswers.userId, levav28WeekAnswers.day],
    }).onDelete('cascade'),
    uniqueIndex('levav28_coach_turns_once').on(table.weekId, table.userId, table.day, table.step),
    index('levav28_coach_turns_user_idx').on(table.userId, table.consentVersion),
    check('levav28_coach_turns_step_range', sql`${table.step} between 1 and 3`),
    check('levav28_coach_turns_said', sql`(${table.said} is null) = (${table.reply}->>'kind' = 'care')`),
    pgPolicy('levav28_coach_turns_owner_select', { for: 'select' as const, to: levavAppRole, using: sql`${table.userId} = app_current_user_id()` }),
    pgPolicy('levav28_coach_turns_owner_insert', { for: 'insert' as const, to: levavAppRole, withCheck: sql`${table.userId} = app_current_user_id()` }),
  ],
).enableRLS();

/** PDR-0046: one row per member and matching job, so a member is told about a job once. */
export const matchAlerts = pgTable(
  'match_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    seenAt: timestamp('seen_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('match_alerts_user_job_unique').on(table.userId, table.jobId),
    index('match_alerts_user_idx').on(table.userId, table.createdAt),
    ...servicePolicies('match_alerts'),
  ],
).enableRLS();

/** PDR-0071: whether a member lets AI read their work beside open jobs. One row per member. */
export const aiMatchChoices = pgTable(
  'ai_match_choices',
  {
    userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
    consentVersion: text('consent_version').notNull(),
    agreedAt: timestamp('agreed_at', { withTimezone: true }).notNull().defaultNow(),
    /** Set when the member turns it off. Their readings are then no longer used. */
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
  },
  () => servicePolicies('ai_match_choices'),
).enableRLS();

/**
 * PDR-0071: what AI made of one job for one member, for one version of their profile. `cv_words` and `job_words`
 * are quotes that code found in the profile and the advert. A job that does not fit is kept too, so it is read once.
 */
export const jobReadings = pgTable(
  'job_readings',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    jobId: uuid('job_id').notNull().references(() => jobs.id, { onDelete: 'cascade' }),
    profileVersion: text('profile_version').notNull(),
    /** The advert's text when it was read. A changed advert is read again. */
    jobVersion: text('job_version').notNull(),
    fit: text('fit').notNull(),
    cvWords: varchar('cv_words', { length: 200 }),
    jobWords: varchar('job_words', { length: 200 }),
    checkWords: varchar('check_words', { length: 200 }),
    model: text('model').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ name: 'job_readings_pkey', columns: [table.userId, table.jobId] }),
    index('job_readings_job_idx').on(table.jobId),
    check('job_readings_fit_known', sql`${table.fit} in ('strong', 'possible', 'none')`),
    check('job_readings_reason', sql`${table.fit} = 'none' or (${table.cvWords} is not null and ${table.jobWords} is not null)`),
    ...servicePolicies('job_readings'),
  ],
).enableRLS();

export const applicationEmailStatusEnum = pgEnum('application_email_status', ['sending', 'sent', 'failed', 'unknown']);

/**
 * PDR-0052: an application Levav emailed to an employer because the member pressed send. One row per
 * member and job, so no employer gets the same application twice. The letter and CV are kept as they
 * were sent: the member can see them, and a retry repeats exactly the same email.
 */
export const applicationEmails = pgTable(
  'application_emails',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    /** Empty once the job itself is deleted: the member's record of what was sent stays. */
    jobId: uuid('job_id').references(() => jobs.id, { onDelete: 'set null' }),
    jobTitle: varchar('job_title', { length: 300 }).notNull(),
    employerName: varchar('employer_name', { length: 300 }).notNull(),
    toEmail: varchar('to_email', { length: 320 }).notNull(),
    replyTo: varchar('reply_to', { length: 320 }).notNull(),
    subject: varchar('subject', { length: 300 }).notNull(),
    letter: text('letter').notNull(),
    cv: jsonb('cv').$type<Record<string, unknown>>().notNull(),
    status: applicationEmailStatusEnum('status').notNull().default('sending'),
    attempt: integer('attempt').notNull().default(1),
    attemptedAt: timestamp('attempted_at', { withTimezone: true }).notNull().defaultNow(),
    sentAt: timestamp('sent_at', { withTimezone: true }),
    providerId: varchar('provider_id', { length: 120 }),
    failure: varchar('failure', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('application_emails_user_job_unique').on(table.userId, table.jobId),
    index('application_emails_attempted_idx').on(table.attemptedAt),
    ...servicePolicies('application_emails'),
  ],
).enableRLS();

export const jobAlertFrequencyEnum = pgEnum('job_alert_frequency', ['daily', 'weekly', 'monthly']);

/**
 * PDR-0059: a job alert by email. No account is needed, so the address must confirm first. The token is
 * the only key to an alert and is never returned to a browser. Stopping an alert erases the address; a keyed
 * code of it stays, so the limits on emailing one person cannot be reset by stopping.
 */
export const jobAlerts = pgTable(
  'job_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 255 }),
    addressKey: varchar('address_key', { length: 64 }).notNull(),
    token: varchar('token', { length: 64 }).notNull(),
    /** Can only stop the alert: mail apps put this one in a web address. */
    stopToken: varchar('stop_token', { length: 64 }).notNull(),
    category: varchar('category', { length: 100 }),
    employmentType: varchar('employment_type', { length: 20 }),
    province: varchar('province', { length: 80 }),
    frequency: jobAlertFrequencyEnum('frequency').notNull(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }),
    /** Jobs published up to here have been covered. */
    coveredUntil: timestamp('covered_until', { withTimezone: true }),
    lastEmailedAt: timestamp('last_emailed_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    stoppedAt: timestamp('stopped_at', { withTimezone: true }),
    /** The owner of the address said the request was not theirs: no stranger can have it emailed again. */
    refusedAt: timestamp('refused_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('job_alerts_token_unique').on(table.token),
    uniqueIndex('job_alerts_stop_token_unique').on(table.stopToken),
    index('job_alerts_address_key_idx').on(table.addressKey),
    uniqueIndex('job_alerts_live_unique').on(table.email, sql`coalesce(${table.category}, '')`, sql`coalesce(${table.employmentType}, '')`, sql`coalesce(${table.province}, '')`).where(sql`${table.stoppedAt} is null`),
    index('job_alerts_due_idx').on(table.lastEmailedAt).where(sql`${table.stoppedAt} is null and ${table.confirmedAt} is not null`),
    check('job_alerts_address_kept_only_while_live', sql`(${table.stoppedAt} is null) = (${table.email} is not null)`),
    check('job_alerts_email_lower', sql`${table.email} = lower(${table.email})`),
    check('job_alerts_confirmed_has_start', sql`${table.confirmedAt} is null or ${table.coveredUntil} is not null`),
    ...servicePolicies('job_alerts'),
  ],
).enableRLS();

/** Every alert email, so the day's limit counts what was really sent. Holds no address. */
export const jobAlertEmails = pgTable(
  'job_alert_emails',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    alertId: uuid('alert_id').notNull().references(() => jobAlerts.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 10 }).notNull(),
    status: applicationEmailStatusEnum('status').notNull().default('sending'),
    /** Where the alert stood before this email, to go back to if it may not have arrived. */
    coveredBefore: timestamp('covered_before', { withTimezone: true }),
    emailedBefore: timestamp('emailed_before', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('job_alert_emails_created_idx').on(table.createdAt),
    index('job_alert_emails_alert_idx').on(table.alertId),
    check('job_alert_emails_kind_known', sql`${table.kind} in ('confirm', 'digest')`),
    ...servicePolicies('job_alert_emails'),
  ],
).enableRLS();

/** How often someone tried to sign in or asked for a confirmation email (PDR-0061). Keys are one-way codes. */
export const authAttempts = pgTable(
  'auth_attempts',
  {
    key: varchar('key', { length: 64 }).primaryKey(),
    count: integer('count').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  },
  (table) => [
    check('auth_attempts_count_sane', sql`${table.count} >= 0`),
    index('auth_attempts_expires_idx').on(table.expiresAt),
    ...servicePolicies('auth_attempts'),
    pgPolicy('auth_attempts_service_delete', { for: 'delete' as const, to: levavAppRole, using: sql`${table.expiresAt} < now()` }),
  ],
).enableRLS();
