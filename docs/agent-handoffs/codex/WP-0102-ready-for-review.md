# WP-0102 — READY_FOR_REVIEW

**Packet:** WP-0102 Intelligent onboarding  
**Audit classification:** COMPLETE  
**Branch:** `agent/wp-0102-intelligent-onboarding`  
**Base:** `main` (WP-0101 is already an ancestor of `main`)  
**Status:** READY_FOR_REVIEW — D-0102-1 and D-0102-2 verified fixed

## What was built

- Replaced the legacy questionnaire with progressive onboarding across the four-axis
  capability model: platform intentions, employment situation, private opportunity posture,
  and confirmed career context.
- Added an additive, reversible migration for nullable onboarding context, including separate
  situation, posture and intention fields; taxonomy references; the member's own title;
  target role; seniority; industry; work mode; draft state; taxonomy version and confirmation
  timestamps.
- Added resumable career drafting, explicit confirmation, skip paths and deterministic routing
  to existing destinations.
- Preserved locally-specific and non-English titles byte-for-byte while allowing the member to
  confirm a canonical taxonomy role. No AI classification or silent assignment exists.
- Added a confirmation gate for situations inferred by migration 0007. The migrated value is
  explicitly explained and remains inert until the member confirms or changes it.
- Removed prohibited “gig” wording and routed all onboarding UI copy through governed keys.
- Added companion route/navigation hardening: authenticated onboarding/profile routes are
  protected, fake local notification state is retired, and the shared navigation uses the real
  theme system. These changes are disclosed because they are present in the branch even though
  they are not part of WP-0102's database model.

## Previously reported defects

| Defect | Resolution and evidence |
|---|---|
| D-0102-1 — migrated situation was silently reassigned | `confirmSituation` is owner-scoped; `Onboarding` gates the career step when `situationInferred` is true; confirming clears the flag and stamps `situationConfirmedAt`; changing writes the selected value. Three direct API tests cover confirm, change and missing-record rejection. Approved §17.12 copy is seeded and rendered. |
| D-0102-2 — analytics categories absent | Situation and posture events include only their fixed enum category. A regression test proves both categories are emitted and the user id is absent. |

## Migration and rollback

- `db/migrations/0007_small_wallow.sql` renames goals to intentions, adds the new nullable
  axes/career fields, converts legacy values, marks migrated situations inferred, adds taxonomy
  foreign keys, and makes partial completion valid.
- `db/rollbacks/0007_small_wallow.sql` reconstructs `personal_status`, restores legacy goal
  slugs and required completion semantics, removes the new foreign keys/columns, and drops the
  three new enum types.
- Existing `user_onboarding` RLS continues to enforce person-owned access. No public or employer
  read endpoint for `opportunity_posture` exists.
- `npm run db:generate` reports 10 tables and no schema changes, so the schema and committed
  migration metadata are aligned.

## API changes

- `onboarding.complete`: owner-only write for intentions, employment situation and private
  opportunity posture. All three may remain unspecified.
- `onboarding.saveCareerDraft`: persists a non-authoritative, resumable draft for the caller.
- `onboarding.confirmCareer`: validates active taxonomy entities and family/role consistency in
  a transaction before making only the member-confirmed fields authoritative.
- `onboarding.skipCareer`: completes onboarding without career detail and routes to a working
  destination.
- `onboarding.confirmSituation`: resolves an inferred legacy migration only after explicit
  member confirmation.
- `onboarding.get`: accepts no user id and returns only the caller's record. No employer-facing
  router exposes opportunity posture.

## Acceptance criteria

| # | Evidence |
|---|---|
| 1 | Migration 0007 adds nullable fields and has a genuine rollback. Existing person-owned RLS/grants remain binding. |
| 2 | `skipCareer` and null-axis tests complete without career context; career draft is stored server-side and locally for connection recovery. |
| 3 | The test title `  Umphathi Wezimali  ` is stored and displayed without trimming, including whitespace. |
| 4 | Drafts are stored only in `careerDraft`; authoritative columns are written only by `confirmCareer`. No resolver result is automatically assigned. |
| 5 | UI strings use the copy module. `rg -n "gig" src/lib/onboardingRouting.ts` returns no matches. |
| 6 | An existing completed record with every new career field null loads without forced re-onboarding. |
| 7 | Local plus server draft persistence, loading/error states and responsive single-column defaults cover dropped connections and 360 px use. Prior product review verified `/welcome` live at 360 px without overflow; current static audit remains clean. |
| 8 | Direct API tests reject a role from another family and an inactive role before any authoritative write. |
| 9 | 87 tests pass; server typecheck clean; frontend 128/128 baseline passes and shrank from 136; production build passes. |
| 10 | Situation, posture and intentions are separate columns. No role column was added to `users`. |
| 11 | A test completes with all three axes unspecified and retains a working default route. |
| 12 | Opportunity posture has no employer-reachable endpoint; a direct attempted cross-user read is rejected before database access. |
| 13 | Selecting `hire` writes only an intention; the test proves no membership, role, entitlement or transaction is created. |
| 14 | Legacy migrated situations set `situation_inferred`; the UI gate and owner-only confirmation prevent consumption as declared state. WP-0105 must continue excluding unconfirmed values from ordering. |
| 15 | Prohibited “gig” wording is absent from `onboardingRouting.ts`. |
| 16 | Onboarding events contain step names, counts, booleans and approved fixed enum categories only; regression test proves no user id is emitted. |

## Tests and commands

| Command | Result |
|---|---|
| `npm test` | 14 files, 87 tests passed |
| `npm run typecheck` | Server clean; frontend 128 current / 128 baselined; no new errors |
| `npm run build` | Passed; 2,914 modules; JS 2,497.85 kB / 636.85 kB gzip |
| `npm run db:generate` | 10 tables; no schema changes; nothing to migrate |
| `git diff --check` | Passed |
| `rg -n "gig" src/lib/onboardingRouting.ts` | No matches |

Critical tests cover unspecified axes, `hire` granting nothing, posture privacy, existing null
records, byte-identical own-title drafts and confirmation, family mismatch, inactive roles,
cross-user input rejection, migrated-situation confirmation and safe analytics payloads.

## Security and privacy

- All writes and reads use `authedProcedure` and derive identity only from the session.
- Opportunity posture stays on the person's private onboarding row. There is no organisation or
  employer join/read path.
- Selecting an intention never grants a capability. Organisation membership remains the source
  of organisation capabilities.
- Server validation does not trust the client-supplied taxonomy relationship, active state or
  taxonomy version.
- Title-resolution and onboarding events contain no user identifiers or free-text titles.

## Performance and limitations

- Taxonomy lookups are bounded and use the indexes delivered by WP-0101.
- Career draft writes are debounced by 500 ms and survive a dropped connection through local
  recovery, with server persistence when connectivity exists.
- The pre-existing Vite large-chunk warning remains; this packet does not solve route splitting.
- The final branch also contains shared navigation/route hardening in commit `9d813a0`. Keeping
  it disclosed in this PR avoids hiding adjacent behaviour in the WP-0103 stack.

## Owner's next action

Review the draft preview and this evidence. Do not merge WP-0103 first. Once WP-0102 is
accepted, merge WP-0102 into `main`, retarget WP-0103 to `main`, then review WP-0103's final
diff and 360 px profile preview.
