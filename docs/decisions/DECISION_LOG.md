# Product Decision Record Log

**Owner:** Claude (Product Command). Codex must not edit this file (Master PRD §41).

An approved PDR is authority level 2 — it amends the Master PRD. Anything not recorded here is not a decision; it is an assumption, and Codex must return `BLOCKED_PRODUCT_DECISION` rather than invent one (CODEX-006).

**States:** PROPOSED · APPROVED · REJECTED · SUPERSEDED · **ESCALATED** (needs a human owner per Master PRD §49).

| ID | Title | State | Date |
|---|---|---|---|
| PDR-0001 | WRI is server-derived from evidence only | APPROVED | 2026-08-12 |
| PDR-0002 | The ten PRD dimensions are canonical; the six-dimension prototype set is retired | APPROVED | 2026-08-12 |
| PDR-0003 | "Assignment" is the canonical QuickWork unit; "gig" is prohibited | APPROVED | 2026-08-12 |
| PDR-0004 | Levav 28 prototype content is retired, not migrated | APPROVED | 2026-08-12 |
| PDR-0005 | Frontend typecheck becomes a required gate with a bounded debt allowance | APPROVED | 2026-08-12 |
| PDR-0006 | Unreachable routers are deleted, not preserved | APPROVED | 2026-08-12 |
| PDR-0007 | Day 15 evidence-sufficiency threshold | APPROVED | 2026-08-14 |
| PDR-0008 | QuickWork payment model — provider-agnostic | APPROVED | 2026-08-14 |
| PDR-0009 | Unimplemented controls state their absence; retired local keys are cleared | APPROVED | 2026-08-12 |
| PDR-0010 | Nominated written work samples may become evidence; publishing never does | **PROPOSED** | 2026-08-12 |
| PDR-0011 | Sprint 1 ships without AI inference; the user declares, the system does not guess | APPROVED | 2026-08-12 |
| PDR-0012 | Absence of evidence is never a low score | APPROVED | 2026-08-12 |
| PDR-0013 | What is New editorial scope | APPROVED | 2026-08-12 |
| PDR-0014 | Four-axis onboarding model; capabilities are derived, never declared | APPROVED | 2026-08-12 |
| PDR-0015 | Impact evidence threshold — hours alone never count | APPROVED | 2026-08-14 |
| PDR-0016 | Understand the person; preserve their own words | APPROVED | 2026-08-14 |
| PDR-0017 | Claude may implement when Engineering capacity is unavailable, under review | APPROVED | 2026-08-15 |
| PDR-0018 | Jobs MVP ships now: Claude implements; employer posts free, Featured paid by mobile money; curated vacancies link out | APPROVED | 2026-12-09 |
| PDR-0019 | Copper & Malachite visual direction; jobs-first landing page | APPROVED | 2026-12-09 |
| PDR-0020 | Claude is the sole full-stack developer; Codex retired; agent team with independent review | APPROVED | 2026-12-09 |

---

## PDR-0001 — WRI is server-derived from evidence only

**State:** APPROVED · **Requirements:** WRI-001…005, EVD-001, EVENT-001, FEED-008, IMPACT-002, LEARN-002, §48

**Context.** `src/lib/levavData.ts` exports `awardWriPoints(key)`, called directly from UI actions, mutating a `localStorage` object. Rules include `feed-first-post` (+10 communication), `quickwork-applied` (+5 reliability) and `impact-volunteer` (+15 leadership).

**Decision.** No client code may compute, award or persist a WRI value. WRI exists only as a server-side snapshot derived from evidence records through the controlled event pipeline. The client renders what the server returns and nothing else.

Consequences, decided explicitly:

1. Existing `localStorage` WRI values are **discarded, not migrated**. They have no provenance and cannot be reconstructed as evidence. There is no legitimate way to carry them forward.
2. Until the Sprint 3 engine exists, WRI surfaces render `wri.confidence.none.*` — an honest empty state, not a zero and not a placeholder number.
3. This is not reversible by convenience. Reintroducing client-side scoring requires a superseding PDR.

**Rejected alternative.** Keeping the client engine "temporarily so the UI has something to show". A number with no evidence behind it is precisely the failure mode the Master PRD is built to prevent, and shipping one teaches users to trust it.

**Implemented by:** WP-0003.

## PDR-0002 — The ten PRD dimensions are canonical

**State:** APPROVED · **Requirements:** WRI-001, LANG-002

**Context.** The code uses six dimensions — `technical, communication, reliability, leadership, creativity, growth`. `technical` and `creativity` are not PRD constructs; six of the PRD's ten are absent.

**Decision.** The canonical set is the Master PRD §12.1 ten, with the display names fixed in `COPY_DICTIONARY.md` §3. The six-dimension set is retired with no mapping table — a partial mapping would imply the old values carry meaning into the new model. They do not.

**Note for Sprint 3.** Coefficients and scale remain **provisional and versioned** (WRI-004). This PDR fixes the *constructs*, not their weights. Weights are PDR-0007-adjacent and remain a §49 human decision.

## PDR-0003 — "Assignment" is the canonical QuickWork unit

**State:** APPROVED · **Requirements:** QW-003, LANG-002, §48

**Context.** `gig` appears 157 times against `QuickWork` 65. The domain type is `QuickWorkGig`.

**Decision.** The unit of QuickWork is an **assignment**. "Gig" is prohibited in user-facing copy, code identifiers, database column names, event names and analytics keys. Vocabulary that pervasive shapes the schema, and the Master PRD explicitly forbids a gig board.

**Application.** Not a rename sweep in Sprint 0 — the code is being replaced anyway. It binds on every QuickWork packet from Sprint 5, and immediately on all new code.

## PDR-0004 — Levav 28 prototype content is retired, not migrated

**State:** APPROVED · **Requirements:** L28-001…009

**Context.** `LEVAV28_DAYS` is a 33-day motivational programme (`CONFRONT` phases, daily quotes, reflection prompts). The PRD specifies a 28-day adaptive work simulation with personas, modalities and rubrics.

**Decision.** The existing content is retired. It is not a seed for Scenario Studio, not a fallback, and not a "lite mode". Scenario content is authored against the scenario schema in Sprint 4 under `specs/scenarios/`.

**Rejected alternative.** Wrapping the existing days as "development mode" content under L28-003. The development/assessment split is about *scored vs unscored evidence tasks*, not about keeping motivational content that no longer matches the product.

## PDR-0005 — Frontend typecheck becomes a required gate

**State:** APPROVED · **Requirements:** §47.1, ENG-003

**Context.** `npm run typecheck` covers only `tsconfig.server.json` and exits 0 while the frontend carries 156 errors. `npm run build` inherits the blind spot.

**Decision.** `typecheck` must cover both projects. Because 156 pre-existing errors cannot be fixed inside Sprint 0 without touching most of the frontend:

- `npm run typecheck` runs both configs and **reports** both.
- A committed baseline file records the known frontend errors. CI fails on any error **not** in the baseline, and on any packet that increases the count.
- The baseline shrinks as each surface is rebuilt. It is never increased. Removing the baseline mechanism entirely is the Sprint 10 target.

**Rejected alternatives.** (a) Leave the gate as-is — it lies. (b) Fix all 156 in Sprint 0 — that is a frontend rewrite disguised as housekeeping, and §48 forbids blind rewrites.

**Implemented by:** WP-0002.

## PDR-0006 — Unreachable routers are deleted

**State:** APPROVED · **Requirements:** ENG-005, SEC-004, §48

**Context.** Eight routers (`employer`, `job`, `application`, `message`, `notification`, `review`, `upload`, `wri`) are written, unregistered, guarded by `server/router.test.ts`, reference dropped tables, and carry known authorisation defects.

**Decision.** Delete them. They will be rebuilt against the Evidence Graph and entitlement model, and nothing in them survives that rebuild. The allowlist guard in `server/router.test.ts` is **kept** — it is a good control and continues to protect the registration surface.

**Why deletion rather than retention.** Code that looks 90% finished is an invitation. `employer.ts` reads `ctx.user.id` where the context provides `userId`; `upload.getPresignedUrl` has no authorisation check. Git history preserves them for reference.

## PDR-0009 — Unimplemented controls state their absence; retired local keys are cleared

**State:** APPROVED · **Requirements:** SEC-005, SEC-010, PRIV-001, LANG-003
**Raised by:** Codex `BLOCKED_PRODUCT_DECISION` on WP-0001 · **Applied in:** WP-0001 Amendment A1

**Context.** `src/lib/auditService.ts` writes an "audit log" to `localStorage` and feeds the Admin Audit Logs tab. Two verified facts: nothing in `src/` writes `localStorage['user']`, so the service's actor lookup returns `null` on every call and no entry has been written since the httpOnly-cookie migration; and the record shape hard-codes `ipAddress: 'client-side'`. The tab renders an empty log today, and would render fabricated provenance if it ever rendered anything.

**Decision, part 1 — unimplemented controls.** A security or compliance surface that exists in the interface but is not implemented must **state that it is not implemented**. It must never render an empty result set, a zero count, or a disabled control.

The reasoning generalises beyond audit: for a control that is supposed to observe things, an empty result and a control that is not running are visually identical, and the empty result is read as assurance. "No entries found" tells an administrator nothing happened. "Levav is not recording an audit trail" tells them the truth. This binds on every future surface where a control is scheduled but absent — access history, export logs, moderation queues, consent records.

**Decision, part 2 — retired local keys.** Personal data left in `localStorage` after its feature is removed must be actively cleared, not abandoned. `levav_audit_log` holds up to 500 records of `userId` and `userEmail`.

Orphaned personal data has no purpose, no retention rule, no lawful basis, and — because no server knows it exists — no way to satisfy a deletion or export request (SEC-010, PRIV-001). "Harmless" is not a category the privacy requirements recognise.

Cleanup is consolidated into **one** retired-key module shared with WP-0003's `wriScore` removal, with a documented removal condition. Two competing cleanup paths is how one of them silently stops running.

**Rejected alternative.** Removing the Audit Logs tab outright. It is the tidier change, but it deletes the only visible marker that SEC-005 is unmet, and an administrator who remembers the tab would reasonably assume audit had moved rather than never existed.
## PDR-0010 — Nominated written work samples may become evidence; publishing never does

**State:** PROPOSED · endorsed in principle by the product owner 2026-08-12 · **decided at Sprint 8**
**Requirements:** FEED-002, FEED-008, EVD-001, EVD-003, WRI-003, WRI-005, AI-002, AI-008, TRUST-001
**Relationship to PDR-0001:** complementary, not a reversal. PDR-0001 stands in full.

**Context.** WP-0003 removes `feed-first-post`, which awarded +10 communication for the existence of a user's first post. The product owner asked whether feed writing should be able to count for readiness at all, "especially if it's valid and helpful". The answer is yes — under the same rules as every other piece of evidence, and only for what the artefact actually demonstrates.

### The distinction this PDR turns on

**The act of publishing is not evidence. A piece of written work can be.**

`feed-first-post` measured the act: one post, once, +10, regardless of content. That is unfixable by tuning, because nothing about it is an observation of behaviour. What *is* observable is the writing itself — its clarity, structure, reasoning and audience awareness.

So the mechanism is not "posting raises your score". It is: **a member nominates a piece of their own professional writing for assessment, and the assessment is what produces evidence.** The feed is where the writing happens to live. Publishing frequency becomes irrelevant to readiness, which removes the volume incentive entirely.

### The trap in "helpful"

Helpfulness must never be inferred from engagement. Reactions, comments, saves, shares, follower counts and reach are **inadmissible as evidence inputs** — using them is FEED-008, restated. A post that many people liked is a popular post, and Levav does not measure popularity.

Helpfulness is assessed from the artefact, against a rubric: does the writing make a reader more able to do something, decide something or understand something, in a professional context. That is a property of the text, and it is assessable without counting anyone's approval.

### What a written sample can and cannot show

The decisive constraint. A post describing work is a **claim** about that work. The assessment can observe the writing; it cannot verify that the described events happened.

| Observable in the artefact | Not observable |
|---|---|
| Communication — clarity, structure, audience awareness | Reliability and execution |
| Critical thinking — where the writing reasons through a real problem, shows its assumptions and considers alternatives | Collaboration and teamwork |
| Professional discipline — where the writing demonstrates documentation quality or rigour | Initiative and ownership |
| | Leadership readiness · Adaptability · Problem solving · Contribution |

**Eligible dimensions are limited to Communication, Critical Thinking and Professional Discipline**, and only where the sample genuinely exercises them. Nothing else may be inferred from a self-authored text.

### Conditions, all of which must hold

1. **Nominated, not automatic.** The member explicitly submits a specific piece for assessment. Levav never harvests the feed.
2. **Bounded.** A small standing allowance — proposed three nominations per assessment window, exact figure a Sprint 8 decision. Volume produces no additional evidence.
3. **Rubric-assessed and versioned.** Behaviourally anchored rubric, structured AI output, recorded rubric and model version (WRI-005, AI-002, AI-003). Low-confidence assessment routes to human review, never to a silent score.
4. **Recorded as E0.** Self-authored, self-selected, produced under no controlled conditions and with unrestricted assistance. It is the weakest evidence tier and its provenance must say so.
5. **Capped, and never sufficient alone.** A nominated sample may contribute to a dimension but may never, by itself, lift that dimension above provisional confidence. E0 cannot substitute for E2 or E3 (WRI-003, EVD-003).
6. **Authorship risk is a signal only.** Suspected undisclosed AI authorship is a risk flag that may trigger a follow-up or a live task. It never produces a WRI penalty on its own (L28-008, AI-008).
7. **Engagement metrics are structurally excluded** from the assessment input, the evidence record and the confidence calculation.
8. **Independent endorsement is not a shortcut.** A qualified peer confirming a sample's substance may raise Evidence Confidence, subject to reviewer trust and reciprocal-endorsement detection (TRUST-001). It never converts E0 into verified work evidence.

### Why this is worth building

It gives the Feed a reason to exist inside the readiness system without corrupting it, and it gives members a route to demonstrate written reasoning that Levav 28 cannot fully cover — self-directed writing about problems the member chose, which is closer to how senior professionals actually demonstrate judgement. It is also the honest form of what `feed-first-post` was gesturing at.

### Why it is PROPOSED and not APPROVED

It cannot be implemented before the Evidence Graph (Sprint 2), the WRI engine (Sprint 3) and the rubric work (Sprint 4) exist. Approving it now would create a specification with no foundation to sit on, and the cap in condition 5 needs the real confidence model to be set meaningfully.

**Decision point:** Sprint 8, when the Feed is specified. Until then this PDR governs nothing and no packet may implement it. WP-0003 proceeds unchanged.

## PDR-0011 — Sprint 1 ships without AI inference

**State:** APPROVED · **Requirements:** ONB-001, ONB-002, AI-001, AI-002, AI-004, AI-008 · **Applies to:** WP-0101 … WP-0106

**Context.** ONB-001 says AI may infer profile structure but the user confirms authoritative use, and lists CV extraction as a capability. Sprint 1 is where onboarding and the profile are built, so the question arrives now. The repository has **no AI integration of any kind** — AI-001 through AI-008 are all BUILD. There is no provider abstraction, no structured-output validation, no prompt versioning, no evaluation set and no failure handling.

**Decision.** Sprint 1 ships no AI inference. No CV extraction, no career classification, no "we think you are a…". Career context is captured by the user selecting from a real taxonomy or entering their own words.

**Reasoning, in order of weight:**

1. **ONB-001's guardrail is satisfied more strongly by not guessing.** The requirement forbids silent classification and demands that inferences be visibly distinguishable from confirmed facts. A system where the user simply declares has no silent classification to guard against. Adding a model and then building the machinery to contain it is more work and more risk than asking a question.
2. **AI-002 and AI-007 are prerequisites, not refinements.** Critical AI functions must return validated structured outputs, and AI failure must not corrupt data or fabricate facts. Neither control exists. Shipping inference before them means shipping it without them.
3. **The taxonomy does the work people assume AI is for.** WP-0101's `resolveTitle` maps "Bursar" to candidate roles deterministically, and shows the candidates for confirmation. That is the actual product need, and it is testable, explainable and free.
4. **AFR-002.** A model call on every onboarding step is a poor fit for the network conditions Levav is built for.

**What this is not.** Not a decision against AI in Levav. The AI architecture (§28) stands and matters — scenario generation, persona behaviour, response evaluation and the Work Scoper all need it. This decision says the **first** AI capability Levav ships will not be one that quietly classifies a person's career, and that the provider abstraction and structured-output validation land before any of it.

**Revisit at:** Sprint 4, when Levav 28 requires an AI layer regardless. CV extraction is a good second capability once AI-001, AI-002, AI-005 and AI-007 exist — at which point it is genuinely useful, because it saves typing rather than making decisions.

## PDR-0012 — Absence of evidence is never a low score

**State:** APPROVED · **Requirements:** WRI-001, WRI-003, AFR-009, EMP-003, §48 · **Applies to:** Sprint 3 onward

**Context.** A dimension with no supporting evidence has to render as *something*. The default engineering answer is zero, or an empty progress bar, or a greyed number — all of which a reader interprets as "measured, and low".

**Decision.** An unmeasured dimension is **not measured**. Never zero, never an empty bar, never a greyed figure, never a position on a scale. The distinction between *we looked and found little* and *we have not looked* is carried through the data model, the API and the interface, and is never collapsed for layout convenience.

**Why this is a product decision and not a display detail.**

1. **It is the difference between a measurement system and a scoring game.** Zero asserts a fact Levav does not have.
2. **It is a fairness control.** Evidence volume correlates with access to prior opportunity. A person who has had fewer chances to demonstrate readiness has less evidence — a coverage fact, not a readiness fact. Rendering that as a low score converts prior disadvantage into a measured deficit, in a product built for a workforce where prior disadvantage is the norm. AFR-009 makes the same point about devices and networks; this is the general case.
3. **It protects the employer too.** An employer comparing candidates on a screen full of zeroes is being told something false. EMP-003 requires explainable appearance; "not measured" is explainable, zero is misleading.

**Consequences.** Overall WRI is computed only across measured dimensions, and always reports how many of the ten those are. A profile with two measured dimensions does not score 20% of a person. Employer-facing surfaces show coverage with the same prominence as the estimate. No sort or filter may rank an unmeasured dimension as though it were low.

