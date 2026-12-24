# Levav 28 MVP: Accountant and Stores Manager

Status: built as a reviewable slice on `feat/levav28-mvp-roles`. Practice mode only: nothing here writes evidence or changes WRI.
Owner: product (Levav). Reviewer for evidence and WRI changes: `levav-reviewer`.

## 1. Scope

One simulated working week for two standard roles: **Accountant** and **Stores Manager**. Each role has three levels. The simulation changes to match the level the person has confirmed.

**Amended by PDR-0039 (24 Dec 2026):** weeks are also written by AI for any person's own work, with rule-based scoring.

Out of scope for the MVP: the full 28-day journey, and any change to how WRI is calculated. WRI changes only through the existing controlled event pipeline (PDR-0001).

## 2. Level model

Levav must know a person's level before it sets a scenario. The level is an interpretation, so it is offered for confirmation and never silently applied (PDR-0016).

| Track | Level | Reports to | Directs | Scenario behaviour |
|---|---|---|---|---|
| Accountant | Staff accountant | Accounting manager, controller | None | Executes tasks, flags issues upward, takes review feedback |
| Accountant | Senior accountant | Accounting manager, controller | Staff accountants (may) | Reviews others' work, explains variances, handles the most complex reconciliation |
| Accountant | Accounting manager (head of accounts) | Controller or CFO | Senior and staff accountants | Assigns and reviews work, approves the close, reports to the owner or CFO. Never receives a manager's instruction from a fictional superior in the scenario. |
| Stores | Stores supervisor | Stores manager | Stores staff | Runs counts and receiving, reports discrepancies |
| Stores | Stores manager (head of stores) | Operations manager or owner | Stores supervisor and staff | Owns stock accuracy and the team. Decides on write-offs within a stated limit, escalates above it. |

**Rule.** The scenario speaks to the person in the role they hold. A department head is asked to decide, delegate and review. They are not told what to do by a subordinate, and the simulation does not treat them as a junior. Reporting lines in the scenario are set from the confirmed level, not from the title alone.

## 3. Standard job descriptions and KPIs

The duties below are drawn from common published role profiles. They are a baseline for the scenarios. They are not a claim about any named employer.

### Accountant (all levels)

Core duties found across accountant role profiles: reconciling bank statements, preparing and posting ledger entries, managing accounts payable and receivable, producing error-free reports, and supporting the month-end close. <!-- sources: Workable accountant and senior accountant job descriptions; Naukri; Indeed -->

KPIs used in the scenario:

- Month-end close completed by the agreed date.
- Bank and sub-ledger reconciliations completed and balanced, with each difference explained.
- Variance explanations written for material differences.
- Journal and posting error rate found on review.
- Supplier and customer balances matched to statements.

Senior and manager levels add: review turnaround for team work, accuracy of reports presented to management, and team deadline attainment. Manager level adds: approval of the close and assignment of work. <!-- sources: Workable senior accountant JD; Umbrex accounting manager and financial controller guides -->

### Stores manager (all levels)

Core duties found across store and stores role profiles: stock control, inventory accuracy, receiving and issuing, supervision of staff, and reporting on inventory KPIs such as stock accuracy and turnover. <!-- sources: Indeed store manager JD; Randstad stores role; Yoobic store operations -->

KPIs used in the scenario:

- Inventory accuracy: physical stock divided by system stock. Levav's target is 99.9%, set by the owner on 24 Dec 2026. It is Levav's own target, not an industry figure.
- Receiving accuracy: receipts checked for quantity, specification and documents.
- Cycle count compliance: planned counts completed on time.
- Stock availability for requests.
- Losses and write-offs against a set limit.

Manager level adds: staff supervision, cost control and reporting to the operations manager. <!-- sources: LinkedIn store and inventory KPI post (reference formulas only); SHRM stores supervisor -->

## 4. The simulated week

Five to eight scripted events, spread over five working days. Each event has a fixed set of correct and incorrect responses. Scoring is rule-based and does not depend on AI judgement.

