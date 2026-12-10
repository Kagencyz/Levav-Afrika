# WRI foundation: implementation record (WP-0201…0203, WP-0301…0303, WP-0305)

Branch `feat/wri-foundation`. Decisions: PDR-0023 and PDR-0024.

## What exists
- **Evidence Graph:** `evidence_types`, `evidence_nodes`, `evidence_status_history`, and the `domain_events` outbox.
  - Nodes are append-only. Column grants allow the app role to change only `status`, `visibility` and `status_changed_at`.
  - The `evidence_nodes_guard` trigger rejects any change to recorded fields, and any status change outside the contract §6 lifecycle, for every role.
- **Pipeline:** `server/lib/evidence/pipeline.ts`. Every node is written by this single consumer.
  - **Per-person order:** events for one person are processed one at a time, in the order they were recorded, using an advisory lock plus an "older pending" check.
  - **Errors:** a permanent error (validation, a broken rule) is parked at once; anything else is retried up to 5 times.
  - **When it runs:** drained after the response via `waitUntil`, and by a daily protected sweep (`/api/internal/drain-events`, `CRON_SECRET`).
- **Engine:** `server/lib/wri/engine.ts`. A pure function implementing model `wri.model.v1`, which is provisional, with each value's rationale recorded in `model.ts`.
- **Snapshots:** `wri_snapshots`, insert-only. Each records the model version, the coefficient hash, rubric and instrument versions, the contributing node ids with their weights, and the exclusions.
- **Member surface:** `/wri`. Shows bands and counts only.

## Discontinuities and limits, recorded as required
1. **No backfill (WP-0202 decision 2).**
   - Profile claims become evidence only for changes made after this release. Items saved earlier have no node until they are next edited.
   - A backdated node would misstate when the claim was made.
2. **No snapshot backfill (WP-0303 decision 2).** A member's first snapshot is written on their next real trigger.
3. **Discard pre-release v1 snapshots.**
   - Model v1 changed before release (countScale 3 → 4, plus the recorded rationale).
   - Any `wri.model.v1` snapshot whose `coefficients_hash` differs from the pinned hash in `engine.test.ts` predates release, and must not exist in production.
   - None do: production has never had migration 0009.
4. **Dead letters.** Parked events stay in `domain_events` with `last_error`. Admins see the count in `wri.adminPipelineHealth`.
   - Proposed retention: keep parked events for 180 days, then archive their payload to cold storage. Not implemented; this needs the retention policy work (SEC-009).
5. **Audit store.** Evidence transitions are audited in `evidence_status_history`. A general audit store for protected-WRI views (SEC-005) does not exist yet, and becomes required before employers can see any WRI (Sprint 6).
6. **Sweep frequency.** On the Vercel Hobby plan, cron runs at most once a day. Most events drain within seconds through `waitUntil`; a failed transient event otherwise waits for the next request-triggered drain or the daily sweep.
7. **Observability.**
   - Structured logs: `evidence.pipeline.drained` (processed, failed, pending, parked, oldest pending age) and `wri.snapshot.created` (model version, measured count, internal estimate and confidence, for distribution monitoring only).
   - There is no metrics backend yet; the logs are the source.
8. **Before Levav 28 ships** (review finding 9):
   - The consumer must take eligible dimensions from the published scenario definition, not from the event.
   - Scenario instrument versions must be registered.
