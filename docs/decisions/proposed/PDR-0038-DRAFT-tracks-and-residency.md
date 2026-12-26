# PDR-0038 (PROPOSED, NOT APPROVED): Launch track boundary, non-scored tracks, data protection and residency

**Status:** Proposed draft for owner review. Not approved. Not built. This file is kept out of `DECISION_LOG.md` until the owner approves it. The number is reserved, not assigned.

**Owner:** Ezra Mchinzi. **Drafted by:** Claude, 21 Dec 2026.

## Context

The owner's design call (21 Dec 2026) sets three directions for Levav 28: delivery and format fit as the primary axis, non-scored learning kept outside the attempt ledger, and trust in place before expansion. This draft turns them into proposals. It records what is built, what is not, and what needs counsel or a decision.

Current facts this draft relies on:
- Practice attempts are practice-only, need a confirmed level, and write no evidence (PDR-0023, `levav28_attempts`, migration 0021).
- Age is 18 and over (PDR-0037).
- Copy comes from `docs/product/COPY_DICTIONARY.md` only (LANG-005).
- Supabase runs in eu-west-1 (existing owner action: legal check on residency).
- No AI provider is selected, wired or configured. No AI call exists in the codebase.

## Proposal A: Launch track boundary (V1)

1. The launch track is defined by **delivery and format readiness**: whether a person can work through written, digital scenarios. It is not defined by school certificates, qualifications or job titles.
2. Eligibility is 18 and over (PDR-0037). No age-based content or stereotyping.
3. Level calibration is "infer, then the person confirms or adjusts". A level is a working setting, not a permanent label (PDR-0016).
4. Onboarding and level labels must not introduce schooling tiers. The current labels (staff accountant, senior accountant, stores manager and so on) are role-based and stay that way.

**Not part of this proposal:** voice and vernacular (see Deferred), and any change to the 18+ rule.

## Proposal B: Non-scored tracks (proposed, not built)

Two non-scored experiences are proposed. Both sit **outside the attempt ledger**. They write no `levav28_attempts` row, create no evidence, and never affect readiness.

1. **Basics day (working name: "AI basics day")**: unscored, unranked practice on working with AI tools at work. It is for anyone at any level, including executives and career switchers, and is meant to be low-shame.
2. **Recovery space**: a private, non-scored space for someone recovering from a job loss or setback. It is separate from calibrated scenario practice. A person moves to scored practice only by choosing to.

Rules that apply to both:
- Neither writes to `levav28_attempts`, `evidence_nodes`, `wri_snapshots` or `domain_events`.
- Neither needs a confirmed level, and neither produces a readiness band.
- Their content is copy from the dictionary, reviewed like scenario content. No AI-generated fact or result is shown as fact.
- Each needs its own spec and review before any build. Recovery content in particular needs an owner decision on wording and on what, if anything, is stored.

## Proposal C: Data protection and residency (gate before any new personal-data flow)

1. Zambia's Data Protection Act No. 3 of 2021 is the governing statute named in the design call. **Counsel must confirm** its consent, rights, cross-border transfer and localisation obligations before launch. This draft does not restate the statute's terms.
2. Before any personal data is stored outside Zambia, counsel confirms that transfer is permitted, and the owner decides the residency posture. Current hosting is Supabase eu-west-1. This is the existing open owner action.
3. Data minimisation applies to every new flow: no name, phone, ID or school data goes to an AI provider or analytics unless counsel and the owner have approved that flow.

## Proposal D: AI provider requirements (apply when a provider is chosen; not in the database layer)

These are requirements for the future provider decision. They are recorded here, not built.
1. **No provider is chosen.** The owner decides the provider and adds the key. Until then no AI call is made.
2. **Zero data retention** is required from the provider, confirmed in writing, before any personal content is sent.
3. **PII stripping** happens in application code before any call: names, phone numbers, IDs, employers and locations are removed or replaced.
4. **No AI-detector gates.** Copy-paste or external-AI use is handled by local constraints, Socratic prompts and optional non-accusatory nudges, not by hard detector decisions.
5. Provider calls are logged without personal content, and every AI-written item is marked as AI-written for review.

## Deferred (not decided, not designed)

- **Voice and vernacular languages.** Deferred. Any voice or local-language track needs its own PDR, its own UX and its own copy approval. It must not be mixed into the V1 interface.
- **V2 track.** Deferred. The idea of a separate, lower-text track is recorded only. No V2 design or build is proposed here.

Nothing in this draft approves voice or V2.

## Consequences if approved

- Launch copy and onboarding use the format-fit framing and no schooling tiers.
- Non-scored experiences get their own specs and stay outside the ledger.
- No new personal-data flow starts until counsel's review and the owner's residency decision are recorded.
- The read-policy and confirmation-route changes (branch `draft/levav28-session-rls`) are reviewed as high-risk before merge.

## Questions for the owner

1. Approve Proposal A as written?
2. Should the basics day and the recovery space be two separate PDRs?
3. Who is counsel for the Zambia Data Protection Act review, and what is the timeline?
4. Residency: stay in eu-west-1 until counsel advises, or require in-country hosting for launch?
5. Confirm the AI provider decision timing. Nothing is built until you choose.