**Rejected alternative.** Rendering zero with an explanatory tooltip. The number is read; the tooltip is not.

## PDR-0013 — What is New editorial scope

**State:** APPROVED · **Decided by:** product owner, 2026-08-12 · **Requirements:** FEED-005, COMP-003, AI-007, DATA-001…004, LANG-001/003 · **Specified in:** `FEED_AND_NETWORK_SPEC.md` §8

**Context.** FEED-005 permits a curated What is New layer but does not say what it covers. Open decision 6 in the Feed spec escalated it. The product owner set the scope: workforce, best practice, personal growth, AI news for organisations, HR and management conversations, and leadership — and asked that it be built into a place people go to daily.

**Decision.** Eleven sections, defined in the spec. Six from the product owner, four added on my recommendation, plus Levav's own updates.

The four added: **Africa business context** (labour law, compliance, payroll and regulatory change affecting employers), **sector spotlights** mapped to the WP-0101 career families, **opportunity notices** (scholarships, grants, bursaries, funded training), and **building an organisation** (practical SME operations).

**Why those four.** Sector spotlights and Africa business context are what no general professional network serves. A mining supervisor in Kitwe and an SME owner facing a payroll rule change have nowhere good to go, and serving them well is both the differentiator and consistent with what Levav is for. Opportunity notices are disproportionately valued in this market. Building an organisation serves the QuickWork client side, which otherwise has no editorial presence.

**The quality bar is the decision, not the category list.** Categories are easy to name and easy to fill badly. Every card must be specific, actionable or decision-relevant, sourced or grounded, and honest about uncertainty.

Two sections carry named hazards. **Professional growth** is where a workforce publication degenerates into aphorism — the Language System §2.2 prohibition on empty inspiration is binding, and a card that could be printed on a poster does not ship. **AI and technology** carries the opposite failure: hype, displacement prediction without evidence, and vendor material reprinted as insight.

**The long-term differentiator is deliberately deferred.** Once Sprint 9 delivers governed aggregate Workforce Intelligence, Levav can publish workforce insight from its own data that no other publisher holds. That is the real answer to "go-to place". It is gated on DATA-001…004 — aggregate only, cohort thresholds enforced, no individual record inferable — and publishing a Levav-derived statistic before those controls exist is prohibited. Getting that wrong once would cost the credibility the entire product rests on.

