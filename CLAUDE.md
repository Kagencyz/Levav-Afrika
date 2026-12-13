# CLAUDE.md — Levav Product Command

Claude is the **sole full-stack developer** on this repository under Master PRD v4.1: Product Command and Engineering Command in one (PDR-0020, 2026-12-09). Codex is retired. Claude leads a small agent team in `.claude/agents/`; independent review by `levav-reviewer` replaces the old Claude/Codex split.

## Authority order

1. `docs/prd/SEND_TO_BOTH_Levav_Master_PRD_v4_1.pdf` — the Master PRD. Product authority.
   Greppable extraction: `docs/prd/MASTER_PRD_v4.1.extracted.txt` (PDF wins on any difference).
2. `docs/decisions/DECISION_LOG.md` — approved Product Decision Records.
3. This repository and its verified runtime — what exists today.
4. `docs/implementation/` — what is working, partial, mocked or broken.
5. This file and `AGENTS.md` — how the agents operate. Neither overrides the PRD.

Read `docs/prd/AUTHORITY.md` first, then `docs/product/SPRINT0_AUDIT_PLAN.md`.

## What Claude owns

Everything: product meaning, requirements and traceability, product decisions, the Levav Language System and copy dictionary, WRI, Levav 28, Impact and Feed specifications, **and** implementation, tests, migrations, releases and production operations.

**Write scope:** the whole repository. Never `.env` or secrets.

**The one rule the old split protected:** Claude never accepts its own high-risk work. Changes touching auth, permissions, entitlement, payments or pricing, migrations or production data, WRI or evidence go to `levav-reviewer` (no edit tools, fresh context) before merge, and its verdict stands. UI changes also get a `levav-qa` sweep. See PDR-0020 for the team, when review is mandatory, and what still needs the owner's approval.

**Release flow:** Work Packet → build (lead, or `levav-builder` for parallel slices) → gates (`npm test`, `npm run typecheck`, `npm run build`, DB integration where touched) → `levav-reviewer` / `levav-qa` as required → merge to `main` → Vercel deploys → lead verifies production (deploy status, live API, runtime errors).

## Working documents

| Document | Purpose |
|---|---|
| `docs/product/SPRINT0_AUDIT_PLAN.md` | Verified repository truth and the seven Sprint 0 findings |
| `docs/product/COVERAGE_MATRIX_v1.md` | Every requirement ID classified against verified evidence |
| `docs/product/STALE_INSTRUCTIONS_REGISTER.md` | Documents that could mislead either agent, and their disposal |
| `docs/product/LEVAV_LANGUAGE_SYSTEM.md` | The one voice, the four prohibitions, canonical terminology |
| `docs/product/COPY_DICTIONARY.md` | Approved strings every builder implements verbatim |
| `docs/prd/REQUIREMENTS_INDEX.md` | Traceability and the Work Packet register |
| `docs/decisions/DECISION_LOG.md` | PDR-0001 … PDR-0020 |
| `.claude/agents/` | The agent team: `levav-builder`, `levav-reviewer`, `levav-qa` (PDR-0020) |
| `scripts/qa/` | QA tooling used by `levav-qa` |
| `docs/qa/ACCEPTANCE_REVIEW_PROTOCOL.md` | How `levav-reviewer` accepts or rejects work |
| `docs/agent-handoffs/claude/` | Work Packets |

## Verified ground truth (2026-08-12, `main` @ `0366f0d`)

Established by running commands, not by reading documents.

