# WP-0103 — READY_FOR_REVIEW

**Packet:** WP-0103 Professional profile  
**Audit classification:** COMPLETE  
**Branch:** `agent/wp-0103-professional-profile` (stacked on WP-0102 at `9d813a0`)  
**Draft PR:** [#23](https://github.com/Kagencyz/Levav-Afrika/pull/23)  
**Review status:** READY_FOR_REVIEW — independent QA found no remaining concrete WP-0103 defects

## Implementation summary

WP-0103 replaces the mock/local professional-profile experience with a person-owned,
server-backed profile. A member can create and edit profile basics, upload a photo and
cover, add or delete experience, education, projects, certifications and links, feature
projects or links, and choose profile, section and item visibility. The public directory
and direct profile reads enforce those choices on the server.

Every member-entered field or item is stored and rendered as `self_declared`; this packet
contains no verified state or badge. The profile renders only the governed private-WRI
notice and no WRI, readiness or score value.

Supabase Storage is the selected object-storage provider. The bucket is private and reads
use short-lived signed URLs. Visibility is implemented at both section and row level; the
row model is the backwards-compatible superset proposed by the packet.

## Files changed

### Database and migration

- `db/schema.ts`
- `db/migrations/0000_levav_app_role.sql`
- `db/migrations/0008_professional_profile.sql`
- `db/migrations/0009_flowery_corsair.sql`
- `db/migrations/0010_eminent_shatterstar.sql`
- `db/migrations/meta/0008_snapshot.json`
- `db/migrations/meta/0009_snapshot.json`
- `db/migrations/meta/0010_snapshot.json`
- `db/migrations/meta/_journal.json`
- `db/rollbacks/0008_professional_profile.sql`

### Server and API

- `server/routes/talent.ts`
- `server/lib/profileImage.ts`
- `server/lib/profileStorage.ts`
- `server/lib/profileVisibility.ts`
- `server/lib/uploadRateLimit.ts`
- `server/lib/env.ts`
- `server/routes/dashboard.ts`
- `server/router.ts`

### Client

- `src/pages/ProfileCreate.tsx`
- `src/pages/TalentProfile.tsx`
- `src/pages/TalentDirectory.tsx`
- `src/components/profile/ProfileImageUploader.tsx`
- `src/components/profile/ProfileSectionsEditor.tsx`
- `src/hooks/useOwnTalentProfile.ts`
- `src/pages/Dashboard.tsx`
- `src/App.tsx`

### Copy, dependencies, tests and documentation

- `docs/product/COPY_DICTIONARY.md`
- `src/copy/locales/en-ZM.ts`
- `scripts/generate-copy.mjs`
- `package.json`, `package-lock.json`
- `typecheck-baseline.json`
- `docs/implementation/PROFESSIONAL_PROFILE.md`
- Profile migration, policy, route, visibility, image, storage, upload limiter, component,
  page, router and route regression tests added or updated under `db/`, `server/` and `src/`.

## Migrations

### 0008 — professional profile

- Adds headline, about, images, taxonomy role, original title, claim state and section
  visibility to `talents`.
- Creates separate experience, education, project, certification and link rows, plus the
  durable upload-rate counter.
- Backfills every non-null legacy `category` into `self_described_title`; exact active
  taxonomy matches also populate `career_role_id`; only then drops `category`.
- Creates the owner-constrained deletion function and initial RLS/grants.

### 0009 — profile policy hardening

- Removes all item-table `DELETE` and broad `ALL` policies.
- Replaces the service path with explicit `SELECT`, `INSERT` and `UPDATE` policies.
- Deletion remains possible only through the owner-constrained function executable by
  `levav_app`.

### 0010 — foreign-key indexes

- Adds the six indexes reported by the Supabase performance advisor for the five profile
  owner foreign keys and `talents.career_role_id`.

### Rollback and staging evidence

Migration 0008 and its rollback were rehearsed on the empty authorised staging project
`levav-talent-staging` (`ftgbremlxpouwubyrccv`). Migrations 0009 and 0010 were then applied
there. The resulting staging schema has no legacy category column, no item-table
`DELETE`/`ALL` policy, no `DELETE`/`TRUNCATE` grant for `anon`, `authenticated` or
`levav_app`, and no profile foreign-key performance warning.

The SQL rollback removes all database objects introduced by WP-0103. Supabase does not
permit safe direct SQL deletion of Storage objects; the private bucket remains until its
objects and bucket are removed through the Storage API. This operational boundary is
documented in `docs/implementation/PROFESSIONAL_PROFILE.md`.

Staging contained no legacy talent rows, so the measured category mapping result is `0/0`
and a rate is not meaningful. The implementation document contains the read-only production
preflight query that must record the denominator and exact-match numerator before production
rollout. Production was not queried or changed.

## API changes

- `talent.list`: retains anonymous directory reads, but now returns only rows whose profile
  and basics are public. Authenticated members additionally receive `signed_in` rows.
- `talent.getById`: retains direct reads while enforcing profile, section and row visibility;
  an authenticated owner can request an explicit public preview.
- `talent.getOwnProfile`, `create`, `update`, `addItem`, `updateItem`, `deleteItem`,
  `uploadImage` and `setSectionVisibility`: person-owned writes with no administrator bypass.
- Public DTOs expose the public profile id but omit owner user ids, taxonomy internals,
  storage keys, email and phone.
- Compatibility input `category` maps to `selfDescribedTitle` while old clients are retired;
  submitting `null` preserves the legacy clear operation.
- The previously local-only `/settings` profile/privacy editor is unreachable and redirects
  to the real server-backed profile editor.

## Acceptance evidence

| Criterion | Evidence |
|---|---|
| 1. Reversible migration; RLS/grants; no DELETE grant | Forward/rollback tests, RLS audit tests and staging policy/grant queries pass. 0009 removes DELETE/ALL policies. |
| 2. Existing profiles load with null new fields | Migration keeps new scalar fields nullable; profile view falls back to legacy bio and does not require re-entry. Migration regression test covers the null path. |
| 3. Preserve and map category | SQL copies all non-null category values verbatim to `self_described_title`, sets taxonomy ids only on exact active matches, then drops category. Accountant and unmapped Bursar-style cases are tested. Staging rate: 0/0; production preflight is documented. |
| 4. Self-declared in DB and UI | Database claim-state defaults/checks and DTOs expose only `self_declared`; profile and item UI use `profile.evidence.selfdeclared`. No verified state or badge was added. |
| 5. Server-side visibility | Direct-API negative tests cover private sections and rows, cross-user reads and writes, anonymous reads, and administrator non-bypass. Signed-in/public directory cases are both covered. |
| 6. New profiles private by default | Database and input defaults are `private`; stranger-read negative test passes. |
| 7. Image restrictions | 3 MB request cap, JPEG/PNG magic and structure validation, 25 MP decoded-pixel limit, Sharp decode/re-encode, polyglot/disguised file tests and upload-rate tests pass. |
| 8. Responsive images and unloaded state | Photo variants: 256/512/768; cover: 640/1280/1600. Signed `srcset` is rendered. Missing and failed images have distinct usable states and retry coverage. |
| 9. 360 px and non-colour claim distinction | Responsive/static audit found no fixed-width or overflow path; self-declared is rendered as text with an icon. Live 360 px verification remains the draft-preview gate and is not claimed here. |
| 10. No WRI/score/readiness element | `rg -n "WRI|wri" src/pages/TalentProfile.tsx` returns only the `profile.wri.private` governed-copy use. |
| 11. Gates pass without baseline growth | 32 files / 146 tests pass; server typecheck clean; frontend 112/112 passes and shrank from 128; client and server production builds pass. |

## Tests added or changed

- Migration shape, preservation, rollback, RLS/grant and role-bootstrap tests.
- Profile API privacy, owner-only mutation, admin non-bypass, row and section visibility,
  signed-in directory, legacy compatibility and link-protocol tests.
- JPEG/PNG validation, malformed container, polyglot, oversized/dimension-bomb, EXIF/GPS
  stripping, responsive variant and storage-key privacy tests.
- Durable upload limiter tests.
- Profile image loading/failure and five-section editor tests.
- Profile route, router allowlist and copy-drift tests.

## Commands run and results

| Command | Result |
|---|---|
| `npx vitest run server/routes/talent.list-visibility.test.ts server/routes/talent.test.ts` | 2 files, 7 tests passed |
| `npm test` | 32 files, 146 tests passed |
| `npm run typecheck` | Server clean; frontend 112 current / 112 baselined; no new errors |
| `npm run build` | Passed; 2,913 modules; JS 2,450.05 kB / 625.64 kB gzip |
| `npm run build:server` | Passed; `dist-server/boot.js` 100.46 kB |
| `npm run db:generate` | 16 tables; no schema changes; nothing to migrate |
| `git diff --check` | Passed |
| `npm audit --omit=dev --offline` | 0 vulnerabilities |
| GitHub PR #23 checks | Both `verify` jobs, Vercel, Vercel Preview Comments and Cloudflare Pages passed; Supabase Preview intentionally skipped |

## Security and permission checks

- Public DTOs do not expose private owner ids or object keys.
- Storage keys are rooted at the already-public profile id, never the owner user UUID.
- The bucket is private and has a 5 MB JPEG/PNG provider limit; the application uses a
  stricter 3 MB source cap to stay under Vercel's request limit.
- JPEG/PNG bytes are decoded and re-encoded, stripping EXIF/GPS and preventing executable
  payload storage. Dimension checks are bounded before any decompression.
- Upload rate limiting is durable Postgres state: 12 attempts per user per hour.
- Links accept only `http:` and `https:`.
- Organisation membership and administrator access do not grant profile ownership.
- Structured events contain correlation id, actor id and non-content metadata only. Under
  PDR-0009 these are operational logs, not described as a durable audit trail.

## Performance notes

- Responsive image variants avoid serving the largest image to every viewport.
- Foreign-key indexes clear all WP-0103 Supabase performance-advisor warnings.
- The existing Vite chunk warning remains: the main JS chunk is 2.45 MB (625.64 kB gzip).
  This packet does not introduce the route-level splitting owed before Feed work.
- Staging is empty, so new-index unused notices are expected rather than evidence of waste.

## Known limitations and boundaries

- Live 360 px browser verification was unavailable in this environment. Static responsive
  review and component tests pass; the draft Vercel preview is the final visual gate. The
  preview is protected by Vercel SSO and returns the expected SSO redirect anonymously.
- The only staging security-advisor finding is the pre-existing `pg_trgm` extension in the
  public schema; it is not introduced by WP-0103.
- The production category mapping denominator/rate must be recorded before rollout.
- Production migration and deployment were deliberately not performed.
- Self-declared profile items may be truly deleted in Sprint 1. When the Sprint 2 Evidence
  Graph attaches provenance, EVD-002 forbids silent evidence overwrite/deletion; that packet
  must replace this boundary with evidence-aware lifecycle handling.
- No durable product audit store exists yet under PDR-0009. Structured server logs are not a
  substitute and the UI does not claim otherwise.

## Status

`READY_FOR_REVIEW`. Independent QA re-ran all gates and found no remaining concrete WP-0103
defects. Commit `dc79b46` is published in stacked draft PR #23 against
`agent/wp-0102-intelligent-onboarding`; all automated PR checks pass. The remaining acceptance
action is the owner's live 360 px review through the SSO-protected Vercel preview.