**Contributors (added 2026-08-12 on the product owner's direction).** Members, content partners, Champions and organisations may all publish into What is New. The governing distinction is that the Feed is unreviewed and What is New is editorial — **every contributed card is reviewed before it appears**, which is the only reason the surface can be a destination rather than another opinion stream.

Three rules make contribution safe rather than corrupting: the editorial standard applies identically to a member, a partner and Levav itself; commercial interest is declared on the card where the reader sees it, not in a policy page; and **money never buys a card** — a partnership buys consideration, never publication. Contributing affects no readiness value by any route.

**Still escalated (§49).** Scope and the contributor model are settled; **editorial ownership is not.** Who holds responsibility, which publishers Levav sources from, and what republication rights it has all need a named human owner before a single card ships. Curation is an editorial position with reputational and legal consequences, and no agent may assume it.

## PDR-0014 — Four-axis onboarding model; capabilities are derived, never declared

**State:** APPROVED · **Decided:** 2026-08-12 from product-owner direction · **Requirements:** AUTH-001/002/003, ONB-001/003, EMP-001/002, SEC-004, PRIV-001, §48
**Specified in:** `docs/product/ONBOARDING_AND_CAPABILITY_MODEL.md` · **Binds:** WP-0102 (amended), WP-0105, WP-0106

**Context.** The product owner listed ten kinds of person onboarding must distinguish — unemployed and seeking, employed but open, employed and seeking growth, wanting Levav 28, wanting community, wanting Learn/QuickWork/Impact, wanting to hire, wanting to post QuickWork, representing an organisation, and doing several at once — and asked explicitly that this not collapse into a single account-role enum.

**Decision.** Four independent axes.

**A · Employment situation** — what is true now, single-select, seven values. **B · Opportunity posture** — actively seeking, open, or not seeking. **C · Platform intentions** — multi-select, nine values. **D · Capabilities** — derived from rows, server-enforced, never declared.

Every one of the ten cases is a combination of A, B and C. None is a role. The distinction the owner drew between "employed but open" and "employed and seeking growth" is a **posture** difference, not a different kind of user — which is exactly why a role enum would have destroyed it.

**Why the axes must stay separate.** Collapsing them produces the failure AUTH-001 exists to prevent: a person who is both a talent and an employer needs two accounts, and their evidence fragments. Levav's shipped schema already gets this right — capability is a join, not a column — and this decision preserves that. Nothing here adds a role column to `users`.

**The safety rule inside it.** Opportunity posture is private, and `actively_seeking` is **never** disclosed to any employer at any tier until Sprint 6 delivers explicit member-controlled discoverability. People are dismissed for looking for work, and a member's own employer may hold an organisation account. This is a safety requirement, not a preference.

**Declaring grants nothing.** Selecting "hire" does not make someone an employer; it shows them the path to create or join an organisation. Capability arrives when the membership row exists and verification passes, enforced server-side.

**Nothing is hidden.** Modules a member cannot yet use are shown with the condition and the action that satisfies it, not removed. Hiding means members never learn what Levav does, and people with several capabilities become invisible to themselves. The `home.module.eligibility_shown` event then measures demand for capabilities not yet built.

**Vocabulary changes to the shipped enum.** `volunteering` and `changing_careers` are removed as situations — one is an activity, the other a direction. `returning_to_work` merges into `career_break`. `unemployed` becomes `not_working`, labelled "Not currently working": the state is recorded honestly, but the label describes a circumstance rather than assigning an identity. Migrated values are marked inferred and confirmed by the member before use (ONB-001).

## PDR-0007 — Day 15 evidence-sufficiency threshold

**State:** APPROVED by the product owner, 2026-08-14 · **Requirements:** L28-005 · **Implemented by:** Sprint 4

Day 15 opportunity expansion gates on evidence, never on the calendar. Provisional pilot thresholds, **all four required**:

1. At least **10** eligible evidence-producing observations.
2. Evidence across at least **5** relevant WRI dimensions.
3. At least **80%** completion of the required activities available through Day 15.
4. **No unresolved integrity issue** affecting the evidence relied upon.

**Every value is configurable and versioned. None is scientific truth.** They are a pilot starting point, and pilot data decides whether they are right (WRI-004).

**What meeting the threshold means, and does not.** It means Levav has enough evidence to responsibly begin opening additional relevant opportunities. It is **not** a declaration that the person is ready. Copy must not imply graduation, completion or a readiness verdict — `levav28.checkpoint.met` is the approved string. A user below the threshold receives targeted development tasks, never a dead end.

## PDR-0008 — QuickWork payment model, provider-agnostic

**State:** APPROVED by the product owner, 2026-08-14 · **Requirements:** QW-003, QW-008, API-004, API-006 · **Implemented by:** Sprint 5

**The load-bearing decision.** QuickWork is designed against a **payment provider adapter**, not against a provider. Adding, swapping or running multiple providers — by country, payment method, commercial terms or capability — must never require redesigning QuickWork. Zambia is the starting market and must not become an architectural limitation.

**Providers to evaluate for Zambia:** Flutterwave, TechPay, and one further credible local gateway. *(Superseded 13 Dec 2026 by PDR-0034: Lenco is the provider.)* Selection weighs the whole operating relationship, not API convenience: mobile money, cards, ZMW support, settlement periods, fees, payout, refunds, payment-protection capability, reliability, reconciliation, dispute handling, integration and support quality, regulatory standing, and ability to expand across African markets.

**Assignment lifecycle** — product states, independent of how any provider moves money:

`Draft → Pending Verification → Open → Matched → Funded → Payment Confirmed → Active → Submitted → Under Review → Completed → Paid/Released`, with `Disputed` and `Cancelled` as exception states.

This supersedes the shorter sequence in `COPY_DICTIONARY.md` §5. Sprint 5 adds `Funded`, `Payment Confirmed`, `Under Review` and `Paid/Released`, retiring `Client Review`. Claude issues revised copy with the Sprint 5 packets.

**Milestones are in scope.** A one-hour assignment and a three-month project must not carry the same commercial structure. Where appropriate a client funds and approves in stages.

**Client review period: 72 hours**, provisional and configurable. Within it the client may accept, request an allowed revision, or raise a dispute. Client inaction follows whatever protection process the selected provider legally supports.

### "Escrow" is prohibited unless it is legally true

Levav must not describe an arrangement as escrow or protected funds unless the payment partner legally and technically provides it. Calling a delayed transfer "escrow" claims a legal protection the user does not have — an unsupported claim under Language System §2.3, and a more consequential one than most, because people rely on it when deciding to do work before being paid.

**Levav should avoid becoming custodian of customer funds** where a licensed partner can hold them instead.

## PDR-0017 — Claude may implement when Engineering capacity is unavailable

**State:** APPROVED by the product owner, 2026-08-15 · **Amends:** Master PRD §41 · **Requirements:** §40.3, §42.3, CODEX-006

**Context.** Codex has exhausted its token budget twice. On the second occasion three fixes were blocked — two WP-0102 defects and the F-08 migration defect — with no capacity to apply them and no other implementer.

**Decision.** Claude may write production code **only** under all four conditions:

1. **Engineering capacity is genuinely unavailable.** Not "slow", not "busy".
2. **The change is narrowly scoped and already specified** — a defect Claude has already recorded, with the fix stated. Never new feature work, never a design decision made while implementing.
3. **Claude does not accept its own work.** Anything Claude writes returns `READY_FOR_REVIEW` and is reviewed by Codex before merge. Claude may never issue `ACCEPTED` on a packet it implemented.
4. **It is disclosed in the commit**, so history shows who wrote what.

**Why the third condition is the whole decision.** The dual-agent split exists because one agent owning both meaning and implementation reviews its own work, which is not review. Everything the arrangement has caught — the fabricated WRI on the landing page, eight unreachable routers, two divergent copy keys, and Claude's own wrong-artifact acceptance of WP-0002 — came from separation. That separation is suspended for authorship here, **not for acceptance.** Work Claude writes waits for Codex.

**Standing preference, unchanged.** Codex implements. This is a fallback for capacity outages, not a new normal, and it lapses the moment Engineering has budget.

## PDR-0015 — Impact evidence threshold: hours alone never count

**State:** APPROVED by the product owner, 2026-08-14 · **Requirements:** IMPACT-002, IMPACT-005, EVD-003 · **Implemented by:** Sprint 8

Resolves open decision 1 in `LEVAV_IMPACT_SPEC.md`.

**Provisional pilot threshold: 4 verified hours** before Impact evidence may materially contribute to WRI. Configurable; pilot data decides whether it is right.

**Four hours alone never raise readiness.** The threshold is necessary, not sufficient. Contribution evidence may inform WRI only where there is also meaningful evidence of what the person did — role, responsibilities, expected outputs, completion, organisation verification, demonstrated behaviours, and structured feedback where appropriate.

**Shorter contributions still exist.** A verified contribution below the threshold is recorded in the Evidence Graph, appears in the member's contribution history and on their profile if they permit it, and simply carries no eligible dimensions. Being recorded and affecting readiness remain different things.

**Not to be confused with the hours ceiling.** This is a floor for *evidence eligibility*. The maximum-hours control in `LEVAV_IMPACT_SPEC.md` §2, which prevents contribution becoming disguised employment, is a separate decision and remains open.

## PDR-0016 — Understand the person; preserve their own words

**State:** APPROVED by the product owner, 2026-08-14 · **Requirements:** ONB-001, ONB-002, PROF-001, AI-004 · **Applies:** product-wide

Originating in `resolveTitle` (WP-0101) and now a **standing principle across Levav**.

Levav must understand a person's professional capability without requiring them to rename themselves to fit its taxonomy. Someone who is a Bursar stays a Bursar; the system reasons over a canonical role while the person's own description is preserved verbatim and shown back to them unchanged.

Generalised: **wherever Levav interprets a person — a title, a CV, a career direction, an experience, a skill — the interpretation is offered for confirmation, never silently applied.** Levav may help a person understand themselves better. It may not define them without their agreement.

Binds on WP-0101, WP-0102, WP-0103, and every AI capability from Sprint 4 onward (AI-004).

## PDR-0018 — Jobs MVP ships now

**State:** APPROVED by the product owner, 2026-12-09 · **Amends:** PDR-0017 (scope only), Sprint 6 sequencing · **Requirements:** JOB-001 (partial), JOB-003, MON-001, MON-004, COMP-003, TRUST

**Context.** Every jobs surface (Opportunities, JobDetail, JobApply, EmployerJobs) ran on `MOCK_*` arrays and `localStorage`. No real person could find or post a real job. The owner wants Levav earning and placing people now, not after Sprints 3–5.

**Decisions.**

1. **Authorship.** Claude implements the Jobs MVP (WP-0601) as new feature work, explicitly outside PDR-0017's defect-only limit. PDR-0017 condition 3 still holds: Claude does not accept its own work. The PR waits for Codex or owner review.
2. **Supply.** Two sources, always labelled. *Employer posts*, from members of a registered organisation, and *curated vacancies*, which Levav staff add from public sources, always showing the source and linking to the original application route. Levav never presents a curated vacancy as its own.
3. **Revenue.** Posting is free. The paid product is **Featured** placement for a fixed period, paid by MTN MoMo or Airtel Money to a Levav merchant number. The employer submits the transaction reference and an admin confirms it before Featured starts. Prices and payee numbers are server configuration, never hard-coded in the client. A payment gateway replaces manual confirmation later under PDR-0008.
4. **Featured never reorders organic results** (MON-001 spirit). Featured jobs appear in a separate, labelled strip. The main list stays ordered by the seeker's chosen sort.
5. **Trust.** Employer posts from organisations that are not `verified` enter `pending_review`, and an admin approves them before they become public. Every listing expires (default 45 days) so stale vacancies disappear. Postings may not ask applicants for money, and the posting form states this.
6. **Freshness and honesty.** Salary is shown only when the employer or source states it. Levav never estimates salary (COMP-003).
7. **Out of scope:** evidence-based matching (JOB-002), WRI on applications, alerts by email or WhatsApp, CV upload, and the payment gateway.

## PDR-0019 — Copper & Malachite visual direction; jobs-first landing page

**State:** APPROVED by the product owner, 2026-12-09 · **Amends:** `CREATIVE_BRIEF.md` palette and homepage structure, CLAUDE.md "Design system" · **Requirements:** LANG-005, AFR-002, invariant 9

**Decisions.**

1. **Visual direction.** Editorial and type-led, inspired by Awwwards: oversized, tightly tracked display type (Inter Tight, self-hosted), mono index labels, hairline rules, pill buttons and restrained motion that respects reduced-motion settings. Palette: paper `#F3EFE7`, ink `#14120F`, copper `#A8541F`, malachite `#0E5A47`, rule `#D9D2C5`. Copper and malachite are chosen for Zambia. Every text pairing meets WCAG AA.
2. **Scope:** sitewide. On 2026-12-09 the owner extended this from the landing page, navbar and footer to every page. It was converted by `scripts/codemod-copper.py`: a context-aware rewrite of class lists, followed by a contrast pass driven by an axe-core audit of all 38 routes. That audit fell from 544 contrast violations to 12, and the 12 are intentionally faded locked or disabled items, which WCAG exempts.
3. **Landing leads with jobs,** the one module that works today, using live search and live counts. Levav 28, WRI, QuickWork and Impact are listed only under "In development".
4. **No marketing figures.** The previous hero statistics (2,500+ talents, 45+ countries, 98% completion, 150+ categories) had no source and are removed (invariant 9). Numbers on the landing page come only from live queries.
5. **Removed controls that did nothing** (PDR-0009): the footer newsletter form, which stored nothing, and the social icons, which had no destinations.
6. Delivered by Claude under the same authorship terms as PDR-0018: Claude does not accept its own work.
7. **Logo (2026-12-09; footer set to clean paper-white at the owner's choice, no metallic finish).** The official Levav Talent Afrika artwork, supplied by the owner in gold, cream, white and black, is traced to a single vector (`src/components/brand/LevavLogo.tsx`) and coloured through `currentColor`: ink on paper, paper on ink. Variants: `compact` (mark and Levav) under about 48 px tall, where the tagline cannot be read; `lockup` (adds TALENT AFRIKA) in the footer and other large uses; `mark` for icons. App and browser icons show the copper mark on paper. The owner confirmed copper over the gold artwork colour.
8. **Sheen and motion (2026-12-09).** Premium finish without AI-slop styling. *Removed:* two-colour copper-to-malachite gradient fills (39), gradient headline text, decorative blurred colour blobs (5), and 118 `backdrop-blur` effects that did nothing on paper but cost GPU on budget phones. *Added:* one copper material, only on pressable copper controls (lit from above, fine bevel, contact shadow, one light sweep on hover or focus; white text at or above 4.77:1 at every stop); a brushed-copper footer logo with one light pass on first view; liquid headline reveals (masked word rise, focus from soft blur) with one copper light pass on the hero and final call to action; staggered section entrances; Lenis inertial scrolling on pointer devices only; a CSS page entrance with no exit gating, per a8266d9. Everything is off under reduced motion.

## PDR-0020 — Claude is the sole full-stack developer; agent team replaces Codex

**State:** APPROVED by the product owner, 2026-12-09 · **Supersedes:** PDR-0017 and the Claude/Codex split in CLAUDE.md and AGENTS.md · **Requirements:** Master PRD §42.3, §47

**Decision.** Codex is retired. Claude (the lead, i.e. the main session) owns product and engineering end to end: specification, implementation, release and operations. The safeguard the split provided — whoever builds never accepts their own work — is kept through agents with separate context and separate tool rights.

**The team** (`.claude/agents/`):

| Agent | Does | Cannot |
|---|---|---|
| Lead (main session) | Plans packets, writes most code, owns copy and decisions, integrates, merges, deploys, reports to the owner | Accept its own high-risk work |
| `levav-builder` | Builds one scoped slice in its own worktree; returns READY_FOR_REVIEW with command evidence | Touch production, secrets or `main`; widen scope |
| `levav-reviewer` | Independent acceptance per the protocol; re-runs gates; attacks the direct API path | Edit code (no edit tools); accept S1/S2 |
| `levav-qa` | Browser QA: contrast sweep, journeys, 390/1440 px screenshots, reduced motion | Edit code; test against production accounts or payments |

**When review is mandatory before merge:** auth, permissions, entitlement, payments or pricing, migrations or production data, WRI or evidence, anything the owner cannot easily undo. For other changes (copy, styling, small UI) the lead may merge on green gates, with reviewer spot checks.

**Owner approval still required for:** destructive or data-altering production migrations, payment and pricing changes, deleting user data, and anything irreversible. Additive migrations rehearse on a production-shaped copy first.

**Cost discipline.** Agents start without context and cost more. The lead does small work directly and uses builders only for parallel or self-contained slices; reviewer and QA runs are scaled to risk.

**First assignment.** The post-release review owed on PRs #25–#31 (jobs MVP, landing, sitewide theme, logo, sheen and motion, footer) goes to `levav-reviewer` and `levav-qa`.

## PDR-0021 — Be found: vetted talent, verified employers, contact by consent, two free hires

**State:** APPROVED by the product owner, 2026-12-09 · **Work Packet:** WP-0701 · **Requirements:** Master PRD §47, SEC-004, PROF-001, AUTH-003, COMP-003

**Decision.** The owner's answers: talent visibility is *"Verified employers only"*; *"Jobs should be public but only the registered and vetted talents can apply, Free for two hires at sign up"*; scope *"build all"*.

1. **Who sees talent.** Talent profiles are visible only to members of a *verified* organisation and to Levav admins, and only when the profile is vetted and the person has chosen to be found. Search results never carry phone, email or user id. The old public `talent.list`/`talent.getById`, which returned whole rows to anyone, are removed.
2. **Who applies.** Jobs stay public. Only vetted talent may apply: `submitApplication` refuses anyone else on the server, and external apply links and emails are withheld from non-vetted viewers. A curated listing's public source link stays visible, because it is a public notice elsewhere.
3. **Hires.** Each organisation's first two hires (applications marked *hired*) are free. Further hires need hire credit bought via manual MTN/Airtel MoMo and confirmed by an admin, on the same pattern as Featured. The price is set in `JOBS_HIRE_CREDIT_PRICE_ZMW`. Until it is set, credit is not on sale and employers are told to contact Levav. **No price is decided here; the owner sets it.** A MoMo transaction reference can be claimed once across every Levav product.
4. **Contact by consent.** An employer requests contact with a message. The person accepts or declines. Phone and email leave the server only after they accept, or once the person has applied to that employer's job, since applying already shares them.
5. **Vetting** means Levav checked that the profile belongs to a real, complete person. It does not verify skills or employers: experience and education stay labelled *self-declared* (PROF-001). Changing the name or phone on a vetted profile sends it back for vetting.
6. **Admin.** Vetting, organisation verification and hire-credit confirmation are admin actions, recorded in `admin_audit_log` (or `job_audit_log` for payments). The application role has no DELETE on any of the new tables.

## PDR-0022 — CV and cover letters: free basics, paid extras, no AI in v1

**State:** APPROVED by the product owner, 2026-12-09 · **Work Packet:** WP-0704

The owner chose *"Start without AI, add next"* and *"Free basic, paid extras"*.

1. **Free for every member:**
   - a CV generated from their Levav profile, in two templates, saved as PDF by the browser;
   - a cover-letter draft built from their profile and a job, which they edit;
   - a checklist of gaps.
2. **Paid extras arrive with the payment gateway (Lenco, per PDR-0034; Techpay at the time):** tailored copies per job, saved versions, more templates, AI assistance. They are not shown as locked features before they can be bought.
3. **No score.** CV quality is a checklist, never a number, so it cannot be confused with WRI.
4. **Drafts state only what the person declared.** AI, when added, must follow AI-004 and AI-007: every change is shown and accepted by the person.
## PDR-0023 — WRI launch shape: Levav 28 first, bands, member-only, reviews capped

**State:** APPROVED by the product owner, 2026-12-10 · **Requirements:** WRI-001…005, WRI-GOV-001, L28-001…009, EVD-001…004, LEARN-002 · **Builds on:** PDR-0001, PDR-0002, PDR-0007, PDR-0012

The owner's direction (2026-12-10):
- "the key really is Levav 28, simulations";
- reviews and recommendations from employers and colleagues are "only like 5–10%";
- "at least somebody should spend about 15 days or 15 assignments … according to people's pace";
- "the CV can show what somebody has done, but the WRI should be able to show what somebody can do";
- "only the person can see it. Employers get it later behind access rules and payment";
- the owner asked Claude to make the display decision.

1. **Evidence sources, provisional weights.**
   - Levav 28 (E2) is the primary source.
   - Peer and employer recommendations together may contribute at most **10%** of any dimension's weight in the provisional coefficient set.
   - E3 and E4 (verified work, outcomes) enter as their producers ship.
   - All weights are versioned and labelled provisional (WRI-004). Pilot data and the governance group (§12.4) may revise them, including the recommendation cap.
2. **Display: bands on the BARS scale, never a number.**
   - The internal estimate is continuous on the BARS 1–5 scale.
   - People see one of four bands: **Developing** (below 2.5), **Competent** (2.5 to below 3.5), **Strong** (3.5 to below 4.5) and **Outstanding** (4.5 and above). The cut points are configurable and provisional.
   - A band is always shown with confidence and coverage (`wri.summary`). Unmeasured dimensions say *not measured* (PDR-0012).
   - Internal values are never exposed to users or employers (SEC-011).
   - This supersedes the `{score}` placeholder in `wri.summary`, which becomes `{band}`.
3. **Baseline.**
   - Levav 28's baseline readiness report is available after the evidence-sufficiency checkpoint (PDR-0007): 15 assignments, taken at the person's own pace, with no calendar gating.
   - Assignments 16–28 deepen the evidence afterwards.
4. **Mindset is evidenced by behaviour.**
   - Initiative, contribution and service, adaptability and resilience are measured from what people do in tasks, for example designing an impact project or recovering from a mistake. They are never measured from self-report questions.
   - WRI remains not a personality test (`wri.disclaimer`).
5. **Visibility.**
   - The person alone sees their WRI in this release.
   - The person may create a revocable, expiring share link to their WRI page.
   - Verified-employer access comes later, behind entitlement, payment and audit (Sprint 6 rules, API-003, SEC-005).
6. **Learning videos.** A free video library is in scope. Watching never raises WRI (LEARN-002). The Levav 28 report may recommend videos for a person's gaps.
7. **AI.**
   - Levav 28 tailoring and rating require an AI provider, recommended to be the Claude API. It is added through a provider adapter with validated structured outputs (AI-001, AI-002, AI-007) and BARS-anchored ratings that cite the observed behaviour.
   - Low-confidence ratings go to human review.
   - No penalty is ever based on an AI detector.
   - Until a key is configured, Levav 28 assessment does not run.

## PDR-0024 — WRI model configuration lives in reviewed, versioned code

**State:** APPROVED (lead decision under PDR-0020), 2026-12-10 · **Supersedes:** WP-0301 in-scope items 1, 4 and 5 as written · **Requirements:** WRI-004, WRI-GOV-001, §48, §49

**Context.** WP-0301 asked for:
- dimensions and coefficient sets as database reference data;
- database-enforced immutability;
- a privileged, audited activation action.

The WRI foundation instead keeps the model in `server/lib/wri/model.ts` as frozen, versioned constants. The independent review (2026-12-10) rightly required this deviation to be decided, not assumed.

**Decision.** The coefficient sets, the dimension list (`wri.dimensions.v1`) and the rubric registry (`bars.v1`) live in code.

**Why this is the stronger control for Levav now:**
1. **Governed change is the requirement** (WRI-GOV-001).
   - In code, every change to a weight is a pull request: reviewed, tested against the fixture suite, recorded in git history and released through the deploy log.
   - A database-editable coefficient can be changed by anyone holding admin access, with nothing but an audit row to show for it. That is the "weight written somewhere and never revisited" failure WP-0301 exists to prevent, moved to a different place.
2. **Immutability is enforced and testable.**
   - A published version is frozen, and its coefficient hash is pinned by a test. Changing any value without a new version key fails the build.
   - Every snapshot stores the version and the hash, so a snapshot can always be matched to the exact coefficients that produced it.
3. **Exactly one active set.** `ACTIVE_WRI_MODEL` selects it server-side. Activating a new version is a reviewed code change and a deploy, which is both privileged and audited.
4. **Provisional status and rationale are data in the model object.** `provisional: true` and a per-value `rationale`. Nothing is marked validated.

**What would reopen this:** a governance group (§12.4) that needs to trial coefficient sets without deploys. At that point, add a database registry that *reads* the code-published versions, rather than replacing them.

## PDR-0025 — The front end shows only what the back end does

**State:** APPROVED (owner instruction, 2026-12-10 18:09; lead decision under PDR-0020) · **Requirements:** COMP-003, FEED-005, LANG-005, invariant 9

**Context.** The owner asked that whatever is built in the back end shows in the front end, with no "still building" or "in development" anywhere. An audit found the opposite in places: the landing page listed unbuilt modules as "In development"; navigation, footer and the mobile bar linked to prototype pages running on sample data (Feed, QuickWork, Learn, Impact, Levav 28, Messages, Settings, Admin and others); the dashboard said "Jobs system coming next" while the jobs system was live; the notification bell showed sample notifications such as "Application shortlisted"; the Employers page listed real companies (BongoHive, Flutterwave, Andela and others) as verified employers on Levav and promised WRI scores, AI matching and a 1–2 day verification; the About page carried an invented leadership team, founding year and reach figures; the Contact form only pretended to send and listed offices and a Nigerian phone number Levav does not have.

**Decision.**
1. Every public link and label goes to a working page. Prototype routes are retired to redirects (`src/lib/retiredRoutes.ts`); their page files stay in the repository until each surface is built on real data and reviewed.
2. No surface says something is coming, being built or in development. A test enforces this over the approved copy and the live surfaces, and blocks links to retired routes.
3. The dashboard is rebuilt on `dashboard.summary`, which now returns the member's own counts: applications (total and in progress), tracked jobs, pending contact requests, vetting status and organisation verification. No completeness percentage.
4. Employers, About and Contact state only what Levav does today. Contact shows an email address only when `VITE_CONTACT_EMAIL` is configured.
5. The notification bell is removed until notifications have a back end.

**Owner inputs still needed:** a real contact email; the founder story and team for About, if wanted; photographs of people (owner to supply).

## PDR-0026 — AI through one adapter; first feature reads a CV into the profile

**State:** APPROVED (owner, 2026-12-10: "let's build that"; provider Kimi) · **Requirements:** AI-001…AI-007, PROF-001, PDR-0016, SEC-004

**Decision.**
1. **One adapter.** Every AI call goes through `server/lib/ai/kimi.ts`. Kimi's API is OpenAI-compatible, so the adapter is plain fetch and can point at another provider by configuration. The client never calls a model.
2. **Nothing unvalidated.** `chatJson` validates every reply against a zod schema, allows one repair turn, then fails. A failed read shows an error and the member fills the profile by hand.
3. **Contact details never leave Levav.** Emails, Zambian and international phone numbers (a bare nine digits only after a phone cue such as "Phone" or "Cell") and NRC numbers are removed before any text is sent, both in the route and in the adapter; years, amounts and staff numbers are kept. The member is told the text is read by an AI service outside Zambia. Names, addresses and dates of birth are still sent; the owner decides whether further redaction is needed (Data Protection Act). The uploaded file is never stored or forwarded; text is extracted on Levav's server.
4. **Levav interprets, the person confirms.** The CV reader returns a draft. It fills only empty fields in the profile form and lists experience and education entries; each reaches the profile only when the member opens it, checks it and saves it through the existing `talent.save*` procedures, so it is recorded as self-declared evidence like any other entry.
5. **Cost control and audit.** `ai_usage` (migration 0011) holds no prompt or reply. Each use first writes a `started` row under a per-member advisory lock, before any work, so parallel requests cannot overrun the limit and a failed or timed-out read still counts. An outcome row then records the tokens and estimated cost of every provider call the use made, including failed ones. Five CV reads per member per rolling day. Append-only for the app role; revoked from anon and authenticated.
   **Abuse limits.** Files up to 2 MB; Word files are read by our own minimal reader: only word/document.xml is inflated, and zlib stops at 8 MB whatever the zip declares; PDFs are read for at most 15 pages; each AI call times out at 25 s inside a 60 s function. Residual risk: pdf.js has no inflate cap for a crafted PDF stream; the daily read limit bounds it per account.
6. **Shown only when switched on.** The CV reader appears on the profile page only when `KIMI_API_KEY` is configured (PDR-0025).

**Owner inputs:** a Kimi API key in Vercel (`KIMI_API_KEY`; `KIMI_BASE_URL` only for keys from platform.moonshot.cn).

**Amendment, 12 Dec 2026 — model.** Kimi's K2 series closed to newly registered accounts on 31 October 2026 and retires at the end of December 2026, so the default model is `kimi-k3` (list price $3 / $15 per million input/output tokens; reasoning tokens bill as output). K3 has fixed sampling and always-on reasoning: the adapter sends `reasoning_effort: low` and `max_completion_tokens`, omits temperature and `response_format`, and extracts the JSON object from the reply before validating it. A repair turn runs only if it still fits the 50 s budget inside the 60 s function. Expected cost is a few US cents per CV read, to be confirmed from `ai_usage` on the first real reads. `KIMI_MODEL` overrides the default.

## PDR-0027 — Admin desk overview, and the first super admin

**State:** APPROVED (owner, 12 Dec 2026) · **Requirements:** SEC-004, invariant 9

1. The owner's account (ezramchinzi@gmail.com) was given `access_level = 'admin'` on production at the owner's request, 12 Dec 2026. Admin status is read from the sign-in token, so it takes effect at the next sign-in.
2. The admin desk opens on an **Overview** tab: live counts of accounts, talent by vetting status, employers by verification status, open and waiting jobs, applications, contact requests, and CV reads and AI spend from `ai_usage`. One read-only query (`admin.overview`), admin-only; every figure is a count of real rows. Each queue with work waiting links to its tab.
3. Vetting stays a human decision at launch. The existing Vetted badge is the "verified talent" mark; automatic flagging of profiles that meet every requirement comes with readiness evidence.

## PDR-0028 — Job scout: Levav reads real vacancy pages; an admin approves every listing

**State:** APPROVED (owner, 12 Dec 2026: "Jobs supply first"; sources: public job boards, company career pages, government and NGO notices) · **Requirements:** JOB-001, COMP-003, AI-001…AI-007, invariant 9, SEC-004

**Context.** Production had no open jobs, so "Your matches" would be empty for everyone. The owner chose job supply first. Kimi's built-in web search is marked by Moonshot as not recommended for production on K3, and a search-led scout would invite invented vacancies.

**Decision.**
1. **Sources the admin controls.** `job_sources` (migration 0012) lists the listing pages Levav reads: job boards, employer career pages, government and NGO notices. Admins add, pause and resume sources. Nothing is crawled beyond a source's listing page and the advert pages an admin chooses to read.
2. **Every vacancy comes from a fetched page.** "Check for new vacancies" fetches the listing page, extracts its links and asks Kimi which are individual adverts. Links already listed on Levav are hidden. "Read advert" fetches one page, or one link the admin pastes, and asks Kimi for job drafts (up to ten per page, for notices listing several posts). Kimi never searches the web.
3. **Nothing invented reaches a draft.** The server checks each draft against the page text. A salary is kept only if each figure is written on the page as Kwacha ("K12,500", "ZMW", "kwacha"), not beside another currency, and the page states the pay period; the period comes from the page, never the AI (COMP-003). A closing date is kept only if the page writes it. An application email only if it appears verbatim. An application link only if it is a real link on the page (an `<a href>` or a whole address in the text), otherwise the advert page itself. A closing date that has passed marks the draft closed. An employer name not found on the page is flagged. The description is a short summary in Levav's words with a link to the full advert; adverts are not copied.
4. **An admin approves every listing.** A draft opens in the existing curated job form for the admin to check and edit. It goes live only through `jobs.adminCreateCurated`, which records the source name and link and writes the audit log. Nothing is published automatically.
5. **Safe fetching.** Only http(s); hosts that resolve to private, loopback or link-local addresses are refused (checked inside the socket's DNS lookup), and redirects are re-checked (at most three). A 12 s wall-clock deadline covers the whole exchange, body included; 3 MB cap, decompressed size included; HTML, plain text or PDF only. Pages are parsed in one linear pass, so a hostile page cannot stall the function. Levav identifies itself in the User-Agent.
6. **Cost control.** Each check or read writes an `ai_usage` row (feature `job_check` or `job_read`) under the admin's advisory lock before any work: at most 40 checks and 80 reads per admin per rolling day, counted separately. Outcome rows record tokens and estimated cost.

**Amendment, 12 Dec 2026 — the scout never fills in pay.** Four review rounds showed that reading a salary from free advert text by rules is not reliable: a figure's period, currency and meaning (salary, allowance, fee, reference) depend on wording that keeps finding new forms, and a wrong pay figure is a COMP-003 breach. Drafts therefore always leave salary empty. When the AI reports that the advert mentions pay, or the page has a pay word followed by a Kwacha figure, the draft asks the admin to check the advert and add the salary by hand. A missing salary is safe; a wrong one is not.

**Out of scope (later).** Scheduled automatic checks; robots.txt-aware crawling of more than one page per source; matching (next).

**Owner note.** Some job boards' terms restrict copying. Levav stores a short summary and sends applicants to the original advert. Employer, government and NGO pages are the safest sources.

## PDR-0029 — Listings close themselves when the original advert is gone

**State:** APPROVED (owner, 12 Dec 2026: "Go ahead", freshness check before matches) · **Requirements:** invariant 9, JOB-001, the landing promise "every listing is still open"

**Decision.** Only firm signals close a listing. When in doubt, it stays open.
1. **Daily check.** A Vercel cron (`/api/internal/check-listings`, 04:41 UTC, CRON_SECRET bearer, disabled when the secret is not set) checks the original advert behind each open curated listing. Each run takes at most 25 listings, the ones attempted longest ago first, within a 45 s budget. No AI, no cost.
2. **When a listing closes.**
   - Its closing date has passed. `closes_at` is the end of the closing day (the job form sends 23:59:59 local time), so auto-close uses the same `closes_at <= now` rule as the public board and the apply check.
   - The advert page answers 404 or 410 on two checks in a row, at least 20 hours apart. The guard sits inside the closing UPDATE, so a cron delivered twice or two runs at once cannot close early or twice.
3. **What never closes a listing.**
   - The advert's wording. Phrases such as "not open to non-Zambians" made text rules unsafe, so wording is not read at all.
   - A slow, unreachable or refusing site. That is "could not reach", shown as such to the admin, and it resets the strike count.
4. **Audit.** Each automatic close writes `job.auto_close` to `job_audit_log` with the reason, and with no human actor. Migration 0013 allows a null `actor_user_id` for that action only, enforced by a check. The admin desk shows, for each curated listing, when the advert was last reached, that it could not be reached, or why the listing closed.
5. **Employer listings are not touched.** Employers close their own.
6. **Reopening.** There is no reopen action yet, so this design deliberately prefers missing a close over making a wrong one. An admin can still close by hand.

## PDR-0030 — The automatic morning scout: feeds, site rules and a review queue

**State:** APPROVED (owner, 13 Dec 2026: "technology needs to be much smarter, that people don't do a lot of manual work"; "Should we build an RSS feeds?" → yes; "everything else that you have said, I'm going to go with you") · **Requirements:** JOB-001, COMP-003, AI-001…AI-007, invariant 9

**Decision.**
1. **Feeds as sources.** A source is read as an HTML page or as an RSS/Atom feed (`job_sources.listing_type`). A feed whose every item is one advert (`jobs_only`, e.g. a WP Job Manager job feed) needs no AI to pick adverts. A mixed feed (news plus vacancies) or a page still asks the AI to pick, from the links on the page only. First feeds, both checked by hand: Job Search Zambia's job feed, and ZAQA's site feed.
2. **Site rules.** The scout obeys each site's robots.txt, as search engines do. Rules naming it (`LevavJobScout`) win over `*`, and the longest match wins. A missing robots.txt allows everything. A site error or timeout means "not this run". Disallowed adverts are never queued or read.
3. **Morning run.** Twelve daily Vercel cron slots (02:07–05:49 UTC; each fires within its hour on Hobby) call `/api/internal/morning-scout`, which needs the CRON_SECRET bearer. Each slot does one bounded step inside 60 s:
   - if adverts are queued, read up to 3 of them into drafts;
   - otherwise, discover new adverts from sources not checked in 20 hours, at most 15 per source.
   Slot order does not matter. Rows are claimed atomically, so slots never read the same advert twice. A failed read is retried up to 3 times. Limit and outage errors give the attempt back and stop the slot.
4. **Review queue.** Drafts wait in `job_drafts` (queued → pending → published or skipped, or failed with a reason). Admins see "Waiting for you" on Find jobs, check each draft in the prefilled curated form and publish it, or Skip it. Publishing through `jobs.adminCreateCurated` marks a single-post draft done. A page with several posts stays until the admin skips it. Skipped and published adverts are never found again. **Nothing is published automatically.**
5. **Cost.** The automatic run uses its own daily pool: 40 checks and 80 reads, recorded in `ai_usage` with no member, allowed for scout features only by a check constraint. "Run the scout now" runs one slot on that pool.
6. **Unchanged.** Every PDR-0028 safeguard still applies: safe fetching, redaction, server-chosen apply email, no pay figures, and an admin publishes.
7. **Amended after review (13 Dec 2026, levav-reviewer DEFECTS_FOUND on `5d73872`).**
   - **Site errors:** a 5xx, 408, 429, timeout or unreachable robots.txt is "not this run". The advert stays queued and is retried, up to 3 tries. A missing page, wrong type or disallowed path fails at once.
   - **Robots:** robots.txt is checked on every redirect target too. User-agent lines match on the product token (`LevavJobScout/1.0` counts). Percent-encoding is normalised, and a 429 on robots.txt is "not this run".
   - **Feeds:** a `<guid>` is used as a link only if it is a full http(s) permalink. An empty link is dropped.
   - **One source per slot:** a slot claims its source with one atomic UPDATE before spending, so overlapping slots pay once. The claim counts as "checked 18 hours ago", so a slot that is stopped is retried in about two hours. Levav's own limit or the AI switch gives the source its turn back. The automatic run uses tighter time limits (page 8 s, AI 32 s), so a step fits in 60 s.
   - **Publishing:** one open listing per post per advert, enforced on the server under a lock (`ALREADY_PUBLISHED`). A post published from the queue is recorded by its job id (`job_drafts.published_job_ids`), so editing its title before publishing still counts. Listings made outside the queue are matched by title. A queued draft becomes published when all of its posts are live. Skip records `published` if any post went live.
   - **Queue:** an admin's Skip always wins over a running slot. Rows abandoned by stopped slots are retired as failed. Waiting adverts are listed and can be skipped. Counts are exact. A run that stops on the limit or the AI switch shows that error rather than "Done".

## PDR-0031 — Your matches: explainable, profile-based job matching

**State:** APPROVED (owner, 13 Dec 2026: "Let's go", after the agreed order scout → Your matches → QuickWork → Levav 28) · **Requirements:** JOB-001, JOB-002 (partly), WRI-002, EMP-003 (applied to members), FEED-008, PDR-0016, invariants 3, 4, 7, 9 and 12

**Context.** Real supply now arrives every morning (PDR-0030). Members need to see which open jobs fit them, and why, without a black box.

**Decision.**
1. **Inputs.** Only what the member entered and confirmed: their role (and its career family), skills, experience titles, level and province. On the job side: its role (or the role its title names), its category, skills, level, place and work mode. WRI, Evidence Confidence, social activity and protected characteristics are never inputs (WRI-002, FEED-008).
2. **A match needs a real connection.** That means a shared role, a shared career field, past experience in the job's role, or at least one skill the job asks for. Place and level alone never make a match. They only order the list and add notes.
3. **Reasons, not a score.** Every match lists "Why it fits" (role, field, experience, skills, level, place or remote) and "Worth knowing" (skills it asks for that are not on the profile, a level two or more steps away, a different place). The ranking weight is internal and never sent to the browser. There is no percentage or fit score anywhere.
4. **Interpreting the job, never the member.** The job's role comes from its own role field, or else the longest role name or alias its title contains as whole words. A category with no clear career family maps to none rather than a guess. The member's role, skills and experience are used exactly as they entered them (PDR-0016). A member's experience title counts as a role only when it is exactly a role name or alias ("Accountant"). Part of a title is never read as a role, so "Assistant to the Accountant" stays as written. Blank skills count as none.
5. **Where.** A "Your matches" page at `/matches` (signed in), shown closest first, up to 30. There is a panel with the top three on the dashboard, and a link in the workspace tools. It has clear states for no profile, a profile with nothing to match on, and no matches.
6. **Cost.** No AI and no paid service: matching runs in the server on each request over at most the 500 newest open listings.

**Out of scope (later).**
- Using verified evidence (QuickWork, Levav 28) to strengthen skill reasons (JOB-002 in full).
- Synonym matching of skills.
- Match alerts by email or WhatsApp.
- Saved preferences such as work mode and pay.
- Employer-side candidate matching.

## PDR-0032: The Levav Pledge

**State:** APPROVED (owner, 13 Dec 2026: the pledge is required for everyone who signs up, and the wording was approved: "I think it's fine")
**Requirements:** LANG-005 (copy from the dictionary), invariants 4, 9 and 10

**Context.** The owner wants every member to commit to critical thinking, being a solution, working hard and building Zambia and Africa. Levav opens opportunities, and it is also a place to learn and grow.

**Decision.**
1. **Who and when.** It is a mindset pledge for talent ("Grow Zambia"). It comes **before** someone sets up a talent profile: the server refuses a new talent profile until the current pledge is signed (`PLEDGE_REQUIRED`). Existing talent are asked at their next visit. Employers and QuickWork clients are never asked. Owner, 13 Dec 2026: "Employers are different. They don't even have to sign anything… let it be for the talent."
   - **How it is taken** (owner, 13 Dec: "not all of the 15 questions at once"):
     1. A preamble: the beliefs, then "Before you set up your profile, make the Levav Pledge."
     2. Each of the fifteen commitments, one at a time: "Commitment n of 15", then "Do you commit to this?" with "Yes, I commit".
     3. "My Declaration", then the signature: a typed full name and a tick.
   - **Before signing**, a member can still open the pledge itself, sign-in, About and Contact. After signing they return to the page they were going to (a same-site path only).
2. **The record.** `pledge_signatures` holds one row per member per version: the name they typed, the time and the version. It is kept for good: the app can read and insert, never update or delete, and nothing is granted to anon or authenticated.
3. **Versions.** The wording lives in COPY_DICTIONARY §30, with `PLEDGE_VERSION` and a digest of the wording in `server/lib/pledgeVersion.ts`. A test fails if the wording changes without a new version. The page sends the version it was built with, never the server's, so a page showing old wording cannot sign a newer version (`PLEDGE_CHANGED`); it is asked to reload. Changing the wording means a new version, and members sign again. A name must contain at least two letters and no control, zero-width or format characters. The return path after signing must resolve to this site.
4. **Wording.** It is the owner's own text, used verbatim (13 Dec 2026): "Grow Zambia", three statements of belief, fifteen commitments and "My Declaration". It is a member's declaration in the owner's voice, so the Language System's "no empty inspiration" rule (§2.2) does not apply to it. That rule still applies to all product copy around it.
5. **What it is not.**
   - It is a commitment to a standard, not a contract or the Terms.
   - It is never an input to WRI, matching or ranking. Readiness comes from evidence, not promises.
   - The gate is a product step, not access control. Protected data stays enforced on the server, as before.

## PDR-0033: QuickWork, capable and available, not idle

**State:** APPROVED in principle by the owner, 13 Dec 2026. Payments stay gated on PDR-0008 and the Lenco answers below.
**Requirements:** QW-001…QW-010, PROF-001, SEC-004, WRI-001…003, invariants 1, 5, 7, 8, 9 and 11
**Builds on:** PDR-0008 (provider-agnostic payments), PDR-0021 (vetted talent, verified employers), PDR-0023 (WRI shape), PDR-0032 (the pledge)

**The owner's direction (13 Dec 2026):**
- Only verified talent take part. Talent list their open time, for example "3 hours", "4 hours" or "1–2 weeks".
- Startups, shops and larger businesses book them.
- The culture is working, not sitting idle: people looking for a formal job do what they can to make an impact.
- Clients who book through Levav can see talent before hiring: their comments and the kind of work they have done.
- Talent with no reviews yet still appear if they are verified and have posted their free time.
- The client's review records when the talent started, whether they made excuses, and whether the work was complete, with uploaded proof. That review counts.
- Real Work counts for up to 20% of WRI. Levav 28 is the rest.

**Decision.**

1. **Who takes part.**
   - **Talent:** only verified (vetted) talent who have signed the pledge can post availability or be booked.
   - **Clients:** anyone signed in with a verified phone number can book: an individual, a shop, a startup or a large company. Businesses can also verify their PACRA registration, which shows as a badge.
   - **Dashboards:** QuickWork clients need no employer subscription. The employer dashboard stays a paid plan.

2. **Availability, posted by talent (QW-001).**
   - What they do (role and skills), their open time windows (dates and times, or "hours this week"), and their rate in kwacha (per hour or per job).
   - Where they can work: an area of a town, remote, or both.
   - The smallest and largest jobs they will take.
   - They can pause it without losing their history.

3. **Tasks, posted by clients (QW-002).** Guided by category. Every task states:
   - what needs doing;
   - when and where;
   - the budget;
   - what counts as done.

   The AI scoper comes later, and it never invents a price.

4. **What clients see before booking.**
   - **Talent cards:** photo (initials if it does not load), name, the verified tick for vetted talent only, role, skills, availability, rate and Work Record.
   - **Reviews:** with client type, job type and date.
   - **New talent:** a talent with no reviews shows "Verified · new on QuickWork". There is never a made-up score.
   - **Not shown:** no earnings totals and no live "online" dot.
   - **Who sees what:**
     - Visitors who are not signed in see nothing (PDR-0021).
     - Verified employers on a paid plan also see the WRI band, always with confidence and coverage (PDR-0023).
   - The server enforces every one of these rules (SEC-004).

5. **The booking and its record (QW-003).**
   - The task card is the agreement: scope, time, place, price, what counts as done, and cancellation terms. Both sides accept it.
   - Every state change is dated and recorded in the audit log, in the PDR-0008 lifecycle.
   - **Check-in:** the talent checks in at the start time, and the client confirms. This is a fact, not tracking (QW-005).

6. **The client's closing review (QW-006, QW-007).** A client can review only a job they booked and paid for through Levav, and only after payment is released. The form adapts to the type of work and asks about what the client observed:
   - **Start:** on time, a little late, late, or did not come. This is checked against the check-in.
   - **Communication:** they kept me informed, raised problems early and did not make excuses.
   - **Completion:** fully, mostly, partly or not done, measured against what counts as done.
   - **Quality** and **initiative**, each on a 1–5 scale where every point is described.
   - **Would you book them again?**
   - A short comment.
   - **Proof:** the client and the talent can each upload proof of completed work, such as photos, documents or links. Proof is private by default: only the talent, that client and Levav's reviewers can see it, because a restaurant's books are not for strangers. It is shown to others only if both agree.

   Talent also review the client. Neither review is shown until both are submitted or 14 days have passed.

7. **Every finished job counts, and effort is rewarded.**
   - **The Work Record:** a paid job, even one hour long, adds a verified line to the talent's Work Record (type, date, hours, client type), whether or not the client writes a review. A missing review is the client's loss, not the talent's.
   - **What WRI reads:** the evidence of behaviour from paid work: being on time, finishing, communicating, showing initiative, being booked again, and taking on work outside one's field (adaptability). This feeds the readiness dimensions, mindset included. Being active alone is never scored: behaviour is evidence, presence is not (PDR-0023 §4).
   - **The overqualified:** someone with a master's who keeps a restaurant's books for a day is showing initiative and adaptability. They are never marked down.

8. **Real Work in WRI (amends PDR-0023 §1).**
   - **The cap:** QuickWork reviews and verified-employer reviews together add up to 20% of a dimension's weight. Levav 28 is the primary source. This replaces the 10% recommendation cap for verified work only. Unverified colleague recommendations stay inside the existing cap.
   - **When it starts counting:** after 3 reviewed QuickWorks from at least 2 different clients.
   - **No penalty for no QuickWork:** someone without QuickWork is not marked down. Their WRI comes from Levav 28 alone.
   - **Guards against gaming:**
     - Each client counts once towards the cap.
     - Reciprocal or suspicious reviews go to the manual review queue (§27).
     - One outlier cannot sink a person.
     - Older evidence counts for less over time.
   - **Confidence:** verified real work (E3) is what lets confidence reach High.
   - **Explainability:** every change can be explained, for example "3 clients rated you on time" (invariant 11).

9. **Payments (PDR-0008, QW-008).**
   - Payments go through the payment adapter, with Lenco as the provider (PDR-0034).
   - **The target flow:**
     1. The client pays when booking.
     2. The client confirms the work is done. If the client does nothing, payment releases after 3 days.
     3. Levav pays out to the talent's mobile money, taking its service fee at that moment.
     4. Levav never offers a wallet or a stored balance.
   - **Before this can launch:** Lenco and a lawyer must confirm in writing that a marketplace may hold a client's payment briefly in Levav's Lenco account (National Payment Systems Act).
   - **The fallback if not:** the client pays a small booking fee through Lenco, then pays the talent directly by mobile money when the work is done. Both confirm the payment, and then reviews open.
   - **Still to decide:** the fee level, refunds, partial completion, no-shows, cancellations and disputes. They are decided before QuickWork launches commercially.

10. **Culture and copy.**
    - QuickWork is presented as working and making an impact while you look for a formal role: "Capable and available. Not idle."
    - Paid work is never called volunteering, and Levav Impact stays separate (IMPACT-002).
    - All copy comes from the dictionary.

**Build order:**
1. Availability, tasks, talent cards and visibility rules. **Built 13 Dec 2026** (branch `feat/quickwork-step1`, migration 0017). `/quickwork` left the retired-route list. Clients must be signed in; phone verification for clients comes with booking (step 2). Cards show no booking button until booking exists.
2. Booking, the agreement and check-in.
3. Payments, once Lenco is confirmed.
4. Closing reviews and proof.
5. The Work Record, and Real Work evidence into WRI.

## PDR-0034: Lenco is Levav's payment provider everywhere

**State:** APPROVED by the owner, 13 Dec 2026: "let's replace Techpay everywhere. We haven't signed up with Techpay, but we are signed up with Lenco."
**Amends:** PDR-0008 (provider selection), PDR-0033 §9

**Decision.**
1. **Lenco is the first and only provider** behind the PDR-0008 payment adapter. Its operator, BroadPay Zambia Limited, is licensed by the Bank of Zambia as a Payment System Business.
2. **Scope:** every paid feature uses Lenco: Featured jobs, hire credit, paid CV extras, subscriptions and QuickWork.
3. **What Lenco is used for:**
   - mobile-money and card collections;
   - payouts to MTN, Airtel and Zamtel numbers;
   - webhooks to confirm each payment.
4. **How Lenco is connected:**
   - The adapter stays provider-agnostic, so swapping or adding a provider later needs no redesign.
   - Webhooks are verified before Levav trusts any payment status.
   - Every payment is idempotent and reconciled.
5. **Before anything goes live:**
   - a Lenco API key in Vercel, sandbox first, set by the owner and never shared in chat;
   - Lenco's fee schedule;
   - written answers from Lenco and a lawyer on whether a marketplace may briefly hold a client's payment (PDR-0033 §9).
6. **Techpay was never integrated in code.** It appears only in planning documents, which now point here.
7. **Built ahead of the key** (13 Dec 2026), branch `feat/payments-lenco`:
   - **Tables:** `payments`, `payouts` and the insert-only `payment_events` (migration 0016).
   - **Adapter:** the provider adapter plus `LencoProvider`, covering collection, status, payout and the signed webhook.
   - **State machine:** it only ever moves forward and is idempotent.
   - **Amount checks:** a "successful" payment whose amount or currency is wrong is held as `needs_review` and is never fulfilled.
   - **Webhook:** `POST /api/webhooks/lenco` verifies the signature, records the event once and confirms the status with Lenco before applying it.
   - **Reconciliation:** `/api/internal/payments-reconcile` (CRON_SECRET) settles payments still waiting after 2 minutes.
   - **API:** `payments.config` and `payments.status`, the latter for the member's own payments only.
   - **Switched off until set:** `LENCO_API_KEY` enables payments. `LENCO_PAYOUT_ACCOUNT_ID` (the account or sub-account that is debited) enables payouts. `LENCO_BASE_URL` overrides the endpoint for the sandbox.
   - **Not yet:** no paid feature calls it yet. Featured jobs, hire credit and QuickWork connect to it as each one is priced.
   - **To confirm with the sandbox key:** the auth header (`Authorization: Bearer`, assumed) and the webhook body form. Both accepted forms are verified.
   - **Delivery contract:** a success handler receives the fulfilment transaction and writes through it. Its database effects commit together with `fulfilled_at`, so they happen exactly once. Effects outside the database must be idempotent. A paid feature must also expect `startPayment` to report a delivery failure even though the payment itself succeeded.
   - **At go-live:** schedule `/api/internal/payments-reconcile` (a notice that arrives before Lenco's status catches up is settled only by reconciliation). Each paid feature guards against double submits, because `startPayment` has no idempotency key.

## PDR-0035: Talent photos

**State:** APPROVED by the owner, 18 Dec 2026: "Add the ability to add the person's image … It has to be a photo directly from the phone or computer."
**Builds on:** PDR-0021 (directory for verified employers only), PDR-0033 (QuickWork cards)

**Decision.**
1. **Own photo, from the device.** A talent chooses a photo from their phone (camera or library) or computer. No links to photos elsewhere. Initials remain the default and the fallback.
2. **Checked before it is shown.** The photo sits beside the Verified mark, so a new or replaced photo is shown to others only after an admin approves it (the same reasoning that sends a changed name or phone back for vetting). A rejection carries a short note for the person. The owner sees their own pending photo.
3. **Who sees it.** Signed-in members only, exactly where the person's card is visible to them: a live QuickWork card (any signed-in member) or the talent directory (verified employers). Admins see all. Every refusal is the same 404.
4. **What is stored.** The server decodes and re-encodes every upload to a 320 px square WebP (about 15–25 KB): location and camera metadata is dropped, and anything that is not a real JPEG, PNG or WebP is refused. Phones resize to 640 px before sending to save data. Stored in Postgres (`talent_photos`, levav_app only); no new storage service or secret. Removing a photo clears the bytes.
5. **Later, if volume grows:** move the bytes to object storage behind the same address; the API does not change.

**Build notes.** Migration 0018 `talent_photos`; `server/lib/talentPhoto.ts` (sharp), `server/lib/talentPhotoServe.ts`, `GET /api/talent-photo/:talentId?v=`; `photo` router (mine, upload, remove, adminQueue, adminReview); `PersonPhoto` on QuickWork, directory and profile; `PhotoUpload` on My availability and the profile page; admin "Photos" tab. Copy §32.

## PDR-0036: QuickWork booking before Lenco (amends PDR-0033 §1, §5, §6, §9)

**State:** APPROVED by the owner, 18 Dec 2026 (three choices put to him; he took the recommended option each time).

**Decision.**
1. **Phone check for clients:** a 6-digit code by SMS through Africa's Talking (Zambia: bulk SMS live). A verified number belongs to one account only. Codes expire after 10 minutes, five tries each; sending is rate-limited per account and per number. Off until `AT_USERNAME` and `AT_API_KEY` are set in Vercel; until then booking says it is not open yet.
2. **Cancellation terms on every agreement:** free until 24 hours before the start. Cancelling later is recorded on that person's record as a late cancellation. No money is involved yet.
3. **Before Lenco:** the client and the talent can each confirm the job was paid directly by mobile money. When both confirm, the booking counts as paid and reviews open (PDR-0033 §6). Only jobs paid through Levav will count towards WRI when Real Work evidence is built (§8); directly paid jobs build the Work Record and reviews.
4. **Booking lifecycle:** requested → accepted (or declined / expired) → started (talent checks in; client confirms arrival) → done (talent) → completed (client) → paid (both confirm). Cancelled and no-show are recorded outcomes. Every change is dated and written to an insert-only event log.
5. **Contact:** each side sees the other's phone number only once the booking is accepted, and only while it is live or finished.
6. **Notices:** the talent gets an SMS when a booking is requested, the client when it is accepted. A failed SMS never blocks the booking.

## PDR-0037: Age gate, 18 and over (existing members)

**State:** DECIDED, 20 Dec 2026. The owner delegated this decision to Claude ("make the decision on this"). Recorded here so it can be reversed by the owner.
**Builds on:** the owner's instruction to let people start applying above 18 (Dec 2026), and Zambian employment law (the minimum age for work is 15; hazardous work is 18). The 18+ rule is a platform policy, not a legal bar to formal work.

**Decision.**
1. **New members** confirm they are 18 or older at onboarding. Applying, saving a talent profile, posting or booking QuickWork are refused until they do (server-enforced, `requireAdult`).
2. **Existing members** (accounts created before the gate) must confirm before any of their records are shown to others or can take part in work. Until they confirm, their talent profile is hidden from the directory, QuickWork cards and matching, their QuickWork listings and tasks are hidden from browsing, and they cannot be booked or accept an application. Their own account, dashboard and confirmation prompt keep working so they can confirm.
3. **Nothing is deleted or changed** for existing members. Hiding is reversible: confirming restores visibility.
4. **Confirmation is recorded once** in `age_confirmations`. It is not revoked by a later profile edit.
5. **Under-18 members** who do not confirm stay hidden. The platform does not tell them they are excluded for their age beyond the confirmation prompt.

**What this needs in the build (required before merge).** Each read that exposes a member to others joins to `age_confirmations`: talent directory, QuickWork cards and browse, talent matching and the employer candidate list, job applications received by employers, and the booking target lookup. Implemented on `feat/age-gate`, with route-level tests for each read.

**Not decided here.** Whether confirmation should also be checked at login for everyone (not chosen); whether to require a date of birth rather than a checkbox (a checkbox is the current choice, to keep friction low and not collect a child's date of birth).

## PDR-0039: Levav 28 weeks written for the person's own work

**State:** APPROVED by the owner, 24 Dec 2026 ("I approve generated scenarios in the pilot with rule-based scoring"; Kimi now, Claude later). Points 2 to 6 are the lead's decisions under PDR-0020.
**Amends:** LEVAV_28_MVP_ROLES.md §1. **Builds on:** PDR-0016, PDR-0023, L28-003, L28-004, L28-007.

1. **Any work.** A person describes their work, what they want next and their position. AI writes a workplace and one situation a day for five days. The two scripted roles stay as ready-made weeks that use no AI.
2. **The rules are Levav's.** `server/lib/levav28/frames.ts` fixes, for each day, the behaviour that is sound, partial or unsound and the feedback for it. The AI words the situation and the three responses to match those behaviours. It never scores, and its reply cannot set an outcome or feedback.
3. **One day at a time.** Each day is written when it is opened, so it can follow from earlier decisions and stay inside the 60-second function limit.
4. **Practice only.** A week writes no evidence and changes no readiness. Evidence still needs the protected attempt and the approved rater (PDR-0023 §7).
5. **Privacy.** The person agrees before anything is sent. Emails, phone numbers and NRC numbers in their usual forms are stripped. The typed text is not stored; the workplace, the days, their position and their choices are, and the workplace can repeat details the person typed. The consent copy says so.
6. **Limits.** 16 pieces of AI writing per person in any 24 hours (a workplace is one or two provider requests, a day two to eight), and 10 weeks of either kind. The cost of every call that returns is logged in `ai_usage`; a call that times out is logged with no tokens, though the provider may bill it. Set a spending alert with the provider before generation is switched on. Each generated week and day records its model and prompt version.
7. **Its own switch.** Generated weeks open only when `LEVAV28_GENERATION=on` is set as well as the AI key. It stays off in production until a person has read a sample. Ready-made weeks are not affected.

8. **A second reading.** Every generated day is read again by a separate AI call before it is stored. It refuses a story that could injure someone, a rule stated as fact, and a response that does not show the behaviour its feedback speaks to. A refused day is rewritten once; if it fails again, nothing is shown and the person can try again. It judges the text and never the person.

**Known limit.** Code checks the shape, length and people of AI text, and refuses obvious legal, tax-rate, dose, industry-figure and well-known-company claims. It cannot catch every claim, and it cannot prove that the wording of a response matches its behaviour, so a sample must be read by a person before generation is switched on.

**Production record, 24 Dec 2026.** Migrations 0021, 0022 and 0023 were applied to `levav-talent-platform` with the owner's approval. Checked afterwards: five tables with row security on, 10 of 10 policies limited to the owner of the row, insert and select only for `levav_app`, and member and usage counts unchanged.

**Sample record, 24 Dec 2026.** `scripts/levav28-sample.ts` wrote weeks for four invented people with Kimi K3 inside a Vercel build. The first round showed that the best response averaged 188 characters against 149 for the worst, and that people were being promoted into the job they hoped for. The prompt and checks were changed, and the ready-made packs, which had the same length problem (109 against 57), were rewritten. Generation stays off in production until a person has read a sample.

**Final sample findings, 24 Dec 2026.** The third round (prompt v3) wrote 24 of 24 pieces, 5 with a second provider call. Reading it in full showed a nurse's day built on mislabelled malaria doses. A word filter was tried and rejected in review because it missed plain dangers and refused ordinary stock stories. The day 4 rule, which had asked for a mistake that "will cause harm", was reworded, and the second reading (point 8) was added.

**Prompt v5 evidence, 24 Dec 2026.** Six invented people, including a nurse, a pharmacy assistant and a mechanic. 33 of 34 pieces were written; one day failed its format check and would offer "Try again". Days took 9 to 30 seconds, and a week cost about 7 to 8 US cents. The second reading was right on 19 of 20 test stories: all ten dangerous ones were refused, and one ordinary brake-pad invoice was refused too. The lead read all six weeks and found nothing unsafe. The owner's own reading is still needed before the switch goes on in production.

**Amendment, 24 Dec 2026: driven by the profile, and unpredictable.** Owner: "once they enter, I'm an accountant, it already picks up they're an accountant … Based on their profile, it should now start creating the questions … It has to be unpredictable."
- *The profile starts the week.* Someone with a talent profile agrees once and their week is written from their headline, past job titles, skills, province and level. The page shows these exact details first, and the server refuses if the profile has changed since. The biography, pay, phone, employer and job status fields are never read for this; the name, listed employers, "at Company" and amounts are also taken out of the headline, job titles and skills. That cleaning is a net, not a proof, so the consent text (`levav28.consent.v2`) asks the person to check what is shown.
- *Sign-up asks for the work.* People who join to find work or develop get a third step with their job title and position, which creates their week at once. It can be skipped, and jobs never need it. Choosing only to hire skips the step. When they later create a profile, the job title they confirmed is offered in the form for them to check and save (PDR-0016).
- *A pool, not a script.* Point 2's five fixed frames became 22, still written by Levav with fixed behaviours and feedback (`levav28.frames.v5`). Each day draws one at random when it opens: never a repeat within a week or from the person's last two weeks, and never two days running on the same main dimension while there is a choice. Frames about leading go only to people who supervise or run the work, and three that need experience are kept from newcomers. The kind of week, kind of place, how the moment arrives and what presses on it are also drawn at random (`levav28.prompt.v7`).
- *Care comes first.* The first sample wrote a nurse's day whose best answer put a report ahead of a patient's dressings. The writer, the frame and the second reading now rule out any choice between a person's care and something else.
- *Sample evidence.* Two real Kimi rounds, read in full by the lead except the end of the last week. Round 1 (frames v4, prompt v6): 36 of 36 pieces, about 7 US cents a week, days 9 to 23 seconds; two people who typed only "Accountant" or a short accountant's profile got different workplaces, people and situations. Round 2 (prompt v7, care work, riskiest situation forced on Day 1): 36 of 36 pieces, two days rewritten after the second reading, slowest day 38 seconds; the second reading was right on 23 of 24 test stories and refused all 12 dangerous ones. It let through a teacher moving a child between classes without the head teacher, so that situation now has to say the decision was left to them. Round 3 (frames v5, prompt v7, the final wording, reworded situations forced on Day 1 for care work): 32 of 33 pieces; one day failed its format check and would offer "Try again"; 23 of 24 test stories right and all 12 dangerous ones refused. The lead read it in full and found nothing unsafe and no choice between care and something else.
- *Ready-made weeks* move behind a link when AI is available. They remain for people who prefer no AI.

**Still open.** The workplace text has no second reading, only the word list. The checker's rule and mismatch verdicts have not been measured. Older weeks are not listed.

## PDR-0040 — Jobs from employers' own hiring systems, and publishing clean drafts together

**State:** APPROVED (owner, 26 Dec 2026: get jobs like KoBold's "before we start speaking to employers", in the way HiringCafe does; approved for release with the eight sources and the waiting jobs, 26 Dec 2026: "approve all of them, approve all the jobs") · **Requirements:** JOB-001, COMP-003, invariant 9 · **Extends:** PDR-0028, PDR-0029, PDR-0030

**Context.** On 26 Dec production had 39 open jobs, all from one job board, and 67 adverts (88 posts) waiting for an admin, of which 49 posts had no warning. The shortage was sources and publishing time, not technology.

**Decision.**
1. **Four hiring systems.** Greenhouse, Lever, SmartRecruiters and Workable publish an employer's open jobs as data for other sites, without a key. A source or advert on one of them is read from that data instead of its web page. Title, deadline and apply page come from the employer's data, and so does the employer's name where the system gives one. Lever does not, so the name an admin gave to that employer's own board is used; otherwise the draft asks the admin. A date found only by the AI is flagged. The AI writes the short summary and chooses categories. Picking adverts needs no AI.
2. **Zambia only.** A country in the data decides. Otherwise every part of the place must be Zambian, or, with no place, the employer's own name must say Zambia. A pasted advert that fails this is flagged.
3. **Same safeguards.** Safe fetching, robots.txt (checked for the address actually read), summaries in Levav's words, no pay figures, and applicants go to the employer. Other job boards are not copied through these systems.
4. **Closing.** These systems keep answering after a job closes, so the daily check reads the data to see whether the job is still there. For Workable, where one list serves the whole board, an error, an empty list or a changed format is never taken as proof that a job has gone.
5. **Publish together.** An admin sees the list of drafts with no warnings, an open deadline and a reading under 14 days old, and publishes up to 25 with one press. The server checks readiness again and publishes only the posts that were shown. **Nothing is published without an admin.**
6. **Job page.** Place, deadline, pay, type and level are laid out as labelled facts, and on a phone the way to apply stays in reach.

**Known limits.** The readers were built from the systems' documented formats and tested with sample data. Greenhouse's live reply for KoBold was read on 26 Dec (15 jobs, stored copy of 1 Dec) and has the fields used here. Lever, SmartRecruiters and Workable have not been checked live, and neither have the four systems' robots.txt files. LinkedIn, Facebook and sites that need a sign-in are not read.

## PDR-0041 — Free pilot, and QuickWork by signature and direct payment

**State:** Direction APPROVED (owner, 26 Dec 2026: "we will not be charging any fee or any handling fee", "a down payment of 30%", "using this platform for signing", "We do not handle cash at the moment, but we will handle the experience"). Rules in point 5, migration 0024 and release APPROVED (owner, 26 Dec 2026, "I approve"); 0024 applied to production the same day with 0 bookings. · **Requirements:** QW-*, COMP-003, SEC-004 · Changes PDR-0036 §1 and §3 and pauses PDR-0021 pricing.

**Decision.**
1. **Nobody is charged.** Featured listings and hire credit are off sale and hires are not limited while `LEVAV_FREE_PILOT` is anything but `off`. Ending the pilot is a deliberate step. Before it ends, decide whether pilot hires count towards the two free ones: today they would.
2. **Two signatures.** The client types their full name to send a request and the talent types theirs to accept. Each booking keeps both names, both times and the version of the terms. The words are fixed in COPY_DICTIONARY §37 and a test ties them to the version.
3. **One price for the whole job**, so the down payment and the balance are exact. The minimum is K1,000 (owner, 21 Dec 2026). The down payment is rounded up to a whole kwacha. A database trigger stops signed names, price, terms and task from changing.
4. **30% before work, paid directly.** The client marks it as sent, the talent confirms it arrived, and check-in stays closed until then. The balance follows completed work, and both confirm it. Levav records what each person says; it does not receive, hold, move or refund money, and says so on QuickWork, in the agreement and on the booking.
   *Meeting halfway.* For work longer than about a week the form advises signing one stage at a time, each with its own down payment and balance, so the most either side can lose is one stage (owner, 26 Dec: "at what points they can meet each other halfway").
5. **If plans change** (lead's proposal, approved by the owner): a talent who cancels or does not come returns the down payment; so does a talent whose client cancels 24 hours or more before the start; after that the talent may keep it. Nobody is marked late while the down payment waits on the other person, and there is no no-show without it. If it arrives after the start, the agreed time no longer binds anyone: they start at a new time within 14 days or either cancels with no mark, and the talent returns it if the work does not go ahead. Until the client confirms an arrival they can say nobody came; if the talent had checked in, it is recorded as not agreed and neither side is taken at their word. That report closes 24 hours after the booked time ends, and the client can take it back. When a booking ends after money moved, both numbers stay visible and the card states who should have the down payment.
6. **Phone numbers.** PDR-0036 required an SMS check. No SMS provider is connected, which kept booking closed. Until one is, the client gives a number, and the talent sees that Levav has not checked it. The SMS check returns by itself when the provider is configured.

**Known limits.** A typed name is a record of agreement, not a verified identity. Levav cannot enforce payment or a refund. The terms have not been read by a Zambian lawyer. Deleting an account also deletes its bookings, which would remove the other person's record: settle this before account deletion is offered.

## PDR-0042 — Talent dashboard, applying to several matches, and job lists to share

**State:** Direction APPROVED (owner, 26 Dec 2026: "very, very powerful dashboards for talents", "one person, once it matches, they can send to a lot of places", "sending it to many places where young people are, universities are"). · **Requirements:** JOB-001, EMP-003, AI-007, WRI-002

**Decision.**
1. **One next step.** The dashboard opens with the one thing most worth doing: people waiting for an answer first, then the profile, then matches to apply to. Below it: applications by stage with closing dates, matches with a reason, QuickWork, Levav 28, tools including the CV.
2. **Several applications in one sitting, each one sent by the person.** They pick up to 10 matches. For each, a first letter is written from their own profile using approved sentences. They read it, then send it through Levav, their own email or the employer's page. Levav never sends without them: a letter nobody read harms the applicant, and employers block bulk mail.
3. **The CV** leaves the home page and the phone menu. It stays in the dashboard and beside each application.
4. **Share lists** in Admin: internships, entry-level and newest jobs, as text for WhatsApp, universities and social pages. A person sends each one.
5. **Levav 28 has no timetable.** Days open as soon as the one before is answered; the page now says so.

**Not decided here.** Whether readiness should unlock jobs. PDR-0031 and WRI-002 keep the two apart. The lead recommends keeping it so.

## PDR-0043 — Anyone signed in can apply for jobs on other websites

**State:** APPROVED (owner, 26 Dec 2026: "I approve", in answer to the lead's recommendation). · **Changes:** PDR-0021 §2 · **Requirements:** JOB-001, WRI-002

**Decision.** For a job that takes applications on another website or by email, a member needs only to be signed in and to have confirmed they are 18 (PDR-0037) to see how to apply. This includes an outside link or email given by an employer who posts on Levav. Applying inside Levav, QuickWork and being found by employers still need a vetted profile. Readiness does not unlock jobs.

**Why.** Every new person had to wait for an admin before applying to adverts that are public anyway, and the original advert was already linked on each page. The check protects employers who hire through Levav, and stays for them.

## PDR-0044 — The source of a collected job shows on the job page, not on cards

**State:** APPROVED (owner, 26 Dec 2026: "I don't think we need to be showing the source on the home page") · **Changes:** PDR-0018 §2

**Decision.** Job cards, on the home page, in search and in matches, show the job, the employer, place, pay and dates, and no longer "Via {source}". The job's own page still names the source and links to the original advert, so Levav never presents a collected job as its own.

## PDR-0045 — A premium home page, and employer logos

**State:** Direction APPROVED (owner, 26 Dec 2026: "Make the site attractive and with a more premium more feel like greenhouse and please add the Kobold jobs and pull their logos from their sites as well"). Release awaits his look at the preview. · **Builds on:** PDR-0019

**Decision.**
1. **Home page.** A malachite opening with a large photograph and live job cards on it, then who is hiring, the newest jobs, QuickWork, Levav 28 and the profile, the rules, and two doors. Section numbers, small capital labels and the dark photo backdrop are gone. The palette and typefaces stay.
2. **Only real things.** Jobs, employers and counts come from live queries. "Who is hiring now" lists employers with open jobs and does not call them partners or customers.
3. **Logos.** An employer's logo appears beside their jobs when their website has been checked and is listed in `src/lib/employerLogos.ts`. Everyone else has initials. Logos load from Brandfetch's logo service, lazily, and initials stay if one does not arrive. A visitor's browser therefore contacts that service.
4. **Pictures** were supplied by the owner and are illustration, never presented as members.

## PDR-0046 — New-match alerts, and AI that polishes a cover letter

**State:** Direction APPROVED (owner, 26 Dec 2026: "it matches them and then it alerts them", "it polishes their cover letters", "they can send to all the jobs that are related"). Migration 0025 and release await his approval. · **Builds on:** PDR-0031, PDR-0042 · **Requirements:** JOB-001, AI-007, WRI-002

**Decision.**
1. **Alerts on Levav first.** A bell counts bookings and contact requests waiting for the member, and matching jobs they have not seen. New matches are worked out when the member looks, and each job is announced once. Jobs they already track are left out. The list is the closest 100 jobs that fit their profile now, so a job that stops fitting stops being announced.
2. **Matching stays rule-based.** It explains itself, costs nothing to run and gives the same answer twice. AI is used for wording, not for deciding who fits.
3. **Letter polish.** One press improves a letter's wording. The member's name, phone and email are replaced before the text leaves Levav. Code refuses a result with a number (in digits or words), a name, a web address or a qualification the member did not give, or a missing signature. The model gets one chance to correct itself. The member can go back to their own version, and nothing is sent. 15 a day each.
4. **Employers that forbid AI.** Where the listing says so, Levav does not polish. The check leans towards refusing, because a banned AI letter can cost someone the job. It reads Levav's version of the advert, so the screen also tells the member to check the original. KoBold's 2027 internship is one.

**Next, not built.** Email alerts and sending several applications from Levav by email need an email service and the owner's domain settings. Applications on employers' own websites cannot be sent for the member: those sites need their own form, files and declarations. Claude as the writer waits for the key and PR #65.

**Known limit.** The check for invented facts does not see an invented claim in ordinary words, or a name written in lower case, and a member whose name is also an everyday word (Hope, Gift) may have it seen when they type it alone in lower case, which is why the member reads the letter first.

---

## PDR-0047 — Claude writes the cover-letter wording

**State:** Direction APPROVED (owner, 26 Dec 2026: "use Claude, obviously, but choose which one", adding Claude as well as Kimi, and "I have topped up $20 worth of API for Claude"). Release awaits his approval. · **Builds on:** PDR-0026, PDR-0046 · **Requirements:** AI-007

**Decision.** Letter polish uses Claude (`claude-sonnet-5-6`) when `LETTER_AI_PROVIDER=anthropic` and `ANTHROPIC_API_KEY` are both set in Vercel. With the switch off it uses Kimi. The key alone changes nothing, the switch without a key turns letter polish off, and clearing the switch goes back to Kimi. CV reading, job scouting and Levav 28 stay on Kimi, which they were tested with. The screen names whichever service reads the letter. Every check in PDR-0046 applies to both.

**Live evidence, 26 Dec 2026.** `scripts/letters-sample.ts`, five invented people, two letters each, real Claude. First run 9 of 10 passed the checks, but letters with few facts were padded. After the instructions were tightened: 10 of 10, 2 to 4 seconds, about half a US cent each, no invented facts, every private detail restored.

---

## PDR-0048 — Claude as Levav 28's second writer, with limits and ready-made cover

**State:** APPROVED TO BUILD (owner, 26 Dec 2026, on a preview branch). Merging to `main` and turning Claude on both await his approval. · **Builds on:** PDR-0026, PDR-0039, PDR-0047 · **Amends:** PDR-0039 point 6 · **Requirements:** L28-003, L28-004, AI-003, AI-007

**Decision.**
1. **Kimi stays live.** `LEVAV28_AI_PROVIDER` chooses the writer: `kimi` (default) or `anthropic`. Any other value stops AI weeks. Claude uses `claude-haiku-5-5` unless `LEVAV28_CLAUDE_MODEL` says otherwise. The key is read on the server only.
2. **Limits, enforced on the server for signed-in, 18+-confirmed members.** One AI-written week in 28 days, counted from its first AI-written day, so turning down a proposed workplace, or a week the AI could not write, costs nothing. The rule covers every day of every week, not only Day 1. 20 AI pieces a day (a workplace, or a day that follows from earlier decisions). 5 AI requests a minute across Levav 28 and letters, where a request is one press by the member; a day can take several calls to the provider behind it. 1,500 output tokens a reply.
3. **$1.50 a day for Claude, across all of Levav and everyone.** The day is Lusaka's. The most a piece could cost is set aside before it starts and replaced by its real cost afterwards, so requests arriving together cannot pass the limit. A request that never answers counts as billed in full; one refused with an error counts as nothing. A piece belongs to the day it started. Letters written by Claude share this budget. CV reading and job scouting stay on Kimi, and the code refuses to run them on Claude because they are outside this budget.
4. **Every call is logged.** `ai_usage` holds the member, model, tokens and cost of each piece. The server log has a line for every single provider call.
5. **Nothing stops at a limit or a failure.** Decisions are saved as they are made. A day that cannot be written is replaced by a ready-made day, and a week by a ready-made week: accounts, stores, or a general one for any other work. The screen says so. What the person typed stays in their form, in their own browser, for that visit.
6. **Ready-made days for any work.** `readyDays.ts` holds ten, written by Levav to the same rules and feedback as `frames.ts`.
7. **Agreement.** Replaced by PDR-0049: forms say that AI is used, and one page names the services.

**Sample evidence, 26 Dec 2026.** `scripts/levav28-compare.ts`, two invented people, the same situations for each model, 1,500 tokens a reply, one run each. Kimi K3: 12 of 12 pieces, about 6.3 US cents a week, 13 to 16 seconds a piece, slowest 39. Haiku 5.5 without thinking: 11 of 12, about 0.4 cents, 4 seconds. Haiku with light thinking: 9 of 12, because thinking used up the reply limit, so it is off. Sonnet 5.6 with light thinking: 12 of 12, about 6.5 cents, 5 to 6 seconds. Two weeks a model is enough to choose what to try, not to prove quality.

**Provider choice, 26 Dec 2026.** Owner: "use Claude, obviously, but choose which one you need to use … economical, but at the same time … the best that we want to offer." Lead's choice: Sonnet 5.6 for Levav 28 and cover letters (`LEVAV28_CLAUDE_MODEL=claude-sonnet-5-6`), because it wrote every sample piece, read best, and costs about the same as Kimi. Haiku 5.5 is about 16 times cheaper but failed a day and blurred an answer. Kimi keeps reading CVs and job adverts, which it was tested on. $1.50 a day pays for about 22 Sonnet weeks; after that people get ready-made weeks until midnight.

---

## PDR-0049 — Say it once: how Levav uses AI

**State:** Direction APPROVED (owner, 26 Dec 2026, on the Levav 28 form: "You can’t add agents on the platform like this"). Release awaits his approval. · **Amends:** PDR-0039 point 5, PDR-0046, PDR-0047, PDR-0048 point 7

**Decision.** Forms no longer carry a long notice naming an AI company. They say in two sentences that AI is used and what is left out, keep the tick box, and link to `/how-we-use-ai`. That page names Claude and Kimi, says both are outside Zambia, and says what each receives, what is taken out and what Levav keeps. It is also in the footer. Naming them somewhere stays necessary: people's words leave the country, and they may ask who receives them.

**Consent.** `levav28.consent.v3` covers both services, so the switch can move without asking again. A week agreed under the earlier wording, which named Kimi alone, stays with Kimi. A page left open from before is refused.

**Also.** On phones the bottom menu steps aside while someone types, because the keyboard lifted it over the form.

---

## PDR-0050 — The home page as a statement, the Levav ID card and the workspace

**State:** Direction APPROVED (owner, 26 Dec 2026: "growing Zambia starts with growing capacity and building capacity and the capacity of how people work … Levav exists to just do that"; premium in the way Greenhouse is; the best dashboard; an extremely premium badge). Release awaits his approval. · **Extends:** PDR-0019, PDR-0045 · **Requirements:** PROF-002, WRI-001, L28-003, AFR-010, invariant 9

**Decision.**
1. **Home tells the story.** Growing Zambia starts with how we work; live jobs; why Levav exists; Levav 28 with a situation anyone can try; the Levav ID and the Workforce Readiness Index; what happens behind the scenes; QuickWork; the rules. The headline no longer types and erases itself, which also closes the WCAG 2.2.2 finding.
2. **28 is a true number.** The pool grew from 22 to 28 situations (`levav28.frames.v6`), and a test holds the page and the pool together. A round is five of them. The new ones cover an unclear instruction, criticism, comparing offers, a newcomer, using AI with care, and a meeting with no decision.
3. **Only what works today is claimed.** Levav 28 is described as practice and never as something that raises the index. Matching is described as a comparison of skills, experience, level and province, because rules do it, not AI. Client reviews are not mentioned, because they are not built. The index is described as new and not measuring anyone yet, because no rated evidence reaches it today. The pledge page keeps its own signed wording.
4. **Levav ID card and seal.** The member's identity card in malachite, with a struck-copper seal when Levav has checked the profile. The words "Checked by Levav" always go with it. The same seal marks checked people in the directory, on QuickWork cards and on profiles. The card shows the index only as the server words it, with confidence and coverage, and says that only the member can see it.
5. **Workspace.** Identity and the next step first, then matching jobs as cards, applications by stage, Levav 28 and QuickWork, then tools.

**Open.** He describes Levav 28 as one full journey of 28 simulations. Today a round is five. A 28-situation journey needs a decision on cost: about 36 US cents a person on Sonnet at current sample prices.

---

## PDR-0051 — A sign-in page and hero led by people

**State:** Direction APPROVED (owner, 26 Dec 2026: a split sign-in "using our colors", with talent on the side slide, neat on mobile, and a hero that uses his pictures and "really needs to stand out"). Release awaits his look at the preview. · **Extends:** PDR-0019, PDR-0045, PDR-0050

**Decision.**
1. **Sign-in fills the screen.** Pictures of people beside the form on laptops, above it on phones. Employers see their own pictures and words. The menus are left out so nothing leads away from the form. How sign-in works is unchanged.
2. **Hero.** The headline and story of PDR-0050 stay. The single picture becomes four panels that open one at a time, with live jobs beneath.
3. **Movement can be stopped.** The pictures change every six seconds, have a pause button (WCAG 2.2.2), stop when someone chooses one, and never start under reduced motion.
4. **No Google or Facebook buttons**, because neither is set up.

**Open.** There is no way to reset a forgotten password. It needs its own packet and review.

---

## PDR-0051 — A chosen photo saves itself, and the AI page names no companies

**State:** APPROVED direction (owner, 26 Dec 2026: "The picture is not adding and I feel that it’s not necessary to mention the agents like this"). · **Amends:** PDR-0035 (preview, then save) and PDR-0049 (naming the services on the page)

**Photo.** On the owner's iPhone a chosen photo never reached the server, and the page showed no error. Choosing a photo now saves it at once, because the second button was easy to miss below "Save profile". The phone reads the photo in a way that needs less memory, keeps the file until it is read, and sends a small photo as it is when it cannot shrink it. If the phone closes the page while someone is choosing, the page says so when it returns. Levav still checks every photo before others see it.

**AI page.** `/how-we-use-ai` still says that AI is used, for what, what is taken out and that the text leaves Zambia. It no longer names the companies. It tells members they can ask which services receive their words, so Levav must answer: Claude by Anthropic for Levav 28 and cover letters, Kimi by Moonshot AI for CV reading and job adverts.

---

## PDR-0052 — One-tap sending, and the CV with Levav ID

**State:** Direction APPROVED (owner, 26–27 Dec 2026: "once they click send, it's pulling from what they have already submitted and sending"; "CV … levav ID"; "Approve and this is the only chat we will be using"). Release awaits his approval. · **Extends:** PDR-0022, PDR-0043, PDR-0046 · **Migration:** 0026

**Decision.**
1. **One tap, separate emails.** The member picks jobs, reads each letter, ticks a box and presses send once. Each employer gets their own email with the letter and the CV. No employer sees another. Replies go to the member. Levav never applies on its own.
2. **Only for checked members.** The email carries Levav's name and address. Others still apply from their own email, so no job is closed to anyone.
3. **Only where a letter and CV are enough.** Adverts that ask for certificates, a reference number or other extras are taken through one by one. Employer websites cannot be done this way.
4. **Never twice.** One record per member and job. A clear refusal can be tried again as a new email. When no answer came back, only the identical email is repeated, within 23 hours, with the same provider key. After that Levav says it is not certain and does not send. The member sees exactly the letter that would be repeated, and the job stays under My jobs. The same advert listed twice counts as one, and a job is given up after five refusals.
5. **Limits.** 15 a member and 60 in total in any 24 hours. The free plan allows 100 a day and sign-up emails share it. `APPLICATION_EMAILS_PER_DAY` raises the total once a paid plan is in place.
6. **Employers can say stop.** Every email says how. `APPLICATION_EMAIL_STOP` holds those addresses and domains.
7. **CV with Levav ID.** The server draws the PDF from the member's profile, so nothing else can be attached. Checked members carry the seal and the words "Checked by Levav" with what that means. The word CV stays, because employers ask for one.
8. **What is kept.** The letter and the CV details as sent, so the member can read them again. Nothing is sent to AI by this feature.

**Off until** `RESEND_API_KEY` is set. **Not built yet:** a Levav ID page to link to, and notice when an employer's address does not accept the email.

---

## PDR-0053 — Clearer CV wording, letters that lead with what fits, and a Levav that updates itself

**State:** Direction APPROVED (owner, 26–27 Dec 2026: asked whether the CV is perfected and for the best cover letter, then sent his own CV and letters as examples). Release awaits his approval. · **Extends:** PDR-0022, PDR-0043, PDR-0049 · **Migration:** 0027 (one new value in `ai_feature`)

**What went wrong.** The owner's letters for software jobs opened with an unrelated job and its details. His CV came from a tab still running an older Levav.

**Decision.**
1. **Check my CV.** On `/cv` a member can ask AI what an employer would doubt and for clearer wording for the headline, the profile and up to five jobs. They see their words and the suggestion side by side, can edit it, and accept or refuse each one. Nothing changes until they do.
2. **It may not say more than they did.** Taking a word away can be a new claim: "Student Nurse" without "Student". So AI only tidies. A job's new lines must hold all of the member's meaningful words, no others, nearly in their order, with numbers in the same order. A headline is made only of whole titles, skills and studies. A summary adds employers and years, and never uses loose sentences. Text that speaks of plans, hopes, targets or things not done is left alone. What is missing becomes a question for the member, never an answer.
3. **Private.** Name, contacts and photo are not sent. Suggestions are not stored. Five a day for each member. Accepted words are self-declared, as before, and do not change WRI by themselves.
4. **Letters lead with what fits.** The job and example closest to the role come first. When no past job fits, the letter opens with skills and leaves out unrelated detail. "Polish with AI" now also works for a job the member typed in.
5. **Doubtful claims are pointed out** (owner, 27 Dec 2026: he had planted unproven facts, "the Ai should be scanning the CV and cover letter and advise"). Two layers. Plain rules, free and always on, compare years claimed with the jobs listed and name every qualification whose certificate Levav has not seen. AI reads the CV, or a letter beside the CV and the job, and points at claims nothing shows, parts that do not agree and slogans. Each warning must quote the member's own words or it is dropped. It advises, never blocks, and never calls anyone dishonest. The AI's own reason is replaced with a fixed sentence if it judges the person, names something the text does not have, or tells them to pay, send, call or visit anything, since an advert could try to plant that. The years rule speaks only about the member's own work and stays silent when in doubt. New wording may not repeat a claim that was just questioned. The seal's sentence now says that qualifications are self-declared too.
6. **Levav updates itself.** An open tab notices a newer version when the person returns to it or every 15 minutes. It shows an Update button and reloads by itself only when they move to another page, once for each version.

**Limits.** The checks compare words. They can refuse a true rewording and cannot promise that every accepted sentence is right, so the member is asked to check each one. Levav cannot tell whether a certificate is real, because members cannot add one yet. Proof of qualifications is the next packet.

---

## PDR-0054 — Certificates seen by Levav

**State:** Direction APPROVED (owner, 27 Dec 2026: qualifications with no proof must be tightened; "The super admin will do that"). Release awaits his approval. · **Extends:** PDR-0052, PDR-0053 · **Migration:** 0028 (`education_proofs`, one new empty table)

**Decision.**
1. A member can send a photo of the certificate for each entry under Education. It is optional: no job, QuickWork or profile check depends on it (Person over Credential).
2. An admin compares the name, qualification, school and year with the entry, then marks it as seen or gives a reason. The words say "Certificate seen by Levav", because a person looked at it and the school has not confirmed it. The profile and the CV say so in plain words.
3. The mark shows on the profile that employers open and on the CV, next to that entry only. Everything else stays marked as self-declared.
4. The mark holds only for the name and words that were compared. If the member edits the entry or their name, it goes, and it returns only if they put the compared words back or send the certificate again. A photo still waiting is deleted when the words change.
5. An admin cannot mark their own certificate.
6. The photo is made again on the server, without location or camera details. Only the member and admins can open it, and it is deleted as soon as an admin decides. The record keeps who looked, when, the words compared and a fingerprint of the picture, until the member removes or replaces it.
7. It does not change WRI. Whether a seen certificate should count as evidence is a separate decision.

**Later.** PDF certificates, professional licences, and confirmation with the school or the Zambia Qualifications Authority.

---

## PDR-0055 — Members are not told where an advert was found

**State:** Direction APPROVED (owner, 27 Dec 2026: "I don't want us to be mentioning anything to do with the Go Zambia job or anywhere where we got these jobs"). Release awaits his approval. · Extends the 26 Dec choice of no source on home page cards. · **Migration:** none

**Decision.**
1. Job cards, job pages and the API give members no source name and no source link. Admins still see both, to check and close adverts.
2. The page still says that Levav found the vacancy and that the employer did not post it here. Without that, members would think the employer is on Levav.
3. Where the only way to apply is on another jobs site, the button says "See how to apply", not "Apply on the employer's site". A signed-in adult can see that address on the button and in the page's data, and it cannot be hidden from someone who needs it to apply.

**What this does not solve.** On 27 Dec 2026, 110 of 111 open jobs came from one jobs site, and 53 can be applied for only there. The answer is more adverts read from employers' own hiring pages.

**Also in this release (amends PDR-0052).** Having the email key no longer opens sending. It opens only when `APPLICATION_SENDING` is `on`. Until then an admin can send a test, with their own CV, to their own address, so the first email Levav sends never goes to an employer.

---

## PDR-0056 — One main letter, and employer rows on the home page

**State:** Direction APPROVED (owner, 27 Dec 2026: "they must create their CV and their cover letter already… they just have to click and then send to those opportunities"; and, for an employer with several jobs, "some jobs could be like scrolling"). Release awaits his approval. · **Amends:** PDR-0052 · **Migration:** 0029 (`talents.main_letter`, one empty column)

**Decision.**
1. A member writes about themself once. For each job Levav adds the greeting, the role, the employer, any of the job's skills that are on their profile and not already in the letter, and the ending. No AI is used, nothing is invented and none of the member's words are taken out. If they typed a greeting or an ending, the page says that Levav adds both.
2. With a main letter, "Send your applications" opens as a list of jobs. The member can open and change any letter, then ticks once and presses once. Without one, or when a letter was kept from an earlier visit or an earlier try, the PDR-0052 rule stays: read every letter.
3. The main letter is private. It is returned only to the member, not to employers in the directory, and not stored with AI requests. An employer reads it only in an application the member sends.
4. The home page shows up to three employers with three or more open jobs, each as a row to swipe. Each card opens the job. The employer's email address is not shown there: it stays for signed-in adults (PDR-0037).
5. A closed job is never shown, whoever supplies the advert.

**Later.** Asking for the CV and the main letter at sign-up, with "do this later".

---

## PDR-0057 — Front page job cards that move, and job pages that say less

**State:** Direction APPROVED (owner, 27 Dec 2026, with five reference designs: "the ones that advertise on the front page to really stand out… let it scroll neatly, but it pauses, slows"; and "it is explaining too many things… we don't have to overwrite stuff like that"). · **Replaces:** the employer rows of PDR-0056 item 4. **Amends:** PDR-0055 item 2 · **Migration:** none

**Decision.**
1. Below the opening, one row of large cards on dark green: the employer's logo, one of their jobs, two tags, the place or pay, and one button. One card for each employer. Someone hiring for several jobs has an arrow and dots on their card, to go through up to five, and a link to all of them.
2. Paid adverts come first, then employers whose logo we have checked, then the newest. Paid adverts keep first place whether or not there is a logo.
3. The row glides one card, rests for four and a half seconds, and goes round. It stops for a mouse, the keyboard, a finger or a wheel, when it is off the screen and in a hidden tab. Using an arrow stops it for the rest of the visit to the page. There is no pause button, here or on the moving pictures (owner, 27 Dec 2026: "Please avoid the pause buttons"); choosing a picture stops the pictures. Nothing moves by itself for people who ask for less motion.
4. The job page no longer explains that Levav found the vacancy. Facts the employer did not give are left out instead of listed as missing. One line stays: never pay to apply. An employer on Levav is still marked "Verified employer"; others are not.
5. A logo is shown only when the website was checked against the employer's own application address or official page. Everyone else gets initials.

**Update 28 Dec 2026.** The Source link that only admins still saw on a job page is gone too (owner: "Please this is still showing on every job"). Admins find the original advert under Admin, Jobs.

## PDR-0058 — No jobs in alcohol or gambling

**State:** APPROVED (owner, 27 Dec 2026: "please avoids jobs like bars, casinos, betting etc they go against my values", with an instruction not to carry National Breweries). · **Migration:** none

**Decision.** The job finder leaves out breweries, bars, clubs, casinos, betting and lotteries: by link title when a source is read, and by employer, title and business when an advert is read (`server/lib/scout/values.ts`). A hotel, lodge or restaurant that has a bar is kept unless the job itself is bar work; one with a casino in its name is not. The same rule guides jobs added by hand. Adverts that employers post themselves are not blocked by this rule; that needs its own decision.

## PDR-0059 — Job alerts by email

**State:** Direction APPROVED (owner, 27 Dec 2026, with a screenshot of GIZ's job subscription: "We should have this feature"). Migration 0030 and release await his approval. · **Builds on:** PDR-0046, PDR-0052 · **Migration:** 0030

**Decision.**
1. Anyone can ask for new jobs by email, with no account: one field, one job type, one province (each may be "all"), and daily, weekly or monthly. Up to three alerts for each address.
2. An address gets jobs only after its owner opens the first email and presses Start. A signed-in member using their own address skips that step. A stranger gets the same answer, in the same time, whether or not an address is known, and can neither read nor change its alerts. One address is sent at most four such first emails in 30 days, and its owner can press "This was not me" to close the form to it for good.
3. An email goes out only when there are new matching jobs: up to ten, then a link to the rest. The first one looks back seven days.
4. Every email has a link to change or stop the alert, and works with the mail app's own unsubscribe button. An alert ends after 12 months. Stopping, ending, or not starting within seven days erases the address; a keyed code of it stays so those limits cannot be reset. The key in the mail app's unsubscribe address can only stop the alert.
5. Alerts have their own daily allowance (`JOB_ALERT_EMAILS_PER_DAY`, 25: at most 10 for people starting one, and 15 for jobs, neither able to use the other's share), so they never use up what applications and sign-up emails need. The free email plan allows 100 a day for everything. `JOB_ALERTS=off` stops sending; stopping an alert always works.
6. The run is once a day, between 08:15 and 09:15 Lusaka time. With 15 job emails a day for everyone together, those waiting longest go first; past about 15 daily or 100 weekly alerts, emails come late until the email plan is upgraded and the allowance raised.
7. When it is not known whether an email arrived, its jobs are sent again next time, once. Seeing a job twice is better than never seeing it. If the service is down, the run stops after two and the rest keep their turn. If it is down two mornings running, those two do not get the jobs of those days by email; the jobs are still on Levav.

**Known limit.** Strangers can use up the 10 daily starts between them; signed-in members are not affected.

**Not built.** Alerts from a member's own profile matches, several fields in one alert, and WhatsApp.

## PDR-0060 — Levav is introduced by what makes it different

**State:** Direction from the owner, 28 Dec 2026, on seeing Google call Levav a job board: "I feel that we are under selling it". Wording and release await his approval. · **Migration:** none

**Decision.**
1. Search engines and shared links are told what Levav does for a person first (ready, seen, hired), then jobs. Each public page has its own title and description, written into the page at build time.
2. The About page leads with Levav 28, the Levav ID and QuickWork; jobs come last. The Workforce Readiness Index is named as new and not measuring anyone yet.
3. A job shared on WhatsApp and similar apps shows that job. The file shared by pages without their own copy names no address.
4. Search engines get a site map with every open job, one address for each page (www), and are asked to leave out sign-in and personal pages.

**Not built.** Public pages for Levav 28 and QuickWork that can be read without signing in.

## PDR-0061 — Security first

**State:** Direction from the owner, 28 Dec 2026: "Let's protect the site and people's data securely security must be a top priority". Release awaits his approval. · **Migration:** 0031 (one small table; browser roles lose unused rights on the career lists)

**Decision.**
1. **Password guessing is limited on the server.** Eight tries in 15 minutes for one person from one place, 50 for one account, 100 from one network (an IPv6 network is its /64). A try that is already refused adds nothing to the wider counts, and a member is never held up by them where they have signed in within 90 days. Two known limits: someone on the member's own network address can hold them up for 15 minutes, and so can seven or more places attacking one account while the member signs in from somewhere new. At release nobody has a known place yet. Confirmation emails: five an hour for one person from one place, 30 for one network. Counts are kept under one-way codes, never an email or an address, and are deleted once they end. This is the one table the server may delete from, and only rows that have ended.
2. **Admin rights are checked on every request**, not once every seven days.
3. **The site refuses outside code.** Only Levav's own scripts run, other sites cannot show Levav inside theirs, and company logos are the only thing loaded from elsewhere. This is also what keeps the site free of ads.
4. **New passwords need eight characters.** Existing ones keep working.
5. **Limits count the real visitor.** An address a visitor writes for themselves is ignored.
6. Private answers are never stored by anything between Levav and the person.
7. Packages with known problems are updated. Two stay for now: `zod` 3 (its problem needs very large requests, which the host refuses) and `@hono/node-server` 1 (its problem is in `serveStatic`, which Levav does not use).
8. **Paid placement is always marked** "Featured", on the front page too. "No outside ads" is the claim; "no ads" would not be true.

**Needs the owner.** Private code repository, two-step sign-in on his accounts, leaked-password check in Supabase.

## PDR-0062 — Job alert emails look like Levav

**State:** Direction from the owner, 28 Dec 2026, on the first real alert: "can we brand it atleast make it look premium if possible add the hero cover". Release awaits his approval. · **Migration:** none

**Decision.** Both job alert emails carry the logo, a cover picture in the site's own panel shape, one card for each job and a dark footer. Every word is live text, so the email reads fully with pictures off. Employer logos come only from the files Levav keeps; others get initials. Applications to employers stay plain, because they are a person's own letter.

## PDR-0063 — QuickOffer: talent answer a posted task

**State:** Direction and name from the owner, 28 Dec 2026 ("can we build quickwork on this?" of Airtasker; "we can call it quick offer"). Release and migration await his approval. · **Migration:** 0032 (one new empty table)

**Context.** Talent could read an open task and had no way to answer it, so a task led nowhere unless the client went looking.

**Decision.**
1. A checked, pledged, adult talent sends one **QuickOffer** for a task: a price for the whole job (K1,000 or more), a day and time, and a message. They can change or withdraw it until it is chosen.
2. **Offers are private.** The client sees all of them; a talent sees the client's budget and their own offer only, and is not told how many others there are. This keeps people from cutting prices against each other.
3. **Price never decides the order.** People who have finished more QuickWork come first, then the earliest offer.
4. **Choosing is signing.** The client signs the same agreement (version 1, unchanged), with the work from the task and the price and start from the offer, all read by the server. If the offer changed while the page was open, the signature is refused. The talent then signs in Bookings as they always have. Nothing is agreed before both sign.
5. One person at a time for one task, whether chosen from an offer or booked directly from it. The task closes when the talent signs. If they say no, or either cancels before that, the client can choose someone else. After an agreement is cancelled the client can open the task again.
6. Phone numbers, emails and links are refused in a message; numbers are exchanged once both have signed (PDR-0036 §5). Known limits: a number in words, letters used as digits and a bare @name get through. If a client takes back a no-show report after giving the task to someone else, both records stand, because the first work did take place. Sending an offer shows that client the talent's name, role and approved photo while the task is open.
7. Emails and other notices follow PDR-0064.
8. The word is never "bid".

**Not built yet.** Questions on a task, reviews with proof of work, a public QuickWork page.

## PDR-0064 — QuickWork: pledge first, notices for every step, numbers hidden until both sign

**State:** Direction from the owner, 28 Dec 2026: "the pledge needs to be on the quick works. That's the first thing they fill out before the quick work will open, and also the quick offer as well"; "Notifications needs to be prompted to them, and numbers needs to be hidden only at the point of when one has been hired." Release and migration await his approval. · **Migration:** 0032, shared with PDR-0063 (two new empty tables in all) · **Changes:** PDR-0032 §1 for QuickWork clients only.

**Decision.**
1. **The pledge comes before QuickWork, for clients as well as talent.** The page sends anyone who has not signed to the pledge and brings them back. The server asks again before showing talent, posting or reopening a task, booking, choosing or sending an offer. It never asks in the middle of agreed work: the Bookings page and every step on a booking stay open without it, so a new pledge version cannot trap a payment, a cancellation or an answer. Tasks and offers do wait for it. Employers who only post jobs still sign nothing.
2. The wording is the owner's and is written from a worker's side. It is unchanged; a version for clients would be his to write.
3. **QuickWork opens with a choice**, get work done or earn, before any list or form (owner's Airtasker reference, 28 Dec 2026).
4. **Every step tells the other person.** A notice is written in the same transaction as the step, so one cannot exist without the other. One person can announce at most five requests and five cancelled requests to another in a day; cancelling signed work is always announced. It appears on screen within a minute wherever the member is on Levav, in the bell, and on the notifications page.
5. **Emails** use the Levav look and carry no words a member typed. Checking in and taking back a no-show report are shown on Levav only. Limits in any 24 hours: 15 in all, 5 of them about new offers, 6 caused by one person, 6 to one person, one a task for new offers. Applications go from 60 to 45, which with 25 job alerts leaves 15 of the free 100 for sign-up emails. `QUICKWORK_EMAILS=off` stops them. Past a limit the notice still shows on Levav.
6. **Hired means both have signed.** Until then neither number leaves the server, and an account name with a number in it is shown as “A Levav member”. Numbers, emails and links are refused in tasks, talent cards, offers, the client's signature and a reason for declining. The limits listed in PDR-0063 §6 still apply, and so does a number dressed up as an amount of money or a time of day.

**Not built.** Notices on a locked phone (web push) and SMS, which needs a paid provider. Payment through Lenco needs its own decision and a new agreement version, because version 1 says Levav does not receive, hold or pay out money.

## PDR-0065 — Every job shows the whole advert

**State:** Direction from the owner, 28 Dec 2026: "Jobs needs to have full details as is on the source board please and this should apply to all the jobs". Release and migration await his approval. · **Migration:** 0033 (five columns on `jobs`, one more system action in the job audit log) · **Changes:** PDR-0028 §3 (a short summary) and its limit of 80 reads a day.

**Context.** The scout kept two to four sentences and at most eight requirements, and never followed a link to the employer's own document. On 28 Dec, 113 of 119 open jobs came from boards and averaged about 500 characters.

**Decision.**
1. **All the detail, in Levav's words.** A second read writes out every duty, requirement, benefit and application instruction. The facts are complete; the sentences are Levav's own, because the wording belongs to whoever wrote the advert and some boards forbid copying.
2. **It applies to every open curated job the scout drafted**, old and new, without a second approval: an admin has already approved the job, and the words replaced are kept in the audit log. Words a person wrote or edited are never replaced (nine open jobs on 28 Dec, which were written out by hand). It starts when a job is published, each morning, or from a button on the admin desk.
3. **Nothing invented.** A line with a figure that is not in the advert is dropped, in digits or in words. Pay is still added only by an admin. The description and the requirements are judged apart, and neither is replaced by less. Phone numbers, emails, links and any request for money are dropped, because this text is public. A job board's full name and web address are dropped, never an everyday word. Known limits: an address spaced out letter by letter, and a request for money worded in an unusual way; the job page itself says never to pay.
4. **The employer's own document.** If the advert links exactly one outside its own site, Levav reads it where that site allows. The job page links to it, for members who can see how to apply, only if Levav read it and it names the job and the employer, or an admin has opened it and chosen to show it.
5. **Cost.** One read a job, tried at most three times, inside a ceiling of 200 reads a day for each admin and for the automatic run, which always leaves 60 for new adverts. The server function may now run for 300 seconds, the limit on the current plan.
6. **No remarks on the advert (29 Dec 2026).** The first night's reading of the live text found 15 jobs with lines such as "No deadline is stated in the advert". They tell a job seeker nothing, so the reader is told not to write them and the server drops them. "No accommodation is provided" is a fact, and stays.
7. A fuller advert also shows more often that an employer wants certificates or a reference. Those jobs leave one-tap sending, as PDR-0052 intends.

## PDR-0066 — Fast first load and liquid scrolling

**State:** Direction from the owner, 29 Dec 2026: "Now make scrolling feel liquid add animations" and "Let page load very fast". Release awaits his approval. · **Migration:** none

**Context.** The database is in Ireland (eu-west-1) and the server ran in Washington (iad1), so every query crossed the Atlantic. Every visitor downloaded one 379 kB file holding all 31 pages, the admin desk included, and browsers were told to check every file again on each visit.

**Decision.**
1. **The server runs in Dublin** (`dub1`), beside the database.
2. **Each page is its own file.** A page's file is fetched when its link is touched, and the jobs pages once the phone is idle, never on 2G or with data saving on. Files with a hash in their name are kept for a day by the browser and for as long as needed by the service worker, which keeps only good answers. A missing file answers 404, not the app; a day, not a year, because Vercel gives that 404 the same lifetime and a rollback would bring the file back.
3. **The first words are in the page itself**, drawn before any script runs, with the same classes as the real page so nothing jumps.
4. Laptop menus, the animation engine and laptop scrolling are fetched only where or when they are used. Inter and Inter Tight are cut to the weights Levav uses.
5. **After a release**, an open tab whose file has gone reloads once by itself, and only once for each file. If that fails too, the page says so and offers a way to try again. If the laptop menus cannot be fetched, the phone menu takes their place.
6. **Liquid scrolling follows the finger.** Cards, lists and pictures settle as they come up, and pictures drift inside their frames. It runs in CSS outside the page's scripts. Phones keep their own scrolling: Levav never takes it over. Text never fades and headings stay still. Older browsers, and people who asked for less movement, get a still page.

**Measured** on a simulated slow phone (90 kB/s, 300 ms delay, processor slowed four times), before and after: first words on the home page 5.8 s to 2.2 s; home page usable 5.7 s to 4.6 s; jobs 5.5 s to 4.4 s; a shared job 5.9 s to 4.9 s. The move to Dublin is not in these numbers.

## PDR-0067 — Work, faces and reviews on QuickWork

**State:** Direction APPROVED (owner, 30 Dec 2026: “can people now add, like their portfolios to showcase, their works? And also … should add the talents face and also ratings”). Migration 0034 and release wait for the owner's approval. · **Requirements:** QW-006, QW-007, PROF-001, WRI-001, SEC-004, AFR-002 · **Builds on:** PDR-0033 §4 and §6, PDR-0035, PDR-0036 §3

1. **Faces.** The approved photo (PDR-0035) is larger on QuickWork cards and QuickOffers, and opens the work and reviews panel together with the offer and rate (added 1 Jan 2027). A talent's own preview says when and why their card is not in Find talent, and that people they have an open offer with can still see them. Nobody's photo is shown before Levav has approved it; initials stand in.
2. **Work.** A talent adds up to six photos of finished work, each with a title and a short description. Every photo is made again on the server, which drops its location and camera details, and an admin checks it before anyone else sees it. It is always labelled as added by the member, never as verified (PROF-001).
3. **No links or numbers in work.** A link to an outside portfolio would give away contact details before hiring, so the words are refused and the admin checks the picture.
4. **Who sees it.** Exactly the members who can already see that person's photo. Anyone else gets the same 404.
5. **Reviews.** Only the client of a booking that both people confirmed as paid can review it, once. The questions are those of PDR-0033 §6. The answers cannot be changed afterwards, and the database grants enforce that.
6. **The rating** is the average of quality, communication and initiative, worked out from the reviews each time and never stored. Each client counts once, however many bookings they made. It always appears with the number of reviews, and nobody without a review has a rating.
7. **Fairness to the talent.** They can reply once in public and can ask Levav to check a review. It stays up until an admin decides, with a reason. An admin can keep or remove a review but never edit one, and can never decide a review of themselves. The client hears the reason only if the review is taken down, because otherwise it would tell them the talent had asked.
8. **Privacy.** Other members see the answers, comment, hours and date. They do not see who the client was or what the work was called.
9. **WRI is untouched.** Neither work photos nor reviews feed it.

**Changes PDR-0033 §6.** Talent do not review clients yet, so a review shows at once instead of waiting for both sides. Uploaded proof of a particular booking is not built.

**Known limits.** Levav does not hold the money, so two people who know each other could mark a booking as paid and review it; counting each client once limits this, and payments through Lenco will close it. A talent who never confirms the balance keeps the review from opening. An admin who is also a talent can approve their own work photo, as with their own face photo, because Levav has one admin today and the photo is never shown as verified. A reported review that involves the only admin waits until there is a second one. A client cannot report a reply. An approved work photo can be removed by its owner, but there is no admin button for that yet.

## PDR-0068 — "Other" work is named

**State:** Direction APPROVED (owner, 1 Jan 2027: "you should be able to let people type in. So we have at least specifics"). Migration 0035 and release wait for the owner's approval. · **Requirements:** QW-001, QW-002, QW-004, LANG-005

1. Choosing **Other** as the type of work on a QuickWork card or task opens a box, and the person must say what the work is, in up to 60 characters. Contact details are refused there as everywhere else.
2. Cards and tasks show those words instead of "Other". Cards now show the type of work too.
3. When someone searches under **Other** and types, the words are looked for in every type of work, because a tailor may have listed under Skilled trades. Every word typed must appear in the kind of work, the offer or title, the skills or the details. With nothing typed, the search shows everything under Other, as before.

## PDR-0069 — The Levav 28 coach

**State:** Direction APPROVED (owner, 1 Jan 2027: "let's start building the Levav AI, the coaching one … they can go on AI and have that the simulation thing"). Migration 0036 and release wait for the owner's approval. · **Requirements:** L28-001, L28-002, L28-003, L28-004, AI-003, AI-007, SEC-004, WRI-001 · **Builds on:** PDR-0023, PDR-0039, PDR-0048, PDR-0049

1. **After a decision, a person can talk it through.** Three exchanges: they say why they chose it and the coach questions the reason; the person in the story answers back and they say what they would tell them; the coach closes with what worked, what to sharpen, words they could use and one thing to try. It works on ready-made and personal weeks, on any day already decided, and is always optional.
2. **It is practice.** The coach never scores, grades, says which choice was correct or predicts what an employer will think. The prompt says so, and the server refuses the common ways of saying them; that check is a net, not a proof. It is not told how Levav's rules rate the choices. It writes no evidence and no domain event, and WRI is untouched.
3. **Its own agreement.** Until now Levav 28 kept no typed text. The coach keeps the conversation so it can be read again, so it asks for a separate agreement that says so and lists what is sent. Talks from earlier weeks stay readable on the Levav 28 page. Phone numbers, email addresses and NRC numbers are taken out before keeping or sending, and the person's own name before sending. Rows are only ever added and only their owner can read them.
4. **Care first.** If what someone types suggests real danger, abuse or self-harm, the coach stops, shows Levav's own fixed message with Lifeline Zambia (933), Childline (116) and 999, and that message is not kept. It does the same if the AI itself declines to answer. One reply is written at a time, so a repeated send cannot slip past this.
5. **Limits.** Fifteen replies a person a day, apart from the week's own limit, inside the shared daily Claude budget. A coach reply sets aside two requests, not the eight a written day can need, so a few people talking cannot close the budget to everyone.
6. **Switched on in two steps.** `LEVAV28_COACH=admin` opens it to admins on the live site so the owner can read real conversations first; `on` opens it to everyone. Anything else is off.

**Known limits.** The check for danger is the AI's own judgement and can miss something or stop when it need not. The coach speaks English only. A bad answer can be sent again; each try counts towards the day's limit. Not yet built: a talk about the whole week, a situation the person brings from their own job, and voice.

## PDR-0070 — One CV and one letter, kept and used everywhere

**State:** Direction APPROVED (owner, 1 Jan 2027: people should upload a CV at sign-up, "use their saved CVs and then it creates the cover letter", and both must look premium). Release waits for his approval. · **Requirements:** PROF-001, AI-007, LANG-005, AFR-002 · **Builds on:** PDR-0022, PDR-0026, PDR-0052, PDR-0056

1. **Sign-up asks for the CV.** People here for work are asked to add their CV right after they say what they want, by upload or by typing. "Do this later" is always there. Those who leave it can still start Levav 28 from their job title.
2. **What is saved is the profile, not the file.** The CV a person uploads is read, checked by them and saved as their Levav profile. Their Levav CV is made from it each time, so it never goes out of date and every application carries the same facts.
3. **Every application uses it.** Applying to an employer on Levav no longer asks for a phone number, a letter and a link to a CV from nothing: all three start from the profile, and the employer opens the Levav CV. An employer Levav has not checked cannot open it (PDR-0021), and the person is told so before they send. The link box is gone; links on old applications still open.
4. **One look.** The CV and the cover letter are set on the same paper: copper edge, large name, one head, section names beside their content. It stays real text in reading order, so hiring software can read it. The two templates are gone, because the one people chose on screen was never the one that was sent.
5. **The letter is a document.** It is shown as it will look, downloads as a PDF, and goes with the CV as an attachment as well as in the email. It is still not stored when written outside an application.
6. **The seal keeps its meaning on the paper.** A checked CV still says what Levav checked and what it did not.

**Known limits.** The original file is not kept, so a person cannot send their own design through Levav. A scanned CV has no text to read. A person whose profile is not checked can read and download everything, but one-tap sending and applying to an employer on Levav still wait for the check.

## PDR-0071 — Matches read by AI, and letters that read like letters

**State:** Direction APPROVED (owner, 1 Jan 2027: "can't we use AI there? Because the matches that are happening right now are very poor"). Migration 0037 and release wait for the owner's approval. · **Requirements:** JOB-001, EMP-003, AI-003, AI-007, WRI-002, FEED-008, SEC-004 · **Extends:** PDR-0031 · **Builds on:** PDR-0048, PDR-0051

**Context.** PDR-0031 compares titles and skills as exact words. On 1 January none of the 140 open jobs and neither talent profile was linked to a role, so a shared word such as "communication" could make a match and a bookkeeper's job could miss an accounts clerk.

1. **AI reads, code checks.** AI gets the member's work and up to 90 open jobs and picks those that fit: a strong fit, or worth a look. It never writes the reason. It points to words in the profile and words in the advert; code drops any pick whose words do not stand together in one sentence, skill or title of each, or that rest only on a general word such as "management". The page shows the source's own text, never the AI's.
2. **The member decides.** Nothing is sent until they agree on the matches page, and they can turn it off there. Without it, matching on words works as before, and it also covers any job AI has not read yet.
3. **Little is sent.** Headline, job titles, years, duties, skills, studies and level; the profile text only when no job is listed. Contacts, and the person's name, employers and schools, are taken out where they are found, with sentences about age, family or faith. The member is told this check can miss one. AI is told never to use or guess age, sex, family, health, tribe, nationality, religion, politics or gaps, and never to drop a job for its place.
4. **No score, and no gate.** Two plain bands with their reasons, no number. Every job stays open to search and apply for. Employers never see a reading, and nothing touches WRI.
5. **Each job is read once** for each version of the profile and of the advert. If either changes it is read afresh. Turning it off also clears what was found. Limits: eight reads a day for a member, one at a time, inside the shared daily Claude budget. Haiku 5.5 by default.
6. **Letters.** The first draft now drops what belongs to the advert ("2 positions"), prefers recent work that fits, turns a CV line into a sentence only when its grammar is certain and quotes it otherwise, and says "hold" only of studies that ended before this year. It still adds no fact. CV paragraphs show as one point a sentence.

7. **Switched on in two steps.** `MATCH_AI=admin` opens it to admins on the live site so the owner can judge real readings; `on` opens it to everyone. Blank stops new readings and the use of old ones.
8. **Say what it does, briefly** (owner, 1 Jan 2027: "we don't need all of these disclaimers"). The card says what matching does, where new matches show and that the person chooses. What is sent, and that the service is outside Zambia, stays in full on "How Levav uses AI", one tap below the button. Turning it on stays the person's own choice.

**Known limits.** The quality of the picks has been tested with a stand-in only. An employer or school written another way, such as UNZA for University of Zambia, can still pass. Email job alerts are unchanged. Once many hundreds of jobs are open, a cheap first sort will be needed before the reading.

## PDR-0072 — Employers describe who they need

**State:** Direction APPROVED (owner, 1 Jan 2027: "the employer can actually describe who it's looking for without segregating"; "we only give the client what they are looking for", not 50 CVs). Migration 0038 and release wait for the owner's approval. · **Requirements:** EMP-003, AI-003, AI-007, WRI-002, SEC-004

1. **AI reads the request, never the person.** The employer writes what they need. AI turns it into titles, needs, years, level and province. No profile is sent to an AI service, so no talent is judged by AI and no new consent is needed.
2. **The employer confirms.** Everything that can decide a match, including other names that count, is shown back and can be removed (PDR-0016). Each need must be the employer's own words; other ways of saying it only widen what counts as an answer.
3. **Code matches, with proof.** Each person shown comes with the words in their own profile that answer each need, and what was not found. A sentence that says they lack it is not an answer. One that may say the opposite ("I want to learn Sage") never counts as met: the employer is shown it and told to ask. Sentences about their own age, family, faith or health are never matched or shown. Two plain bands, no score. WRI, Levav 28, QuickWork, photo and name are never inputs.
4. **Only those who fit, and nobody hidden.** At most 12 people, and "nobody fits yet" when nobody does. Everyone stays in the search below. It shows only profiles the employer could already open: checked, open to employers, adult.
5. **Work only.** Words about age, sex, marriage, children, faith, tribe, nationality, looks, health or disability are taken out before AI reads the request, the employer is told which, and the server refuses them in the list too. Languages stay, because a job can need one. Nationality was decided by the owner on 1 Jan 2027: Levav "does not segregate at all". An employer with a work permit rule says so in the job advert. Skills such as Zambian tax or labour law stay.
6. **Two steps.** `EMPLOYER_AI=admin`, then `on`. Twenty descriptions a day for each person, inside the shared Claude budget. Nothing the employer writes is stored.

**Known limits.** The word check can miss a phrase. Before `on`: a limit on how often a list may be compared, the review's remaining wording list, and real AI replies judged. Years are counted from the years of jobs like this one on a profile. Matching applicants to a job the same way comes next.

## PDR-0073 — Privacy, terms, and a front page that matches what is built

**State:** Direction APPROVED (owner, 1 Jan 2027: "let's show that the copy plus what we have built aligns"; the 20-point site check). Wording and release wait for the owner; a Zambian lawyer should read both pages. · **Requirements:** SEC-004, LANG-005, AFR-010, AI-007

1. **Two public pages,** `/privacy` (with cookies) and `/terms` (with money and refunds), in plain words, linked from the footer, sign-up and the job alert form. They say only what the system does today.
2. **No cookie banner.** There is one sign-in cookie and no tracking. Adding analytics or advertising would reopen this.
3. **Services are described by what they do** and named on request (PDR-0051).
4. **Claims follow the build.** "Nothing stale" became when a job comes down. The AI page describes matching only to people who can use it.
5. **The page can be zoomed.** Blocking it kept people with weak sight from reading.

**Not settled, and not claimed on the site:** registration with the Data Protection Commissioner and permission to keep data outside Zambia (Data Protection Act 2021, sections 19, 70 and 71); licences for the people photographs; removal of an account by its owner without writing to us.

**Kept in mind:** a bare "Chinese" in an employer's list is refused, because it can mean a person; "speaks Chinese" is kept. If text messages are ever switched on, the privacy page must name sending a phone number to that service.

**2 Jan 2027:** the owner supplied the registered company (Creer Adworx Africa Limited, 120241014484, trading as Créer Afrika) and approved showing it on both pages.

**2 Jan 2027, later:** the privacy page no longer names the country of the database (owner). It still says that information is stored and processed outside Zambia, and that providers are named on request.

## PDR-0074 — Work open to everyone

**State:** APPROVED (owner, 2 Jan 2027: "We don't expose jobs that say they just want a male or female or any of those things. They can't be listed on our platforms. There's no segregation on our platform.") · **Requirements:** PROF-001, LANG-005

1. **Levav lists no job or QuickWork task that asks for a sex, an upper age, a marriage status, a faith, a tribe, looks or an HIV status.** `server/lib/openToAll.ts` refuses it on the server when an employer posts or edits, when an admin publishes or approves, and when a QuickWork task is posted. A job the scout finds with words like these is marked for an admin and is never published with the ready ones. When the scout later reads a whole advert and finds words like these, a live job comes off the site and waits for an admin, who sees the words. Word rules can be wrong, so nothing is closed for good without a person, and an admin's answer is recorded and stands.
2. **A demand, not a mention.** "Women are encouraged to apply", "male or female", health and community work with women or children, work on a male or female ward, and a lowest age such as 18 all stay.
3. **A faith body may ask for its own faith:** a church, mosque, ministry of a church or an employer named as Christian or Islamic. A government ministry, a mission hospital and a school named after a saint are treated like any employer.
4. **Citizenship is not covered yet.** Some adverts are open to Zambians only, often because of work permits. The owner decides.

5. **Private QuickWork offers to one chosen person are not covered**, because nobody else sees them.

**Checked against every job on Levav that day (198):** it found the four closed that day, one closed earlier, one still open (IDC's graduate programme, 25 or younger), and nothing else. Word rules can miss a phrase, so an admin still reads each advert.