**Accountant, example events**
1. Bank reconciliation: one unexplained difference of a known amount. The person must trace it.
2. Late supplier invoice that changes the month-end accrual. The person decides how to record it and why.
3. Month-end deadline moved forward by one day by the owner. The person re-plans the close.
4. A staff accountant's journal has an error. The person reviews it and gives feedback (manager and senior levels).
5. Owner asks for a variance explanation on a cost line. The person writes it and presents it.

**Stores manager, example events**
1. Count discrepancy on a fast-moving item. The person decides whether to recount and when to escalate.
2. A delivery arrives short. The person checks it against the delivery note and decides whether to accept it.
3. Expired stock found during a check. The person follows the write-off limit and escalates above it.
4. A stores staff member is absent on a receiving day. The person reallocates work (supervisor and manager levels).
5. An audit or owner request for the stock position. The person provides it from the records.

Each event is written in plain Zambian business English and uses ZMW amounts. Local tax and statutory points need review by a Zambian practitioner before launch.

## 5. Evidence and scoring

- Each decision creates an evidence node: what the person did, which event, which KPI it touched.
- Every node is recorded as **demonstrated in simulation**. It is never recorded as verified employment or self-declared experience.
- Practice attempts are separate from protected evidence attempts (L28-003). Practice never writes evidence. Protected attempts need the approved AI rater and the 15-assignment sufficiency rule (PDR-0023, PDR-0007), so they are not part of this slice.
- Levav 28 is the primary WRI source under PDR-0023. My earlier "practice first" recommendation conflicted with that approved decision, and I have withdrawn it.
- Any readiness change must trace to specific evidence nodes (CLAUDE.md invariant 11). A change nobody can account for is a defect.
- Social activity, course completion and simulation time never raise readiness (FEED-008, LEARN-002).
- Protected data stays server-side and is checked on the direct API path (SEC-004).

## 6. Build plan once approved

1. Level and role model in the database, with a confirmed-level step (PDR-0016).
2. Scenario scripts as versioned data, reviewed by the owner before use.
3. Simulation runner: one event at a time, each response scored by rule.
4. Evidence nodes and the practice label, through the controlled event pipeline.
5. Tests for each level, including a head-of-department path that never shows a superior's instruction.
6. `levav-reviewer` on evidence and WRI paths. `levav-qa` on screens.

## 7. Decisions needed from the owner

1. **Level confirmation.** Do we ask the person to confirm their level at the start, or infer it from the profile and let them change it? I recommend asking, because the rule in section 2 depends on it.
2. **Protected attempts.** Confirm the timing of the protected attempt: the AI rater is needed first (PDR-0023 §7), and the owner must decide when it is switched on.
3. **Inventory target.** Decided: 99.9% (owner, 24 Dec 2026).
4. **Scenario review.** Who signs off the scripted events for accuracy? I recommend a Zambian accountant and a stores manager reviewing their own role.
5. **Data handling.** Confirm that simulation records are stored on Supabase eu-west-1 pending the legal check already open.

## 8. What is built (this branch)

- `server/lib/levav28/model.ts`: five levels, track and head flags, the level-to-pack map, and a gate that refuses an unconfirmed level.
- `server/lib/levav28/scenario.ts`: the scenario schema, cross-field validation, the player view (no outcome, KPI or dimension), and practice scoring with no writes.
- `server/lib/levav28/packs.ts`: four packs, five events each. Accountant staff, accountant head, stores staff and stores head. Each event has a sound, a partial and an unsound option, with feedback that names behaviour and no outcome.
- `server/lib/levav28/levav28.test.ts`: 18 tests. They cover the level gate, every pack loading, the head rule (no superior instruction), the hidden-rubric rule on the player view, practice scoring, and refusal of bad packs.

Not built, deliberately: persistence, the API route, the UI, AI-rated attempts, and any link to the `levav28.attempt.completed` producer.
