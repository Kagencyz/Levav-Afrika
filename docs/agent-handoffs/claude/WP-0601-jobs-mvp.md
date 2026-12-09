# WP-0601 — Jobs MVP (real search, applications, employer posting, Featured revenue)

**Authority:** PDR-0018 · **Requirements:** JOB-001 (taxonomy mapping deferred; auditable pipeline done), JOB-003, MON-001, MON-004, COMP-003, LANG-005
**Implemented by:** Claude under PDR-0018 · **State:** READY_FOR_REVIEW (Claude may not accept its own work — Codex or the owner reviews)

## What it replaces
`Opportunities`, `JobDetail`, `JobApply`, `EmployerJobs` ran entirely on `MOCK_*` arrays and `localStorage`. All four now run on the `jobs` tRPC router; no jobs data touches `localStorage`.

## Scope delivered
- **Schema (`0007_jobs_mvp`)**: `jobs`, `job_applications`, `job_application_events` (append-only), `job_tracker`, `job_boosts`, `job_audit_log`. Service-path RLS only, `levav_app` grants with no DELETE, revoked from `anon`/`authenticated`. DB checks enforce: curated rows carry source name+URL; `levav` apply only on employer rows; salary shape; positive boost amounts; one MoMo reference per provider. Rollback in `db/rollbacks/0007_jobs_mvp.sql`.
- **Search** (public, no account wall): keyword, province, work mode, job type, experience, field, posted-within, monthly pay floor, pay-shown, apply-on-Levav, sort newest/highest pay, pagination. Expired (45-day lifetime) and past-closing listings are excluded server-side. Filters live in the URL, so searches can be shared.
- **Featured strip**: up to 3, labelled, on page 1 only; organic results keep the seeker's sort (PDR-0018 §4).
- **Job detail**: verified-employer badge, curated source disclosure, WhatsApp share, save, safety notice, Google for Jobs `JobPosting` JSON-LD for employer-hosted jobs.
- **Applications on Levav**: one per person per job, contact and profile snapshot, auditable status history, withdraw.
- **My jobs tracker**: saved/applied/interviewing/offer/closed, private notes, employer status shown, and it works for external jobs too.
- **Employer**: post/edit/close, no-fee attestation required, unverified organisations go to review (edits re-enter review), applicant pipeline, stats (views, apply clicks, applicants).
- **Featured payments**: MTN MoMo / Airtel Money with manual admin confirmation. Prices come from `JOBS_FEATURED_7_PRICE_ZMW` / `JOBS_FEATURED_30_PRICE_ZMW` (defaults K150 / K450, which are **provisional, owner to confirm**). Payee comes from `JOBS_MOMO_ACCOUNT_NAME` plus at least one of `JOBS_MOMO_MTN_NUMBER` / `JOBS_MOMO_AIRTEL_NUMBER`; Featured stays off until these are set. Confirmation stacks onto any remaining Featured time.
- **Admin jobs desk** (`/admin/jobs`): review queue, payment confirmation, curated vacancy entry, curated list with close.
- **Copy**: §18 of `COPY_DICTIONARY.md`, regenerated `en-ZM.ts`; new surfaces added to the drift guard.

## Evidence
- `scripts/jobs-db-test.sh`: applies migrations 0000–0007 to real Postgres 16, then runs 9 integration tests as `levav_app`, covering permissions (401/403/404 cross-org), review gating, filters, LIKE-wildcard escaping, expiry, duplicate applications, pipeline events, payment gating, reference reuse, Featured confirmation and DELETE denial. Added to CI with a Postgres service.
- `npm test`: 72 passed (9 integration tests skipped without a DB). `npm run typecheck`: passes; frontend baseline shrank 136 → 131. `npm run build`: passes.
- Playwright journey at 390 px against a local server: employer posts → requests Featured → admin confirms and curates → public search, filter, keyword → seeker applies → employer shortlists → seeker sees status. No console errors from jobs surfaces.

## Out of scope / follow-ups
JOB-002 evidence matching; WRI on applications; email/WhatsApp alerts; CV upload; payment gateway (PDR-0008); `next=` return after sign-in; route-level code splitting (bundle is 645 kB gzip); pre-existing `notification.*` 404 from `NotificationBell`.
