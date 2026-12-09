# WP-0701 — Be found: vetted talent, verified employers, contact by consent

**Authority:** PDR-0021 · **Builds on:** WP-0103 (professional profile), WP-0601 (jobs) · **Requirements:** PROF-001/002/003, AUTH-003, SEC-004, DATA-MODEL-003, EMP-TAL (search), MON-004
**State:** IN_BUILD (lead backend; builders frontend) · **Review:** `levav-reviewer` mandatory (auth, entitlement, migration, pricing)

## Owner decisions (2026-12-09)
1. Talent profiles are visible **only to verified employers** (members of an organisation with `verification_status = 'verified'`) and admins. Never public, never to unverified organisations.
2. Jobs stay **public to browse**. Only **registered and vetted** talent may apply. A Levav admin vets each talent profile.
3. Employers get **2 free hires** from sign-up. A hire = an application moved to `hired`. The 3rd and later hires need paid hire credit (MoMo, admin-confirmed, price in server config; until a price is configured, the employer is told to contact Levav).
4. Build all of Be found → Be matched → Be built, in that order (WP-0701, WP-0702, WP-0703).

## Scope
**Talent profile (own):** name, headline, about, province, town, role (taxonomy, optional), seniority, skills, languages, availability, expected monthly pay (ZMW, private to employers' view only as "from"), CV link, phone (private), experience rows, education rows, "open to employers" switch. Every experience/education row is **self-declared** in the data model. Rows are archived, never deleted.
**Vetting:** member submits when minimum complete (name, headline, province, phone, ≥3 skills, ≥1 experience or education). States: draft → pending → vetted | rejected (with note). Admin queue with audit log.
**Organisation verification:** admin queue to verify or reject organisations, audited.
**Talent search (verified employers only, server-enforced):** filters keyword, province, seniority, availability, languages, skills; only `vetted` + `open_to_employers`. Payload excludes phone, email and internal user ids.
**Contact by consent:** verified employer sends a request (message, optional own job). One pending request per organisation and talent. Talent accepts or declines. Phone and email reach the employer **only after acceptance**.
**Apply gate:** `jobs.submitApplication` requires a vetted profile. `jobs.getById` withholds external `applyUrl`/`applyEmail` from viewers who are not vetted talent (managers and admins still see them). Curated `sourceUrl` stays visible (PDR-0018 honesty).
**Hire allowance:** moving an application to `hired` consumes allowance (2 free + confirmed credits). Beyond it: `PRECONDITION_FAILED`. Credits bought by MoMo like Featured; admin confirms. One MoMo reference can be used once across Featured and hire credits.
**Security fix:** the old public `talent.list` / `talent.getById` returned whole rows to anyone. Removed and replaced.

## Acceptance criteria
1. Additive, reversible migration; explicit `levav_app` grants; no DELETE grant; rollback file.
2. Negative tests on the direct API path: anonymous, signed-in non-employer, unverified-organisation member and other-organisation member all get nothing from talent search and profile view; contact details never appear before acceptance; a talent cannot accept a request addressed to someone else.
3. Unvetted users cannot apply (server). External apply routes are withheld from non-vetted viewers (server payload).
4. The 3rd hire is refused without credit; a confirmed credit allows it; a reused MoMo reference is refused across both products.
5. Admin vetting and organisation verification are audited (`admin_audit_log`).
6. Copy from the dictionary (§20); self-declared labelling on experience/education; no WRI or score anywhere.
7. 390 px usable; loading, empty, error and permission states; axe sweep stays at the 12-item baseline.
8. `npm test`, `npm run typecheck`, `npm run build`, real-Postgres integration tests pass.