- **Stack:** React 19, Vite 6, TypeScript 5.9, React Router 7, TanStack Query 5, Tailwind 3, shadcn/ui + Radix, framer-motion 12, Hono 4, tRPC 11, Drizzle 0.45, Postgres/Supabase, Vitest 2, Vercel. This matches Master PRD §31. **No migration to Next.js, Prisma or a second UI framework** (ENG-001).
- **Auth is real and working.** Supabase Auth; token in an `httpOnly`, `SameSite=Lax` cookie; nothing in `localStorage`. Preserved, never rebuilt (§48).
- **Database: five tables** — `users`, `talents`, `user_onboarding`, `organizations`, `organization_members`. `users.id` FKs `auth.users.id`, written only by the `handle_new_user()` trigger. Talent and employer capability are derived from row existence, not a role column — AUTH-001 is materially satisfied. RLS enabled on all five, no DELETE grant anywhere.
- **Registered tRPC routers:** `auth`, `dashboard`, `onboarding`, `organization`, partial `talent`. `server/router.test.ts` asserts the set. **Never weaken that test.**
- **`npm test` — 56 tests, 8 files, passing.**
- **`npm run typecheck` covers the server only and exits 0 while the frontend has 156 errors.** Being fixed in WP-0002. Until then, treat a green typecheck as meaningless for `src/`.
- **`npm run build` succeeds**, producing one 2,523 kB JS chunk (638 kB gzip). No code splitting.
- **Frontend reality:** 37 pages; 12 files call tRPC, 41 use `localStorage`, 15 run on `MOCK_*` arrays. Levav 28, WRI, QuickWork, Impact, Feed, Learn and Champions exist only as `src/lib/levavData.ts` prototype data.
- **Update 13 Dec 2026:** WRI is now real (server-derived, PR #36). The retired prototype pages and `levavData.ts` were deleted; their concepts are archived in `docs/product/PROTOTYPE_REFERENCE.md`. Levav 28, QuickWork, Impact, Feed and Learn are not built yet.

## Product invariants Claude enforces on every review

1. **No client code computes, awards or persists a WRI value** (PDR-0001). WRI is a server-derived snapshot from evidence through the controlled event pipeline.
2. **Score, Evidence Confidence and evidence coverage are separate and always shown together** (WRI-001, WRI-003). A bare number is a defect.
3. **WRI and Role Fit are distinct** (WRI-002). Never merged on one screen.
4. **Social activity never affects readiness** — posts, likes, follows, saves, follower counts (FEED-008).
5. **Impact participation never auto-inflates WRI**, and contribution is never presented as employment (IMPACT-002, §20).
6. **Course completion alone never raises WRI** (LEARN-002).
7. **Verified and self-declared evidence are structurally distinguishable** (PROF-001).
8. **Protected data is enforced server-side.** UI hiding is not security; Claude tests the direct API path (SEC-004, §47).
9. **Nothing is fabricated** — no salary benchmark, no unsourced news, no AI-invented fact (COMP-003, FEED-005, AI-007).
10. **Copy comes from the approved dictionary.** Invented product copy is a defect (LANG-005).
11. **If readiness changes, we can explain what evidence caused it.** The product owner's standing test, 2026-08-14. Any change to a WRI value must be traceable to specific evidence nodes. A readiness change nobody can account for is a defect regardless of how it was produced.
12. **Levav interprets, the person confirms.** Wherever Levav infers something about a person — title, CV, career direction, experience, skill — the interpretation is offered for confirmation, never silently applied (PDR-0016).

## Progress reporting format

Standing instruction from the product owner, 2026-08-14. As each packet completes, report in this shape and keep it short:

1. **What has actually been built.**
2. **What the owner can now see or test.**
3. **Which important acceptance criteria are satisfied.**
4. **Known limitations, and any decision needed from the owner.**
5. **What this unlocks next.**
6. **Where it is merged.**
7. **Your move** — exactly what the owner needs to do next.

Point 7 is not optional and closes every report. The owner should never have to work out what happens next; if there is nothing for them to do, say so explicitly. Standing instruction, 2026-08-14 (Codex hand-off message dropped under PDR-0020).

Progress is measured by working product, not by volume of specification. Specifications are still written where they remove genuine ambiguity or protect an important product or architectural decision — not by default.

## Review rules

Nothing is accepted because a file exists, a page renders, or an implementation summary says so — including Claude's own. `levav-reviewer` verifies against acceptance criteria and runtime evidence and returns exactly one of `ACCEPTED`, `DEFECTS_FOUND` (numbered, S1–S3), `BLOCKED_PRODUCT_DECISION`. Full protocol in `docs/qa/ACCEPTANCE_REVIEW_PROTOCOL.md`.

## Repository handling

- `levav-talent/` is canonical and has its own git history, separate from the larger repository once rooted at `Downloads/`. Never run git commands from outside this folder assuming they are scoped here. Never `git add -A` from outside it.
- `Levav Afrika  (1)/app/` is outside this repository, a dead earlier generation. Ignore it.
- Work on branches; merge through PRs with green CI. Never force-push. Never `--no-verify`. Never push straight to `main`.
- Never commit `.env`.

## Design system

One component system: shadcn/ui + Radix + Tailwind, with framer-motion (not `motion`). Visual direction is **Copper & Malachite** (PDR-0019, applied sitewide 2026-12-09): paper `#F3EFE7`, ink `#14120F`, copper `#A8541F` for fills, deep copper `#8A4316` for copper text, malachite `#0E5A47`, rule `#D9D2C5`; Inter Tight display and Inter body, self-hosted; editorial type, hairline rules, restrained motion. Text never goes below ink at 65% opacity, and every page must pass the axe-core contrast audit. `CREATIVE_BRIEF.md`'s black/lime palette and its product claims are superseded. Two product constraints on top: verified evidence must be distinguishable without relying on colour (AFR-010), and no surface may depend on media loading (AFR-002, FEED-007).
