# Levav Copy Dictionary v1

**Requirement IDs:** LANG-002, LANG-003, LANG-004, AFR-007, AFR-008
**Owner:** Claude. **Implemented by:** Codex under WP-0004 and every subsequent feature packet.

Approved strings, keyed. Codex implements these verbatim. A string not in this dictionary that a packet needs is an **open product decision** in that packet's implementation report — Codex does not invent it.

**Locale:** `en-ZM` is the base. Keys are stable across locales; values are not.
**Interpolation:** `{name}` style. Never concatenate sentence fragments in code — plurals and other languages break.

**§17 lives in `COPY_DICTIONARY_S17_AUTH_WELCOME.md`** — Auth, Welcome and global-state copy, authored for WP-0004 Amendment A1. It is part of this dictionary; Codex seeds from both files.

---

## 0. Global

| Key | Value |
|---|---|
| `global.brand` | Levav |
| `global.tagline` | Prove what you can do. |
| `global.action.save` | Save changes |
| `global.action.cancel` | Cancel |
| `global.action.continue` | Continue |
| `global.action.back` | Back |
| `global.action.retry` | Try again |
| `global.state.loading` | Loading |
| `global.state.saving` | Saving |
| `global.state.saved` | Saved |
| `global.error.generic.title` | Something went wrong on our side |
| `global.error.generic.body` | Your work has not been lost. Try again, and if it keeps failing, contact support. |
| `global.error.network.title` | You are offline |
| `global.error.network.body` | Levav will keep your draft and submit it when your connection returns. |
| `global.error.permission.title` | You do not have access to this |
| `global.error.permission.body` | If you think this is wrong, ask an administrator of the organisation to check your access. |
| `global.lowdata.toggle` | Low-data mode |
| `global.lowdata.description` | Loads text first and images only when you tap them. |

## 1. Signup, onboarding, account

| Key | Value |
|---|---|
| `auth.signup.title` | Create your Levav ID |
| `auth.signup.subtitle` | One identity for your work, your evidence and every organisation you join. |
| `auth.signup.action` | Create Levav ID |
| `auth.login.title` | Sign in |
| `auth.login.action` | Sign in |
| `auth.verify.title` | Confirm your email address |
| `auth.verify.body` | We sent a confirmation link to {email}. Open it to finish setting up your Levav ID. |
| `auth.verify.ratelimited` | Too many confirmation emails have been sent to this address. Wait a few minutes and try again. |
| `auth.error.credentials` | That email address and password do not match an account. |
| `onboarding.complete.title` | Your Levav ID is ready |
| `onboarding.complete.body` | Next: build evidence of what you can do. Levav 28 Day 1 takes about 20 minutes. |
| `onboarding.complete.action` | Start Levav 28 |
| `account.email.change.title` | Change your account email address |
| `account.email.change.body` | Your Levav ID, evidence, WRI history and organisation memberships stay attached to you. Only the address changes. |
| `account.email.change.reauth` | Confirm your password to continue |
| `account.email.change.pending` | We sent a confirmation link to {email}. Your current address stays active until you confirm the new one. |
| `account.email.change.done` | Your account email address is now {email}. |

## 2. Professional profile

| Key | Value |
|---|---|
| `profile.empty.title` | Your profile is empty |
| `profile.empty.body` | Add your headline, current role and skills so employers understand what you do. |
| `profile.empty.action` | Edit profile |
| `profile.photo.action` | Change photo |
| `profile.cover.action` | Change cover image |
| `profile.evidence.verified` | Verified |
| `profile.evidence.verified.detail` | Confirmed by {verifier} on {date}. |
| `profile.evidence.selfdeclared` | Self-declared |
| `profile.evidence.selfdeclared.detail` | Added by {name}. Not verified by Levav. |
| `profile.wri.private` | Your WRI is private. Employers see it only when you allow it and their plan includes it. |
| `profile.featured.empty` | Feature your strongest work so it appears first. |

## 3. WRI

Every WRI display uses the composite pattern: `wri.summary` — never a bare number.

| Key | Value |
|---|---|
| `wri.name.full` | Workforce Readiness Index |
| `wri.name.short` | WRI |
| `wri.summary` | WRI {band} · {confidenceLabel} · {covered} of {total} dimensions covered |
| `wri.band.developing` | Developing |
| `wri.band.competent` | Competent |
| `wri.band.strong` | Strong |
| `wri.band.outstanding` | Outstanding |
| `wri.band.notMeasured` | Not measured yet |
| `wri.confidence.none.label` | No evidence yet |
| `wri.confidence.none.body` | You have not created evidence yet. Levav 28 Day 1 is the fastest way to start. |
| `wri.confidence.provisional.label` | Provisional |
| `wri.confidence.provisional.body` | A provisional estimate from limited evidence. It will change as you do more work. |
| `wri.confidence.medium.label` | Medium confidence |
| `wri.confidence.medium.body` | Based on {count} pieces of evidence across {dimensions} dimensions, from {sources} sources. |
| `wri.confidence.high.label` | High confidence |
| `wri.confidence.high.body` | Based on diverse, recent evidence across {dimensions} dimensions, including verified real work. |
| `wri.disclaimer` | WRI describes readiness your evidence demonstrates. It is not a personality test and not a prediction of job success. |
| `wri.gap.action` | See what evidence is missing |
| `wri.dispute.action` | Dispute this evidence |
| `wri.rolefit.distinction` | Role Fit is separate from WRI. Strong general readiness does not guarantee fit for one role. |

**The ten canonical dimension names** (LANG-002 — no synonyms, no abbreviations in UI):
Critical thinking · Problem solving · Initiative and ownership · Reliability and execution · Communication · Collaboration and teamwork · Adaptability and learning agility · Professional discipline · Leadership readiness · Contribution and service orientation

## 4. Levav 28

| Key | Value |
|---|---|
| `levav28.name` | Levav 28 |
| `levav28.intro.title` | Levav 28 |
| `levav28.intro.body` | A simulated workplace built around your role and industry. You work through real situations — briefs, messages, decisions, deadlines — and Levav records what your work demonstrates. |
| `levav28.intro.action` | Start Day 1 |
| `levav28.day.header` | Day {n} of 28 · {phaseName} |
| `levav28.day.locked` | Day {n} opens when you finish Day {previous}. |
| `levav28.day.missed` | You missed Day {n}. Pick it up now — nothing is lost. |
| `levav28.attempt.practice` | Practice — this does not create evidence |
| `levav28.attempt.evidence` | This creates evidence |
| `levav28.feedback.title` | What your work showed |
| `levav28.checkpoint.met` | You have enough evidence to open the next stage. |
| `levav28.checkpoint.short` | You need more evidence before the next stage opens. These three tasks will cover the gaps. |
| `levav28.report.title` | Your Day 28 readiness report |
| `levav28.report.body` | This is a baseline, not a finish line. Your readiness keeps changing as you do more work. |
| `levav28.integrity.followup` | We would like you to talk through your reasoning on this task. This is a normal check, not an accusation. |
| `levav28.offline.saved` | Saved on this device. Levav will submit it when you reconnect. |

**Prohibited in this surface:** motivational quotes, phase names like `CONFRONT`, "unlock", streaks, badges, "challenge", "graduation".

## 5. QuickWork

| Key | Value |
|---|---|
| `quickwork.name` | QuickWork |
| `quickwork.intro.body` | Structured paid work that fits the capacity you actually have. Every completed assignment becomes verified evidence. |
| `quickwork.capacity.empty.title` | You have not listed any capacity |
| `quickwork.capacity.empty.body` | Tell clients the hours, days and kinds of work you can take on. |
| `quickwork.capacity.empty.action` | List your capacity |
| `quickwork.capacity.paused` | Your capacity is paused. Clients cannot match you until you resume. |
| `quickwork.assignment.status.draft` | Draft |
| `quickwork.assignment.status.pending_verification` | Pending verification |
| `quickwork.assignment.status.open` | Open |
| `quickwork.assignment.status.matched` | Matched |
| `quickwork.assignment.status.confirmed` | Confirmed |
| `quickwork.assignment.status.active` | Active |
| `quickwork.assignment.status.submitted` | Submitted |
| `quickwork.assignment.status.client_review` | In client review |
| `quickwork.assignment.status.completed` | Completed |
| `quickwork.assignment.status.disputed` | Disputed |
| `quickwork.assignment.status.cancelled` | Cancelled |
| `quickwork.assignment.action.submit` | Submit work |
| `quickwork.review.title` | Close out this assignment |
| `quickwork.review.body` | Rate only what you actually observed. Leave anything you did not see. |
| `quickwork.dispute.open` | Raise a dispute |
| `quickwork.dispute.body` | Both records stay. A reviewer will look at the assignment history and decide. |
| `quickwork.rate.nodata` | Levav does not have enough data to suggest a rate for this kind of work yet. |

**Prohibited:** "gig" in every form, "hustle", "earn money fast", star-rating language without the structured review.

## 6. Levav Impact

| Key | Value |
|---|---|
| `impact.name` | Levav Impact |
| `impact.intro.body` | Contribute your professional skills to organisations doing work that matters, and build a verified record of what you delivered. |
| `impact.pathway.notice` | **This is a contribution opportunity, not employment.** It is unpaid, time-limited, and it does not create a job offer or an employment relationship. |
| `impact.pathway.stipend` | This opportunity covers {stipendDescription}. It is still a contribution opportunity, not employment. |
| `impact.opportunity.hours` | Expected commitment: up to {hours} hours over {duration} |
| `impact.opportunity.supervisor` | Your work will be supervised and verified by {supervisorRole} at {organisation}. |
| `impact.opportunity.withdraw` | You can withdraw from this placement at any time. |
| `impact.opportunity.apply` | Apply to contribute |
| `impact.placement.status.applied` | Applied |
| `impact.placement.status.placed` | Placed |
| `impact.placement.status.active` | Active |
| `impact.placement.status.completed` | Completed |
| `impact.placement.status.verified` | Verified by {organisation} |
| `impact.record.title` | Contribution record |
| `impact.record.body` | {organisation} confirmed {hours} hours between {start} and {end}, and these outputs. |
| `impact.record.dispute` | This record is not accurate |
| `impact.wri.notice` | Contributing does not raise your WRI on its own. Only verified observations of your work can, in the same way as any other work. |
| `impact.outcome.activity` | Activity |
| `impact.outcome.output` | Output |
| `impact.outcome.outcome` | Outcome — measured by {organisation} |
| `impact.outcome.unmeasured` | This organisation has not published a measurement basis for outcomes. |

**Prohibited:** "volunteer" as a person's identity, "give back", "beneficiary", "cause you care about", employment vocabulary, any leaderboard of contributors.

## 7. Feed and network

| Key | Value |
|---|---|
| `feed.name` | Feed |
| `feed.empty.title` | Your feed is quiet |
| `feed.empty.body` | Follow people and organisations in your field to see their work here. |
| `feed.empty.action` | Find people to follow |
| `feed.compose.draft` | Draft saved |
| `feed.view.following` | Following |
| `feed.view.foryou` | For you |
| `feed.view.opportunities` | Opportunities |
| `feed.view.learning` | Learning |
| `feed.view.impact` | Impact |
| `feed.action.follow` | Follow |
| `feed.action.following` | Following |
| `feed.action.save` | Save |
| `feed.action.report` | Report |
| `feed.action.mute` | Mute {name} |
| `feed.action.block` | Block {name} |
| `feed.media.tap` | Tap to load image |
| `whatsnew.name` | What is New |

**Prohibited:** "trending", "viral", "top creator", follower counts near any readiness surface, "connect" for the follow relationship.

**Composer, verified-card, report and What-is-New strings are defined in §15**, which is canonical for the Feed. They were duplicated here in an earlier revision; two had drifted apart.

## 8. Employer surfaces

| Key | Value |
|---|---|
| `employer.search.empty.title` | Describe the person you need |
| `employer.search.empty.body` | Write it in your own words. Levav turns it into search criteria for you to confirm. |
| `employer.search.parsed.confirm` | Check these criteria before we search |
| `employer.search.noresults` | No one currently matches all of these criteria. Relax {suggestion} to widen the search. |
| `employer.candidate.why` | Why this candidate appears |
| `employer.wri.locked.title` | WRI is not included in your plan |
| `employer.wri.locked.body` | Your plan shows public professional information. Upgrade to see readiness dimensions, evidence confidence and evidence gaps. |
| `employer.wri.provisional` | This candidate's evidence is still limited. Treat this estimate as provisional. |
| `employer.interview.title` | Questions based on this candidate's evidence gaps |
| `employer.interview.disclaimer` | WRI is decision support. Do not reject a candidate on WRI alone. |

## 9. Notifications and email

Subject lines are sentence case, under 60 characters, and name the thing that happened.

| Key | Value |
|---|---|
| `notify.email.verify.subject` | Confirm your email address for Levav |
| `notify.email.verify.title` | Confirm your email address |
| `notify.email.verify.body` | You used this address to create a Levav account. Press the button to confirm it and finish signing up. |
| `notify.email.verify.action` | Confirm my email address |
| `notify.email.verify.fallback` | Button not working? |
| `notify.email.verify.fallback.link` | Use this link instead |
| `notify.email.verify.notYou` | If you did not create a Levav account, you can ignore this email. |
| `notify.email.emailchange.subject` | Confirm your new Levav account email address |
| `notify.quickwork.matched.subject` | You have been matched to an assignment |
| `notify.quickwork.reviewdue.subject` | {client} is waiting for your closeout review |
| `notify.impact.verified.subject` | {organisation} verified your contribution |
| `notify.levav28.dayready.subject` | Day {n} of your Levav 28 journey is ready |
| `notify.wri.updated.subject` | Your readiness evidence has been updated |
| `notify.preferences.action` | Change what Levav emails you |

**Prohibited in email:** "Hi there", "We're excited", exclamation marks in subject lines, countdowns, artificial urgency.

## 11. Admin — unavailable controls

Copy for security surfaces that exist in the interface but are not yet implemented. The governing rule: **an unimplemented control states that it is unimplemented.** It never renders an empty result, because an empty result reads as "nothing happened" and that is a false assurance about a control that is not running.

| Key | Value |
|---|---|
| `admin.audit.unavailable.title` | Levav is not recording an audit trail yet |
| `admin.audit.unavailable.body` | Audit logging is not in place. No record is being kept of sign-ins, privileged actions or protected-data access, and none exists for any earlier period. Treat the absence of records here as "not measured", never as "nothing happened". |
| `admin.audit.unavailable.planned` | Server-side audit logging is specified in the Master PRD (SEC-005) and is scheduled for production hardening. |

**Prohibited on any unimplemented control:** "No entries found", "No activity yet", "0 events", "Nothing to show", "Coming soon", an empty table with headers, a zeroed stat card, or a disabled filter row. Each of these implies a working control that returned nothing.

## 12. Sprint 1 — career context, profile sections, visibility

### Career step (WP-0102)

| Key | Value |
|---|---|
| `onboarding.career.title` | What work do you do? |
| `onboarding.career.subtitle` | This shapes your Levav 28 scenarios and the opportunities you see. You can change it later. |
| `onboarding.career.family` | Career family |
| `onboarding.career.role` | Role |
| `onboarding.career.owntitle.action` | My title is not listed |
| `onboarding.career.owntitle.label` | What do you call your role? |
| `onboarding.career.owntitle.help` | Use your own words. Levav will suggest the closest match and keep your title as you wrote it. |
| `onboarding.career.candidates.title` | Closest matches |
| `onboarding.career.candidates.none` | Levav does not have a match for this yet. Your title is saved as you wrote it, and you can continue. |
| `onboarding.career.candidates.reject` | None of these match |
| `onboarding.career.seniority` | Seniority |
| `onboarding.career.industry` | Industry |
| `onboarding.career.industry.help` | The sector you work in, which may differ from your profession. |
| `onboarding.career.target` | Role you are working towards (optional) |
| `onboarding.career.skip` | Skip for now |
| `onboarding.confirm.title` | Check what Levav understood |
| `onboarding.confirm.body` | Correct anything that is wrong. Nothing is used until you confirm it. |
| `onboarding.confirm.action` | Confirm and continue |
| `onboarding.resume.title` | Pick up where you left off |

### Profile sections (WP-0103)

| Key | Value |
|---|---|
| `profile.section.experience` | Experience |
| `profile.section.education` | Education |
| `profile.section.projects` | Projects |
| `profile.section.certifications` | Certifications |
| `profile.section.links` | Links |
| `profile.experience.empty` | Add the roles you have held so employers can see your track record. |
| `profile.education.empty` | Add your qualifications. |
| `profile.projects.empty` | Add work you are proud of. Projects are how you show what you can do before you have verified evidence. |
| `profile.certifications.empty` | Add certifications you hold. |
| `profile.links.empty` | Add a portfolio, publication or professional link. |
| `profile.item.selfdeclared.notice` | Everything you add here is your own account of your work. Levav has not verified it. |
| `profile.item.feature` | Feature this |
| `profile.item.featured` | Featured |
| `profile.preview.action` | See what others see |
| `profile.preview.banner` | You are viewing your profile as another person would. |

### Visibility (WP-0103)

| Key | Value |
|---|---|
| `visibility.label` | Who can see this |
| `visibility.public` | Anyone |
| `visibility.members` | Signed-in members |
| `visibility.private` | Only me |
| `visibility.default.notice` | Your profile is private until you choose what to share. |
| `visibility.changed.public` | This section is now visible to anyone with your profile link. |
| `visibility.changed.private` | This section is now visible only to you. It is not deleted. |

### Images (WP-0103)

| Key | Value |
|---|---|
| `profile.image.uploading` | Uploading |
| `profile.image.failed` | That image did not upload. Check your connection and try again. |
| `profile.image.toolarge` | That image is too large. Choose one under {limit}. |
| `profile.image.wrongtype` | That file is not an image Levav can use. Use a JPG or PNG. |
| `profile.image.exif.notice` | Levav removes location data from photos before saving them. |

**Prohibited across these surfaces:** any verified badge or verified language (nothing is verified until Sprint 2), any completeness percentage or profile-strength score (a score is a readiness signal in disguise — PDR-0001), "unlock", and any claim that a complete profile improves employment outcomes.

## 13. Sprint 2 — evidence, disputes, Privacy and Evidence Centre

### Evidence framing (WP-0204)

| Key | Value |
|---|---|
| `evidence.centre.title` | Your evidence |
| `evidence.centre.subtitle` | Everything Levav holds about your work, where it came from, and who can see it. |
| `evidence.empty.title` | Levav holds no evidence about you yet |
| `evidence.empty.body` | Evidence appears here as you do work — simulations, assignments and verified contributions. Nothing has been recorded so far. |
| `evidence.level.e0` | Self-declared |
| `evidence.level.e1` | From a Levav Learn assessment |
| `evidence.level.e2` | From a Levav 28 scenario |
| `evidence.level.e3` | Verified real work |
| `evidence.level.e4` | Confirmed outcome |
| `evidence.provenance.recorded` | Recorded {recordedAt}. The work happened {occurredAt}. |
| `evidence.provenance.actor` | Recorded by {actor}, who was your {relationship}. |
| `evidence.provenance.system` | Recorded automatically by Levav. |
| `evidence.eligibility.none` | This does not affect your readiness. It is a record of what you told Levav, not an observation of your work. |
| `evidence.eligibility.some` | This can inform: {dimensions}. |
| `evidence.status.withdrawn` | Withdrawn. Kept as history and no longer counted. |
| `evidence.status.superseded` | Replaced by a later record. Kept as history. |
| `evidence.status.disputed` | Disputed. Not counting while this is unresolved. |
| `evidence.export.action` | Export my evidence |
| `evidence.export.notice` | The file contains your personal data. Store it somewhere you control. |
| `evidence.access.unavailable.title` | Levav is not recording who views your readiness data yet |
| `evidence.access.unavailable.body` | Access logging is not in place. No record is being kept of who has viewed protected readiness data, and none exists for any earlier period. Treat the absence of records here as "not measured", never as "nobody has looked". |

### Disputes (WP-0203)

| Key | Value |
|---|---|
| `dispute.action` | This record is not accurate |
| `dispute.title` | Dispute this record |
| `dispute.body` | Tell us what is wrong. The record stops counting towards your readiness as soon as you submit this. |
| `dispute.visibility.notice` | {actor} will be able to see that you disputed this, and what you wrote. |
| `dispute.category.didnothappen` | This work did not happen |
| `dispute.category.inaccurate` | Some details are wrong |
| `dispute.category.unfair` | The description of my work is unfair |
| `dispute.category.wrongperson` | This is not about me |
| `dispute.category.other` | Something else |
| `dispute.statement.label` | What is wrong with this record? |
| `dispute.submitted.title` | Your dispute has been recorded |
| `dispute.submitted.body` | This record has stopped counting towards your readiness. It has not been deleted, and neither has your dispute. |
| `dispute.pending.notice` | Levav does not yet have a review process for disputes. This record will stay uncounted until one exists. We will not guess at a resolution. |
| `dispute.notdisputable` | This record cannot be disputed. It has already been disputed, withdrawn or replaced. |
| `dispute.resolved.upheld` | Reviewed and kept. This record counts again. |
| `dispute.resolved.corrected` | Corrected. The original is kept as history and the corrected record counts instead. |
| `dispute.resolved.withdrawn` | Withdrawn by {actor}. Kept as history and no longer counted. |

**Prohibited across these surfaces:** "no access recorded", "no disputes found", any resolution timeline Levav cannot honour, any implication that disputing harms the member's standing, and any display of rubric content, anchors or weights (SEC-011).

## 14. Levav Impact — dashboards, navigation and application

Extends §6. Governed by `LEVAV_IMPACT_SPEC.md`.

### Member navigation and Personal Home card

| Key | Value |
|---|---|
| `impact.nav.label` | Impact |
| `impact.discovery.title` | Contribution opportunities |
| `impact.discovery.subtitle` | Use your professional skills where they are needed, and build a verified record of what you delivered. |
| `impact.discovery.empty` | No opportunities match what you are looking for yet. Widen your skills or location filters, or check back — organisations publish new work regularly. |
| `impact.home.card.title` | Impact |
| `impact.home.card.none` | Contribute your professional skills to organisations doing work that matters. |
| `impact.home.card.none.action` | Find contribution opportunities |
| `impact.home.card.applied` | You applied to {opportunity} at {organisation} on {date}. |
| `impact.home.card.active` | {opportunity} at {organisation} · {hoursLogged} of up to {hoursCeiling} hours |
| `impact.home.card.awaiting` | {organisation} has not yet verified your contribution to {opportunity}. |
| `impact.home.card.verified` | {organisation} verified your contribution to {opportunity}. |
| `impact.home.card.verified.action` | Add to my profile |
| `impact.mycontributions.title` | My contributions |
| `impact.mycontributions.empty` | You have not contributed through Levav yet. Verified contributions appear here and can be shown on your profile. |

### Application

| Key | Value |
|---|---|
| `impact.apply.title` | Apply to contribute |
| `impact.apply.shared` | {organisation} will see your name, headline, public profile and the skills relevant to this opportunity. |
| `impact.apply.availability` | When are you available? |
| `impact.apply.message` | Anything you want to add (optional) |
| `impact.apply.message.help` | Leaving this blank does not count against your application. |
| `impact.apply.ceiling` | This asks for up to {hours} hours over {duration}. The organisation cannot ask you for more. |
| `impact.apply.action` | Send application |
| `impact.apply.incomplete` | Your profile is incomplete. You can add these details now or apply as you are. |
| `impact.apply.submitted` | Your application has been sent to {organisation}. |
| `impact.apply.noresponse` | {organisation} has not responded in {days} days. You can withdraw this application if you would rather not wait. |
| `impact.apply.declined` | {organisation} did not take this application forward. This is not recorded anywhere on your profile and does not affect your readiness. |
| `impact.apply.withdraw` | Withdraw application |

### Placement

| Key | Value |
|---|---|
| `impact.placement.supervisor` | Supervised and verified by {name}, {role} at {organisation} |
| `impact.placement.hours` | {logged} of up to {ceiling} hours |
| `impact.placement.outputs.title` | What you are delivering |
| `impact.placement.submit` | Submit outputs |
| `impact.placement.withdraw` | Withdraw from this placement |
| `impact.placement.withdraw.notice` | You can withdraw at any time. It is not recorded on your profile and does not affect your readiness. |
| `impact.placement.ended` | {organisation} ended this placement on {date}. Reason given: {reason} |
| `impact.placement.report` | Report a problem with this placement |

### Organisation dashboard

| Key | Value |
|---|---|
| `org.impact.nav.label` | Impact |
| `org.impact.dashboard.title` | Impact programme |
| `org.impact.action.applicants` | {count} applicants waiting for a decision · oldest {days} days |
| `org.impact.action.verify` | {count} placements waiting for your verification · oldest {days} days |
| `org.impact.action.ending` | {count} placements end this week |
| `org.impact.action.unfilled` | {count} opportunities are open with no applicants |
| `org.impact.summary.note` | These figures count verified contributions only. |
| `org.impact.opportunities.empty` | You have not published any contribution opportunities yet. |
| `org.impact.opportunities.create` | Create an opportunity |
| `org.impact.publish.unverified` | Your organisation must be verified before you can publish contribution opportunities. |
| `org.impact.publish.ceiling.required` | Set a maximum number of hours and an end date. Contribution opportunities cannot be open-ended. |
| `org.impact.publish.toolarge` | This exceeds what Levav accepts as a contribution opportunity. Work at this scale should be paid — post it as QuickWork or a job. |
| `org.impact.publish.outputs.required` | Describe what will exist when this work is done. This is what your supervisor will verify. |
| `org.impact.publish.supervisor.required` | Name the person who will supervise and verify this work. |
| `org.impact.verify.title` | Verify this contribution |
| `org.impact.verify.body` | Confirm only what you observed. The contributor can dispute anything inaccurate. |
| `org.impact.verify.outputs` | Which of the expected outputs were delivered? |
| `org.impact.verify.hours` | Hours confirmed |
| `org.impact.outcomes.activity` | Activity — what was done |
| `org.impact.outcomes.output` | Outputs — what now exists |
| `org.impact.outcomes.outcome` | Outcomes — what changed, as measured by your organisation |
| `org.impact.outcomes.basis` | Publish how you measure this outcome. Levav shows your basis alongside the claim. |
| `org.impact.outcomes.nobasis` | No measurement basis published. Levav will show this as unmeasured. |

**Prohibited across these surfaces:** contributor leaderboards, hour badges, "top volunteer", any ranking of contributors, any suggestion that contributing improves hiring chances at that organisation, and any employment vocabulary (salary, hire, position, staff, probation, full-time).

## 15. Feed and network — composer, engagement, profile, notifications

Extends §7. Governed by `FEED_AND_NETWORK_SPEC.md`.

### Composer

| Key | Value |
|---|---|
| `feed.compose.open` | Share something |
| `feed.compose.placeholder` | Share something useful about your work |
| `feed.compose.visibility` | Who can see this |
| `feed.compose.attach.work` | Attach verified work |
| `feed.compose.attach.help` | Choose from your own verified records. Levav never attaches anything for you. |
| `feed.compose.media.compressed` | Image compressed to {size} for faster loading. |
| `feed.compose.draft.saved` | Draft saved on this device |
| `feed.compose.draft.restored` | We restored your unsent draft. |
| `feed.compose.action` | Post |
| `feed.compose.posting` | Posting |
| `feed.compose.failed` | Your post did not send. It is saved — try again when you have a connection. |

### Post card and engagement

| Key | Value |
|---|---|
| `feed.card.author.org` | {name} · {orgType} |
| `feed.card.edited` | Edited |
| `feed.card.verified.quickwork` | Verified QuickWork completion |
| `feed.card.verified.impact` | Verified contribution |
| `feed.card.verified.learn` | Learn achievement |
| `feed.card.verified.levav28` | Levav 28 milestone |
| `feed.card.verified.note` | Levav verified this work item. The rest of this post is the author's own. |
| `feed.card.media.tap` | Tap to load image |
| `feed.card.media.failed` | This image did not load. |
| `feed.action.comment` | Comment |
| `feed.action.reply` | Reply |
| `feed.action.share` | Share with a comment |
| `feed.action.copylink` | Copy link |
| `feed.action.edit` | Edit post |
| `feed.action.delete` | Delete post |
| `feed.delete.confirm` | Delete this post? It will be removed from feeds. If it was attached as verified work evidence, that record is kept. |
| `feed.comment.placeholder` | Add a comment |
| `feed.comment.empty` | No comments yet. |

### Views and discovery

| Key | Value |
|---|---|
| `feed.view.following.empty.title` | You are not following anyone yet |
| `feed.view.following.empty.body` | Follow people and organisations in your field, and their work appears here. |
| `feed.view.following.empty.action` | Find people to follow |
| `feed.view.foryou.note` | Suggested from your career context, skills and follows. Your readiness data is never used to rank what you see. |
| `feed.view.opportunities.empty` | No opportunities match your profile yet. |
| `feed.end.reached` | You are up to date. |
| `feed.loadmore` | Load more |

### Profile and network

| Key | Value |
|---|---|
| `profile.follow` | Follow |
| `profile.following` | Following |
| `profile.followers.count` | {count} followers |
| `profile.following.count` | {count} following |
| `profile.cover.empty` | Add a cover image |
| `profile.photo.empty` | Add a profile photo |
| `profile.featured.title` | Featured |
| `profile.activity.title` | Activity |
| `profile.activity.empty` | {name} has not posted yet. |
| `profile.share` | Share this profile |

### Notifications

| Key | Value |
|---|---|
| `notifications.title` | Notifications |
| `notifications.empty` | Nothing new. |
| `notifications.markread` | Mark all as read |
| `notifications.follow` | {name} followed you |
| `notifications.comment` | {name} commented on your post |
| `notifications.reply` | {name} replied to your comment |
| `notifications.mention` | {name} mentioned you |
| `notifications.org.post` | {org} posted an update |
| `notifications.settings` | Choose what Levav notifies you about |

### Safety

| Key | Value |
|---|---|
| `feed.report.title` | Report this |
| `feed.report.body` | Tell us what is wrong. A moderator will review it. The author is not told who reported it. |
| `feed.report.submitted` | Thank you. A moderator will review this. |
| `feed.block.confirm` | Block {name}? You will not see each other's posts, comments or profiles. |
| `feed.block.done` | You blocked {name}. You can undo this in privacy settings. |
| `feed.mute.confirm` | Mute {name}? You will stop seeing their posts. They are not told. |
| `feed.blocked.empty` | You have not blocked or muted anyone. |

### What is New

| Key | Value |
|---|---|
| `whatsnew.title` | What is New |
| `whatsnew.section.levav` | From Levav |
| `whatsnew.section.workforce` | Workforce and labour market |
| `whatsnew.section.craft` | How the work is done |
| `whatsnew.section.growth` | Professional growth |
| `whatsnew.section.ai` | AI and technology at work |
| `whatsnew.section.people` | People and management |
| `whatsnew.section.leadership` | Leadership |
| `whatsnew.section.context` | Africa business context |
| `whatsnew.section.sectors` | Sector spotlights |
| `whatsnew.section.opportunities` | Scholarships, grants and training |
| `whatsnew.section.building` | Building an organisation |
| `whatsnew.empty` | Nothing published in this section yet. |
| `whatsnew.save` | Save to read later |
| `whatsnew.saved` | Saved |
| `whatsnew.offline.available` | Saved for offline reading. The full article needs a connection. |
| `whatsnew.offline.original` | You are offline. The summary is available; the original opens when you reconnect. |
| `whatsnew.digest.title` | Get a digest |
| `whatsnew.digest.body` | A summary of what is new in your field, as often as you want it. You choose the frequency and can stop at any time. |
| `whatsnew.uncertain` | This is early or contested. Read the source before acting on it. |
| `whatsnew.byline.member` | By {name}, {headline} |
| `whatsnew.byline.partner` | By {name} at {organisation} · Content partner |
| `whatsnew.byline.champion` | By {name} · Levav Champion |
| `whatsnew.disclosure` | {name} works in {field}. Levav shows this so you can weigh it. |
| `whatsnew.corrected` | Corrected on {date}. |
| `whatsnew.contribute.action` | Write for What is New |
| `whatsnew.contribute.title` | Contribute to What is New |
| `whatsnew.contribute.body` | Write about how the work is actually done in your field. Every submission is reviewed against the same standard as everything else here. |
| `whatsnew.contribute.standard` | Be specific, be useful, say where your information comes from, and say plainly when something is uncertain. |
| `whatsnew.contribute.disclosure` | Do you have a commercial interest in this subject? Readers are told either way. |
| `whatsnew.contribute.rights` | You keep ownership of what you write. Levav publishes it and you can withdraw it later. |
| `whatsnew.contribute.noreadiness` | Writing here does not change your WRI, your Role Fit or how employers see you. |
| `whatsnew.contribute.frompost` | Submit an existing post |
| `whatsnew.contribute.submitted` | Submitted. We review within {days} days and will tell you either way. |
| `whatsnew.contribute.accepted` | Your piece is published in {section}. |
| `whatsnew.contribute.returned` | Returned with notes — {reason}. You can revise and submit again. |
| `whatsnew.contribute.declined` | Not taken forward this time. This is private and does not affect your profile or your standing on Levav. |
| `whatsnew.source` | Source: {publisher} |
| `whatsnew.source.action` | Read the original |
| `whatsnew.ai.label` | Summary drafted by Levav AI from the linked article. Read the original for the full account. |

**Prohibited across these surfaces:** "trending", "viral", "top creator", "influencer", engagement counts displayed next to any readiness value, follower counts on cards, streaks, "you're on a roll", any prompt pressuring a member to post, and any suggestion that posting affects readiness or hiring.

## 16. Onboarding axes, Personal Home and organisation context

Governed by `ONBOARDING_AND_CAPABILITY_MODEL.md` (PDR-0014).

### Employment situation (§1)

| Key | Value |
|---|---|
| `onboarding.situation.title` | Where are you with work right now? |
| `onboarding.situation.help` | This is private. It shapes what Levav shows you and is never shown to employers. |
| `situation.employed` | Employed |
| `situation.self_employed` | Self-employed |
| `situation.running_organisation` | Running an organisation |
| `situation.freelancing` | Freelancing |
| `situation.studying` | Studying |
| `situation.not_working` | Not currently working |
| `situation.career_break` | On a career break |
| `situation.unspecified` | I would rather not say |

### Opportunity posture (§2)

| Key | Value |
|---|---|
| `onboarding.posture.title` | Are you open to new opportunities? |
| `onboarding.posture.privacy` | **This is private.** Levav never tells an employer that you are looking — including an employer you already work for. |
| `posture.actively_seeking` | Actively looking for work |
| `posture.open` | Open to the right opportunity |
| `posture.not_seeking` | Not looking right now |
| `posture.unspecified` | I would rather not say |

### Platform intentions (§3)

| Key | Value |
|---|---|
| `onboarding.intentions.title` | What do you want to do on Levav? |
| `onboarding.intentions.help` | Choose everything that applies. Most people do more than one. |
| `intent.develop` | Build and prove my readiness |
| `intent.find_work` | Find a job |
| `intent.find_quickwork` | Find QuickWork assignments |
| `intent.learn` | Learn and close skill gaps |
| `intent.contribute` | Contribute my skills through Impact |
| `intent.network` | Connect with other professionals |
| `intent.hire` | Hire people for an organisation |
| `intent.post_quickwork` | Post QuickWork assignments |
| `intent.represent_organisation` | Represent an organisation |

### Personal Home (§7, §8)

| Key | Value |
|---|---|
| `home.title` | Home |
| `home.more.title` | Everything else on Levav |
| `home.more.help` | Available whenever you want it. |
| `home.reorder` | Reorder what you see |
| `home.reorder.saved` | Saved. This is the order you will see from now on. |
| `home.gated.organisation` | Publishing opportunities and hiring need a verified organisation. |
| `home.gated.organisation.action` | Create an organisation, or ask to join one |
| `home.gated.verification` | Your organisation is not verified yet. You can publish once verification completes. |
| `home.module.failed` | This section did not load. The rest of your home page still works. |
| `home.offline` | Showing what Levav last knew. Some of this may be out of date. |

### Context switcher (§9)

| Key | Value |
|---|---|
| `context.personal` | Personal |
| `context.switch` | Switch workspace |
| `context.organisation.active` | You are working in {organisation} |
| `context.personal.note` | Your profile, evidence and readiness stay personal. They are not part of any organisation workspace. |
| `context.leave` | Back to personal |

### Organisation and verification (§10, §11)

| Key | Value |
|---|---|
| `org.create.title` | Create an organisation |
| `org.join.title` | Ask to join an organisation |
| `org.join.pending` | Your request is with {organisation}. An owner or admin will decide. |
| `org.verification.notsubmitted` | Submit your organisation for verification to publish opportunities and hire. |
| `org.verification.pending` | Submitted and under review. We will tell you as soon as there is a decision. |
| `org.verification.rejected` | Verification was not granted. Reason: {reason} |
| `org.verification.resubmit` | Submit again |
| `org.verification.verified` | {organisation} is verified. |
| `org.role.insufficient` | Your role in {organisation} does not allow this. An owner or admin can change it. |
| `org.hiring.title` | What are you hiring for? |
| `org.hiring.criteria.rejected` | Levav cannot use this as a hiring criterion. Employment decisions may only weight job-related requirements. |

**Prohibited across these surfaces:** any promised verification timeline, "coming soon" with a date, showing opportunity posture in any organisation surface, any role label applied to a person's account, and any completeness percentage or profile-strength score.

## 10. Strings that must be deleted

Present in the codebase today and prohibited from this point. Codex removes them as it touches each surface, and never reintroduces the pattern.

| Current string / pattern | Why |
|---|---|
| "Every talent activated. Every capability developed." | Unsupported claim, empty inspiration |
| "A six-step transformation pathway that turns raw talent into workforce-ready capability." | Unsupported claim |
| "Meet Yourself", "The Mirror", "CONFRONT" and all Levav 28 day quotes | Wrong product; motivational framing |
| Every gamification use of "unlock" (121 occurrences) | §2.2 |
| "gig" in all forms (157 occurrences) | §4 canonical terminology |
| "Share one gap with the community. Vulnerability builds connection." | Not professional voice; not a work task |
| Any WRI number rendered without confidence and coverage | WRI-001, WRI-003 |

## 18. Jobs (PDR-0018, WP-0601)

Seeker search, job detail, applications, My jobs, employer posting, Featured payments and the admin jobs desk. "Job", "role" and "vacancy" are correct here; this vocabulary never appears on QuickWork or Impact surfaces.

| Key | Value |
|---|---|
| `jobs.search.title` | Find work in Zambia |
| `jobs.search.subtitle` | Every listing comes down on its closing date or after {days} days, whichever is first. |
| `jobs.search.placeholder` | Job title, skill, employer or town |
| `jobs.search.action` | Search |
| `jobs.search.results` | {count} open jobs |
| `jobs.search.results.one` | 1 open job |
| `jobs.search.empty.title` | No open jobs match these filters |
| `jobs.search.empty.body` | Remove a filter or search a broader title. |
| `jobs.search.clear` | Clear filters |
| `jobs.search.filters` | Filters |
| `jobs.search.filters.apply` | Show results |
| `jobs.search.sort` | Sort |
| `jobs.search.sort.newest` | Newest first |
| `jobs.search.sort.salary` | Highest pay first |
| `jobs.search.featured` | Featured |
| `jobs.search.featured.note` | Employers pay to feature a job here. Featuring does not change the order of your results below. |
| `jobs.search.page` | Page {page} of {pages} |
| `jobs.search.next` | Next |
| `jobs.search.previous` | Previous |
| `jobs.search.error` | Jobs could not load. Check your connection and try again. |
| `jobs.filter.province` | Province |
| `jobs.filter.workMode` | Work mode |
| `jobs.filter.type` | Job type |
| `jobs.filter.seniority` | Experience level |
| `jobs.filter.category` | Field |
| `jobs.filter.posted` | Posted |
| `jobs.filter.posted.any` | Any time |
| `jobs.filter.posted.day` | Last 24 hours |
| `jobs.filter.posted.days` | Last {days} days |
| `jobs.filter.salary` | Monthly pay from (ZMW) |
| `jobs.filter.salaryDisclosed` | Shows pay |
| `jobs.filter.applyOnLevav` | Apply on Levav |
| `jobs.workMode.on_site` | On site |
| `jobs.workMode.hybrid` | Hybrid |
| `jobs.workMode.remote` | Remote |
| `jobs.type.full_time` | Full-time |
| `jobs.type.part_time` | Part-time |
| `jobs.type.contract` | Contract |
| `jobs.type.temporary` | Temporary |
| `jobs.type.internship` | Internship |
| `jobs.seniority.entry` | Entry level |
| `jobs.seniority.mid` | Mid level |
| `jobs.seniority.senior` | Senior |
| `jobs.seniority.lead` | Lead |
| `jobs.seniority.executive` | Executive |
| `jobs.period.hour` | per hour |
| `jobs.period.day` | per day |
| `jobs.period.month` | per month |
| `jobs.period.year` | per year |
| `jobs.category.accounting-finance` | Accounting and finance |
| `jobs.category.administration` | Administration |
| `jobs.category.agriculture` | Agriculture |
| `jobs.category.construction-engineering` | Construction and engineering |
| `jobs.category.customer-service` | Customer service |
| `jobs.category.education` | Education |
| `jobs.category.healthcare` | Health care |
| `jobs.category.hospitality-tourism` | Hospitality and tourism |
| `jobs.category.ict` | ICT |
| `jobs.category.legal` | Legal |
| `jobs.category.logistics-transport` | Logistics and transport |
| `jobs.category.manufacturing` | Manufacturing |
| `jobs.category.marketing-communications` | Marketing and communications |
| `jobs.category.mining-energy` | Mining and energy |
| `jobs.category.ngo-development` | NGO and development |
| `jobs.category.sales` | Sales |
| `jobs.category.security` | Security |
| `jobs.category.skilled-trades` | Skilled trades |
| `jobs.category.other` | Other |
| `jobs.status.pending_review` | In review |
| `jobs.status.open` | Live |
| `jobs.status.closed` | Closed |
| `jobs.status.rejected` | Not approved |
| `jobs.application.status.submitted` | Submitted |
| `jobs.application.status.reviewing` | Being reviewed |
| `jobs.application.status.shortlisted` | Shortlisted |
| `jobs.application.status.interview` | Interview |
| `jobs.application.status.offered` | Offer made |
| `jobs.application.status.hired` | Hired |
| `jobs.application.status.not_selected` | Not selected |
| `jobs.application.status.withdrawn` | Withdrawn |
| `jobs.tracker.stage.saved` | Saved |
| `jobs.tracker.stage.applied` | Applied |
| `jobs.tracker.stage.interviewing` | Interviewing |
| `jobs.tracker.stage.offer` | Offer |
| `jobs.tracker.stage.closed` | Closed |
| `jobs.card.salary.notStated` | Pay not stated |
| `jobs.card.verified` | Verified employer |
| `jobs.card.posted.today` | Posted today |
| `jobs.card.posted.one` | Posted 1 day ago |
| `jobs.card.posted.days` | Posted {days} days ago |
| `jobs.card.closes` | Closes {date} |
| `jobs.card.applyOnLevav` | Apply on Levav |
| `jobs.detail.back` | All jobs |
| `jobs.detail.about` | About the job |
| `jobs.detail.fact.location` | Location |
| `jobs.detail.fact.closes` | Apply by |
| `jobs.detail.fact.closes.none` | No date given |
| `jobs.detail.fact.pay` | Pay |
| `jobs.detail.fact.type` | Type |
| `jobs.detail.fact.mode` | Where you work |
| `jobs.detail.fact.level` | Level |
| `jobs.detail.requirements` | What you need |
| `jobs.detail.skills` | Skills |
| `jobs.detail.employer` | About the employer |
| `jobs.detail.apply.levav` | Apply now |
| `jobs.detail.apply.external` | Apply on the employer's site |
| `jobs.detail.apply.advert` | See how to apply |
| `jobs.detail.apply.email` | Apply by email |
| `jobs.detail.apply.signin` | Sign in to apply |
| `jobs.detail.applied` | You applied · {status} |
| `jobs.detail.save` | Save |
| `jobs.detail.saved` | Saved |
| `jobs.detail.share` | Share on WhatsApp |
| `jobs.detail.share.text` | {title} at {employer}: {url} |
| `jobs.detail.closed.title` | This job is no longer open |
| `jobs.detail.closed.body` | It has closed or passed its listing date. Search for similar open jobs. |
| `jobs.detail.notfound.title` | Job not found |
| `jobs.detail.notfound.body` | It may have been removed, or the link is incomplete. |
| `jobs.detail.safety` | Never pay to apply for a job. If an employer asks you for money, report the listing. |
| `jobs.detail.report` | Report this job |
| `jobs.detail.manage` | Manage this job |
| `jobs.detail.stats` | {views} views · {clicks} apply clicks |
| `jobs.apply.title` | Apply for {title} |
| `jobs.apply.subtitle` | {employer} will see your name, email, phone number, letter and Levav CV. |
| `jobs.apply.phone` | Phone number |
| `jobs.apply.phone.hint` | The number the employer should call. A WhatsApp number works best. |
| `jobs.apply.note` | Your letter |
| `jobs.apply.note.hint` | Written from your profile for this job. Read it and change it until it sounds like you. |
| `jobs.apply.submit` | Send application |
| `jobs.apply.sending` | Sending |
| `jobs.apply.done.title` | Application sent |
| `jobs.apply.done.body` | Follow its progress in My jobs. |
| `jobs.apply.done.action` | Go to My jobs |
| `jobs.apply.notLevav` | This employer takes applications on their own page. |
| `jobs.mine.title` | My jobs |
| `jobs.mine.subtitle` | Saved jobs and applications in one place. Only you can see this list. |
| `jobs.mine.empty.title` | Nothing saved yet |
| `jobs.mine.empty.body` | Save jobs while you search, or apply on Levav, and they appear here. |
| `jobs.mine.empty.action` | Find jobs |
| `jobs.mine.stage` | Stage |
| `jobs.mine.note` | Private note |
| `jobs.mine.note.save` | Save note |
| `jobs.mine.remove` | Remove |
| `jobs.mine.withdraw` | Withdraw application |
| `jobs.mine.jobClosed` | No longer open |
| `jobs.mine.employerStatus` | Employer status: {status} |
| `jobs.employer.title` | Your jobs |
| `jobs.employer.subtitle` | Posting jobs and hiring through Levav are free during our pilot. |
| `jobs.employer.post` | Post a job |
| `jobs.employer.noOrg.title` | Register your organisation first |
| `jobs.employer.noOrg.body` | Jobs are posted by organisations. Registration takes about three minutes. |
| `jobs.employer.noOrg.action` | Register organisation |
| `jobs.employer.review.note` | Levav checks jobs from newly registered organisations before they go live, usually within one working day. |
| `jobs.employer.empty.title` | No jobs posted yet |
| `jobs.employer.empty.body` | Your first job takes about five minutes to post. |
| `jobs.employer.stats` | {views} views · {clicks} apply clicks · {applicants} applicants |
| `jobs.employer.expires` | Listed until {date} |
| `jobs.employer.featuredUntil` | Featured until {date} |
| `jobs.employer.edit` | Edit |
| `jobs.employer.view` | View listing |
| `jobs.employer.close` | Close job |
| `jobs.employer.close.confirm` | Close this job? It leaves search immediately and cannot be reopened. |
| `jobs.employer.applicants` | Applicants |
| `jobs.employer.applicants.empty` | No applications yet. |
| `jobs.employer.applicants.cv` | Open CV |
| `jobs.employer.applicants.profile` | View profile |
| `jobs.employer.applicants.status` | Move to |
| `jobs.employer.feature` | Feature this job |
| `jobs.employer.feature.pending` | Payment awaiting confirmation |
| `jobs.employer.feature.rejected` | Payment not confirmed: {note} |
| `jobs.employer.reviewNote` | Not approved: {note} |
| `jobs.form.title.create` | Post a job |
| `jobs.form.title.edit` | Edit job |
| `jobs.form.jobTitle` | Job title |
| `jobs.form.description` | Job description |
| `jobs.form.description.hint` | What the person will do day to day. At least 80 characters. |
| `jobs.form.requirements` | Requirements |
| `jobs.form.skills` | Skills |
| `jobs.form.skills.hint` | Separate skills with commas. Up to 20. |
| `jobs.form.category` | Field |
| `jobs.form.type` | Job type |
| `jobs.form.workMode` | Work mode |
| `jobs.form.seniority` | Experience level |
| `jobs.form.province` | Province |
| `jobs.form.city` | Town or city |
| `jobs.form.salaryMin` | Pay from (ZMW) |
| `jobs.form.salaryMax` | Pay up to (ZMW) |
| `jobs.form.salaryPeriod` | Paid |
| `jobs.form.salary.hint` | Jobs that show pay receive more applications. Leave blank to keep pay private. |
| `jobs.form.applyMethod` | How people apply |
| `jobs.form.applyMethod.levav` | On Levav, with applications in this dashboard |
| `jobs.form.applyMethod.external_url` | On our website |
| `jobs.form.applyMethod.email` | By email |
| `jobs.form.applyUrl` | Application link |
| `jobs.form.applyEmail` | Application email |
| `jobs.form.closesAt` | Closing date |
| `jobs.form.noFee` | This job does not ask applicants to pay any fee, deposit or charge. |
| `jobs.form.submit.create` | Post job |
| `jobs.form.submit.edit` | Save changes |
| `jobs.form.employerName` | Employer |
| `jobs.form.sourceName` | Source name |
| `jobs.form.sourceUrl` | Source link |
| `jobs.form.optional` | Optional |
| `jobs.form.select` | Select |
| `jobs.featured.title` | Feature this job |
| `jobs.featured.body` | Featured jobs appear in a labelled strip above search results for the period you choose. |
| `jobs.featured.plan` | {days} days · K{amount} |
| `jobs.featured.step1` | Send K{amount} to {name} |
| `jobs.featured.mtn` | MTN MoMo: {number} |
| `jobs.featured.airtel` | Airtel Money: {number} |
| `jobs.featured.step2` | Then enter the transaction ID from your confirmation SMS. |
| `jobs.featured.provider` | Paid with |
| `jobs.featured.provider.mtn_momo` | MTN MoMo |
| `jobs.featured.provider.airtel_money` | Airtel Money |
| `jobs.featured.payerPhone` | Number you paid from |
| `jobs.featured.ref` | Transaction ID |
| `jobs.featured.submit` | Submit payment |
| `jobs.featured.done` | Payment submitted. Featuring starts once Levav confirms it, usually within a few working hours. |
| `jobs.featured.unavailable` | Featured placement cannot be bought right now. Your job stays listed in full. |
| `jobs.admin.title` | Admin desk |
| `jobs.admin.tab.review` | Review ({count}) |
| `jobs.admin.tab.payments` | Payments ({count}) |
| `jobs.admin.tab.curate` | Add vacancy |
| `jobs.admin.tab.curated` | Curated |
| `jobs.admin.approve` | Approve |
| `jobs.admin.reject` | Reject |
| `jobs.admin.confirm` | Confirm payment |
| `jobs.admin.rejectPayment` | Reject payment |
| `jobs.admin.note` | Reason shown to the employer |
| `jobs.admin.empty` | Nothing waiting. |
| `jobs.admin.curate.body` | Add a vacancy from a public source. Always name the source and link the original. |
| `jobs.admin.curate.done` | Vacancy published. |
| `jobs.admin.close` | Close |
| `jobs.admin.forbidden` | This desk is for Levav administrators. |
| `jobs.admin.payment.check` | Confirm only after {amount} {currency}, reference {ref}, has arrived from {phone}. |
| `jobs.nav.mine` | My jobs |
| `jobs.nav.employer` | Your jobs |

## 19. Landing page (PDR-0019)

Jobs-first landing page. It states only what the product does today. Unbuilt modules are not mentioned on any public surface until they ship (PDR-0025). No statistics appear unless a live query returns them (invariant 9).

| Key | Value |
|---|---|
| `landing.hero.body` | Find work that fits you. Practise the hard moments before you meet them. Build a profile that says more than a CV. |
| `landing.hero.count` | {count} open jobs right now |
| `landing.hero.count.one` | 1 open job right now |
| `landing.hero.quick` | Popular searches |
| `landing.quick.remote` | Remote |
| `landing.quick.lusaka` | Lusaka |
| `landing.quick.copperbelt` | Copperbelt |
| `landing.hero.lead` | Growing Zambia starts with how we work. |
| `landing.latest.title` | Just posted |
| `landing.latest.all` | See all jobs |
| `landing.latest.empty` | The first vacancies are being added. Check back soon, or post one if you are hiring. |
| `landing.trust.title` | Rules we keep for every job |
| `landing.trust.fees.title` | You never pay to apply |
| `landing.trust.fees.body` | Applying on Levav is free. If an employer asks you for a fee or deposit, do not pay it. |
| `landing.trust.fresh.title` | Old jobs come down |
| `landing.trust.fresh.body` | Every job comes down on its closing date or after {days} days, whichever is first. |
| `landing.trust.pay.title` | Pay as stated |
| `landing.trust.pay.body` | We show pay only when the employer states it. We never guess. |
| `landing.trust.ads.title` | No outside ads |
| `landing.trust.ads.body` | No pop-ups and no ad trackers. What you see is work, and the tools to get it. A job an employer pays to feature is marked. |
| `landing.trust.private.title` | Your details stay private |
| `landing.trust.private.body` | An employer sees your contact details when you apply to them or agree to talk. We never sell them. |
| `landing.trust.verified.title` | Verified employers marked |
| `landing.trust.verified.body` | Organisations Levav has verified carry a clear mark. Jobs from new organisations are checked before they go live. |
| `landing.cta.seeker` | Find jobs |
| `landing.cta.employer` | Post a job free |
| `landing.quickwork.title` | Capable and available. Not idle. |
| `landing.quickwork.body` | Some work does not need a full-time hire. QuickWork connects businesses with verified Levav talent for a few hours, a day or a few weeks. Both sides sign what will be done and what it pays before work starts. |
| `landing.quickwork.business.title` | Need something done? |
| `landing.quickwork.business.body` | Post the task, say what done means, and set your budget. Verified talent answer with a QuickOffer, or you choose someone from their open times, rates and areas. |
| `landing.quickwork.business.cta` | Find talent |
| `landing.quickwork.talent.title` | Have open time? |
| `landing.quickwork.talent.body` | See open tasks and send a QuickOffer with your own price. Or post the days and hours you are free, and let businesses find you. |
| `landing.quickwork.talent.cta` | Offer my time |
| `landing.quickwork.signin` | Sign in to see who is available. Verified talent also see the open tasks. |
| `landing.footer.jobs` | Jobs |
| `landing.footer.you` | For you |
| `landing.footer.company` | Company |
| `landing.footer.rights` | © {year} Levav Talent, a product of Créer Afrika. |

## 20. Be found — talent profiles, vetting, contact by consent, hires (PDR-0021, WP-0701)

Talent profiles are seen by verified employers only. Contact details are released by the person, never by Levav. "Vetted" means Levav checked the profile is a real, complete person; it never means skills were verified, and entries the person added are labelled self-declared (PROF-001).

| Key | Value |
|---|---|
| `talent.edit.title` | Your profile |
| `talent.edit.subtitle` | Verified employers in Zambia search these profiles. Your phone number and email stay private until you accept an employer's request. |
| `talent.edit.section.basics` | About you |
| `talent.edit.section.experience` | Work experience |
| `talent.edit.section.education` | Education and training |
| `talent.edit.section.requests` | Employers who want to talk to you |
| `talent.edit.save` | Save profile |
| `talent.edit.saved` | Profile saved |
| `talent.edit.basicsFirst` | Save your details above first, then add your experience and education. |
| `talent.edit.signin.title` | Sign in to build your profile |
| `talent.edit.signin.action` | Sign in |
| `talent.field.name` | Full name |
| `talent.field.headline` | Headline |
| `talent.field.headline.hint` | What you do, in a few words. For example: Electrician, industrial wiring |
| `talent.field.bio` | Summary |
| `talent.field.bio.hint` | Optional. A few lines on your work and what you are looking for. |
| `talent.field.province` | Province |
| `talent.field.town` | Town |
| `talent.field.seniority` | Experience level |
| `talent.field.seniority.none` | Choose a level |
| `talent.field.skills` | Skills |
| `talent.field.skills.hint` | Add at least 3. Press Enter after each one. |
| `talent.field.skills.add` | Add skill |
| `talent.field.skills.remove` | Remove {skill} |
| `talent.field.languages` | Languages you work in |
| `talent.field.availability` | When can you start? |
| `talent.field.pay` | Lowest monthly pay you would accept (ZMW) |
| `talent.field.pay.hint` | Optional. Employers see it as a starting point for a conversation. |
| `talent.field.cv` | Link to your CV |
| `talent.field.cv.hint` | Optional. A Google Drive or Dropbox link that employers can open. |
| `talent.field.phone` | Phone number |
| `talent.field.phone.hint` | Private. Shared only with employers whose request you accept, or who you apply to. |
| `talent.field.open` | Let verified employers find me |
| `talent.field.open.hint` | Turn this off to hide your profile from search. Employers you apply to can still see it. |
| `talent.availability.now` | Available now |
| `talent.availability.within_month` | Within a month |
| `talent.availability.open_to_offers` | Open to offers |
| `talent.availability.not_looking` | Not looking right now |
| `talent.exp.title` | Job title |
| `talent.exp.org` | Employer |
| `talent.exp.start` | Start year |
| `talent.exp.end` | End year |
| `talent.exp.current` | I work here now |
| `talent.exp.description` | What you did |
| `talent.exp.add` | Add experience |
| `talent.edu.institution` | School, college or university |
| `talent.edu.qualification` | Qualification |
| `talent.edu.field` | Field of study |
| `talent.edu.add` | Add education |
| `talent.entry.save` | Save |
| `talent.entry.cancel` | Cancel |
| `talent.entry.edit` | Edit |
| `talent.entry.remove` | Remove |
| `talent.entry.present` | now |
| `talent.entry.selfDeclared` | Self-declared |
| `talent.entry.selfDeclared.hint` | Added by the person. Levav has not checked it with the employer or school. |
| `talent.vetting.draft.title` | Ask Levav to vet your profile |
| `talent.vetting.draft.body` | A checked profile lets you apply to employers hiring on Levav, take QuickWork and appear to employers. Levav checks that the profile belongs to a real person and is complete. You can apply for jobs on other websites now. |
| `talent.vetting.submit` | Submit for vetting |
| `talent.vetting.missing` | Before you submit, add {items}. |
| `talent.vetting.missing.headline` | a headline |
| `talent.vetting.missing.province` | your province |
| `talent.vetting.missing.phone` | a phone number |
| `talent.vetting.missing.skills` | at least 3 skills |
| `talent.vetting.missing.experience` | one job or qualification |
| `talent.vetting.pending.title` | Waiting for vetting |
| `talent.vetting.pending.body` | Levav is checking your profile. You can keep editing it. Changing your name or phone number after vetting sends it back for checking. |
| `talent.vetting.vetted.title` | Vetted |
| `talent.vetting.vetted.body` | You can apply for jobs on Levav, and verified employers can find you. |
| `talent.vetting.vetted.hidden` | You can apply for jobs on Levav. Your profile is hidden from employer search. |
| `talent.vetting.rejected.title` | Not vetted yet |
| `talent.vetting.rejected.body` | Levav could not vet this profile. Update it and submit it again. |
| `talent.vetting.rejected.note` | Note from Levav: {note} |
| `talent.requests.empty` | No requests yet. When a verified employer asks to contact you, it appears here. |
| `talent.requests.accept` | Share my contact details |
| `talent.requests.decline` | Decline |
| `talent.requests.accepted` | You shared your phone number and email with {org}. |
| `talent.requests.declined` | You declined this request. |
| `talent.requests.withdrawn` | The employer withdrew this request. |
| `talent.requests.forJob` | About: {title} |
| `talent.requests.verified` | Verified employer |
| `talent.search.title` | Find vetted talent in Zambia |
| `talent.search.subtitle` | Every profile here has been vetted by Levav. Phone numbers and emails are shared only when the person agrees. |
| `talent.search.placeholder` | Skill, job title, name or town |
| `talent.search.results` | {count} people |
| `talent.search.results.one` | 1 person |
| `talent.search.empty.title` | No vetted talent matches these filters |
| `talent.search.empty.body` | Remove a filter or search a broader skill. |
| `talent.search.error` | Talent could not load. Check your connection and try again. |
| `talent.search.requests` | Your contact requests |
| `talent.filter.availability` | Availability |
| `talent.filter.languages` | Languages |
| `talent.gate.signin.title` | Talent profiles are for verified employers |
| `talent.gate.signin.body` | Sign in with your organisation account to search vetted talent. Looking for work? Build your own profile. |
| `talent.gate.signin.action` | Sign in |
| `talent.gate.profile.action` | Build my profile |
| `talent.gate.noorg.title` | Register your organisation |
| `talent.gate.noorg.body` | Levav shows talent profiles to verified employers only. Register your organisation and Levav will review it. |
| `talent.gate.noorg.action` | Register organisation |
| `talent.gate.pending.title` | {org} is being reviewed |
| `talent.gate.pending.body` | You can search talent once Levav verifies your organisation. You can post jobs in the meantime. |
| `talent.gate.rejected.title` | {org} was not verified |
| `talent.gate.rejected.body` | Contact Levav if you think this is a mistake. |
| `talent.gate.contact` | Contact Levav |
| `talent.card.pay` | From {amount} a month |
| `talent.view.back` | Back to talent search |
| `talent.view.notfound.title` | This profile is not available |
| `talent.view.notfound.body` | It may be hidden or no longer open to employers. |
| `talent.view.vetted` | Vetted by Levav |
| `talent.view.appliedToYou` | Applied to one of your jobs |
| `talent.view.about` | About |
| `talent.view.skills` | Skills |
| `talent.view.languages` | Languages |
| `talent.view.cv` | Open CV |
| `talent.view.contact.title` | Contact |
| `talent.view.contact.locked` | Their phone number and email are shared only if {name} accepts your request. |
| `talent.view.contact.request` | Request contact |
| `talent.view.contact.pending` | Request sent. Their contact details appear here if they accept. |
| `talent.view.contact.declined` | {name} declined your last request. |
| `talent.view.contact.withdraw` | Withdraw request |
| `talent.view.contact.call` | Call |
| `talent.view.contact.email` | Email |
| `talent.contact.dialog.title` | Ask to contact {name} |
| `talent.contact.dialog.body` | Say who you are and why you are getting in touch. They see your organisation name and this message. |
| `talent.contact.dialog.message` | Message |
| `talent.contact.dialog.hint` | At least 20 characters. |
| `talent.contact.dialog.job` | About one of your jobs |
| `talent.contact.dialog.noJob` | Not about a specific job |
| `talent.contact.dialog.send` | Send request |
| `talent.sent.title` | Your contact requests |
| `talent.sent.empty` | You have not asked to contact anyone yet. |
| `talent.status.pending` | Waiting for reply |
| `talent.status.accepted` | Accepted |
| `talent.status.declined` | Declined |
| `talent.status.withdrawn` | Withdrawn |
| `jobs.detail.apply.vetting.title` | This employer takes applications from checked Levav profiles |
| `jobs.detail.apply.vetting.body` | Build your profile and send it for checking. You can apply for jobs on other websites now. |
| `jobs.detail.apply.vetting.action` | Build my profile |
| `jobs.detail.apply.vetting.pending` | Your profile is being checked. You can apply here once that is done, and for jobs on other websites now. |
| `jobs.hires.summary` | {used} of {allowance} hires used |
| `jobs.hires.free` | Your first {free} hires on Levav are free. |
| `jobs.hires.limit.title` | You have used your hires |
| `jobs.hires.limit.body` | Buy hire credit to mark more people as hired. One credit covers one hire. |
| `jobs.hires.buy` | Buy hire credit |
| `jobs.hires.unavailable` | Hire credit is not on sale yet. Contact Levav to arrange more hires. |
| `jobs.hires.dialog.body` | Each credit costs ZMW {price} and covers one hire. Send the total by mobile money, then enter the transaction ID from your SMS. Levav adds your credit once the payment is confirmed. |
| `jobs.hires.dialog.credits` | Number of credits |
| `jobs.hires.dialog.total` | Total: ZMW {total} |
| `jobs.hires.dialog.done` | Payment sent for checking. Your credit is added once Levav confirms it. |
| `jobs.hires.dialog.submit` | I have paid, send for checking |
| `jobs.error.VETTING_REQUIRED` | This employer takes applications from checked Levav profiles. Send your profile for checking first. |
| `jobs.error.HIRE_LIMIT` | You have used your hires. Buy hire credit to mark more people as hired. |
| `jobs.error.HIRE_CREDIT_UNAVAILABLE` | Hire credit is not on sale yet. Contact Levav to arrange more hires. |
| `jobs.error.MOMO_REF_USED` | This transaction ID has already been used. Check the SMS from your mobile money provider. |
| `jobs.error.CONTACT_REQUEST_PENDING` | Your organisation already has a request waiting with this person. |
| `jobs.error.VERIFIED_EMPLOYER_ONLY` | Talent profiles are open to verified employers only. |
| `jobs.error.NOT_YOUR_JOB` | Choose one of your own open jobs. |
| `jobs.error.PROFILE_REQUIRED` | Save your profile details first. |
| `jobs.error.NO_LONGER_PENDING` | Someone has already dealt with this. Refresh to see the latest. |
| `jobs.error.INVALID_PHONE` | Enter a valid phone number, for example +260 97 1234567. |
| `jobs.error.INVALID_LINK` | Enter a link that starts with http:// or https:// |
| `jobs.error.END_BEFORE_START` | The end year must be the same as or after the start year. |
| `jobs.admin.tab.vetting` | Vetting ({count}) |
| `jobs.admin.tab.orgs` | Organisations ({count}) |
| `jobs.admin.tab.hireCredits` | Hire credit ({count}) |
| `jobs.admin.vetting.check` | Before vetting, call the number and check the profile describes a real person. Vetting does not confirm skills or employers. |
| `jobs.admin.vetting.vet` | Vet profile |
| `jobs.admin.vetting.reject` | Do not vet |
| `jobs.admin.vetting.note` | Reason shown to the person |
| `jobs.admin.org.note` | Note kept in the audit log |
| `jobs.admin.org.check` | Before verifying, check the registration number with PACRA and that the contact answers for this organisation. |
| `jobs.admin.org.reg` | Registration: {number} |
| `jobs.admin.org.verify` | Verify organisation |
| `jobs.admin.org.reject` | Reject |
| `jobs.admin.hireCredit.line` | {credits} hire credit(s) · {org} |

## 21. CV and cover letters (PDR-0022, WP-0704)

The CV and the cover-letter draft use only what the person put on their Levav profile and what the job says. The draft's sentences below are the only sentences Levav writes into a letter; the person edits everything before use.

| Key | Value |
|---|---|
| `cv.title` | CV with Levav ID |
| `cv.subtitle` | Built from your Levav profile. Update your profile and your CV updates with it. |
| `cv.entry` | Create my CV |
| `cv.edit` | Edit my profile |
| `cv.coverLetter` | Write a cover letter |
| `cv.preview` | Preview |
| `cv.signin.title` | Sign in to create your CV |
| `cv.signin.action` | Sign in |
| `cv.noProfile.title` | Build your profile first |
| `cv.noProfile.body` | Your CV is made from your Levav profile, so you type your details once and use them for every application. |
| `cv.noProfile.action` | Build my profile |
| `cv.check.title` | Make your CV stronger |
| `cv.check.done` | Your CV has everything it needs. |
| `cv.check.headline` | Add a headline that says what you do |
| `cv.check.summary` | Add a short summary about your work |
| `cv.check.phone` | Add a phone number employers can call |
| `cv.check.skills` | List at least 5 skills |
| `cv.check.experience` | Add your work experience |
| `cv.check.bullets` | Describe what you did in each job, one achievement per line |
| `cv.check.education` | Add your education or training |
| `cv.section.summary` | Profile |
| `cv.section.experience` | Experience |
| `cv.section.education` | Education and training |
| `cv.section.skills` | Skills |
| `cv.section.languages` | Languages |
| `cv.section.references` | References |
| `cv.section.contact` | Contact |
| `cv.present` | Present |
| `cv.references` | Available on request |
| `cv.employer.print` | Download CV |
| `cv.employer.back` | Back to profile |
| `cv.employer.footer` | Created by Levav from {name}'s profile. Experience and education are self-declared. Vetted means Levav checked that the profile belongs to a real person. |
| `letter.title` | Cover letter |
| `letter.subtitle` | A first draft from your profile and the job. Read it, make it yours, then save it. |
| `letter.entry` | Write a cover letter for this job |
| `letter.main.title` | Your main letter |
| `letter.main.body` | Write about yourself once. Levav adds the greeting, the job, the employer, the skills that match and the ending each time you apply. |
| `letter.main.label` | About you and your work |
| `letter.main.hint` | Do not name one employer here, because this goes to every job you choose. Between 80 and 3,000 characters. |
| `letter.main.start` | We started this from your profile. Change it until it sounds like you, then save it. |
| `letter.main.save` | Save my main letter |
| `letter.main.saved` | Saved. Every new letter now starts from this. |
| `letter.main.remove` | Remove my main letter |
| `letter.main.removed` | Removed. Letters start from your profile again. |
| `letter.main.greeting` | You seem to have typed a greeting or an ending. Levav adds both, so take yours out, or the employer sees two. |
| `letter.main.short` | Write at least 80 characters. |
| `letter.main.example` | How it will look for a job |
| `letter.main.example.role` | Job title |
| `letter.main.example.employer` | Employer name |
| `letter.main.one.title` | A letter for one job |
| `letter.main.prompt` | Write your main letter once, and Levav fits it to every job you choose. |
| `letter.main.prompt.action` | Write my main letter |
| `letter.job.heading` | The job |
| `letter.job.levav` | {role} at {employer} |
| `letter.job.employer` | Employer |
| `letter.job.role` | Job title |
| `letter.job.typed` | Not on Levav? Type the employer and job title. |
| `letter.draft` | Draft my letter |
| `letter.redraft` | Replace with a fresh draft |
| `letter.body.label` | Your letter |
| `letter.body.hint` | Levav does not store this letter, so download it before you leave. |
| `letter.copy` | Copy text |
| `letter.copied` | Copied |
| `letter.save` | Download my letter |
| `letter.matched` | Skills this job lists that are on your profile: {skills} |
| `letter.matched.none` | None of this job's listed skills are on your profile. If you have them, add them to your profile first. |
| `letter.needJob` | Add the employer and job title to draft your letter. |
| `letter.and` | and |
| `letter.d.greeting.org` | Dear {employer} hiring team, |
| `letter.d.greeting` | Dear hiring manager, |
| `letter.d.open` | I am writing to apply for the {role} role at {employer}. |
| `letter.d.experience.current` | I currently work as {title} at {organisation}, where I have been since {startYear}. |
| `letter.d.experience.past` | I worked as {title} at {organisation} from {startYear} to {endYear}. |
| `letter.d.experience.started` | I have worked as {title} at {organisation}, starting in {startYear}. |
| `letter.d.experience.year` | I worked as {title} at {organisation} in {startYear}. |
| `letter.d.did` | There I {work}. |
| `letter.d.includes` | My work there includes {work}. |
| `letter.d.included` | My work there included {work}. |
| `letter.d.responsible` | There I am responsible for {work}. |
| `letter.d.responsible.past` | There I was responsible for {work}. |
| `letter.d.also` | I have also worked as {title} at {organisation}. |
| `letter.d.also.current` | I am also {title} at {organisation}. |
| `letter.d.education.held` | I hold {qualification} from {institution}. |
| `letter.d.education.now` | I am studying for {qualification} at {institution}. |
| `letter.d.achievement` | One example of my work there: {line} |
| `letter.d.skills.matched` | My skills include {skills}, which your advert asks for. |
| `letter.d.skills.general` | My skills include {skills}. |
| `letter.d.education` | My qualifications include {qualification} from {institution}. |
| `letter.d.availability.now` | I am available to start immediately. |
| `letter.d.availability.within_month` | I can start within a month. |
| `letter.d.close` | Thank you for considering my application. I would welcome the chance to discuss how I can contribute. You can reach me on {phone} or at {email}. |
| `letter.d.close.email` | Thank you for considering my application. I would welcome the chance to discuss how I can contribute. You can reach me at {email}. |
| `letter.d.signoff` | Yours faithfully, |
## 22. The member's WRI page (PDR-0023, WP-0305)

Bands, never numbers. Every band is shown with confidence and coverage. Unmeasured dimensions say so.

| Key | Value |
|---|---|
| `wri.page.title` | Your readiness |
| `wri.page.subtitle` | What your evidence shows you can do. Your CV says what you have done; this shows what Levav has seen you do. |
| `wri.page.private` | Only you can see this. |
| `wri.entry` | My readiness |
| `wri.updating` | Updating with your latest evidence. Refresh in a moment. |
| `wri.empty.body` | Readiness is built from evidence of what you have done, never from your own description. The details on your profile are kept as a record of what you told Levav, and do not count. |
| `wri.empty.action` | Complete my profile |
| `wri.dimensions.heading` | The ten dimensions |
| `wri.dimension.critical_thinking` | Critical thinking |
| `wri.dimension.problem_solving` | Problem solving |
| `wri.dimension.initiative_ownership` | Initiative and ownership |
| `wri.dimension.reliability_execution` | Reliability and execution |
| `wri.dimension.communication` | Communication |
| `wri.dimension.collaboration_teamwork` | Collaboration and teamwork |
| `wri.dimension.adaptability_learning` | Adaptability and learning agility |
| `wri.dimension.professional_discipline` | Professional discipline |
| `wri.dimension.leadership_readiness` | Leadership readiness |
| `wri.dimension.contribution_service` | Contribution and service orientation |
| `wri.notMeasured.no_evidence` | Not measured yet |
| `wri.notMeasured.needs_time_separated_evidence` | Needs evidence from two occasions at least a week apart |
| `wri.evidenceCount` | {count} pieces of evidence |
| `wri.evidenceCount.one` | 1 piece of evidence |
| `wri.band.help` | Bands describe what your evidence shows. Competent is the expected standard for your role. Strong means you handled the complications a task introduced. Outstanding means you improved the outcome beyond what was asked. Developing means the behaviour was attempted but not yet complete. |
| `wri.model.provisional` | Levav's readiness model is in its first version. Its settings are provisional and will be reviewed as more evidence comes in. |
| `evidence.type.profile.experience_claim` | A job on your profile |
| `evidence.type.profile.education_claim` | Education on your profile |
| `evidence.type.levav28.scenario_attempt` | Levav 28 assignment |
| `evidence.type.recommendation.colleague` | Recommendation from a colleague |
| `evidence.type.review.employer` | Review from an employer |
| `evidence.status.active` | Counting |
| `evidence.status.recorded` | Kept as a record |
| `evidence.source.other` | From someone you worked with. Not verified by Levav |
| `evidence.status.pending` | Waiting for a check |
| `evidence.status.quarantined` | Under review. Not counting. |
| `evidence.rated.heading` | What counted |
| `evidence.date` | {occurredAt} |
| `dispute.pending.review` | Levav will review this. Until then it does not count towards your readiness. |
| `dispute.submit` | Submit dispute |
| `dispute.note.hint` | At least 10 characters. |
| `dispute.cancel` | Cancel |
| `dispute.visibility.levav` | Levav's reviewers will read what you write here. |
| `wri.notMeasured.needs_direct_evidence` | Needs evidence from your own work, not only recommendations |
| `evidence.visibility.private` | Only you can see this record. |
| `evidence.visibility.members` | Visible to signed-in Levav members. |
| `evidence.visibility.public` | Visible to anyone. |
| `evidence.error` | Your evidence could not load. Refresh to try again. |
| `jobs.error.DISPUTE_LIMIT` | You have filed the most disputes allowed in one day. Try again tomorrow. |

## 23. Navigation, workspace and company pages (PDR-0025)

Every link, label and claim on these surfaces points at something that works today. Nothing is described as coming, being built or in development. No team, office, partner, customer or figure appears unless it is real and the owner has supplied it (invariant 9).

| Key | Value |
|---|---|
| `nav.home` | Home |
| `nav.jobs` | Jobs |
| `nav.account` | Account |
| `nav.forTalent` | For talent |
| `nav.forEmployers` | For employers |
| `nav.about` | About |
| `nav.contact` | Contact |
| `nav.findJobs` | Find jobs |
| `nav.beFound` | Be found by employers |
| `nav.cvBuilder` | CV with Levav ID |
| `nav.requests` | Contact requests |
| `nav.hiring` | Hiring on Levav |
| `nav.browseTalent` | Browse talent |
| `nav.dashboard` | Dashboard |
| `nav.signIn` | Log in |
| `nav.getStarted` | Get started |
| `nav.signOut` | Log out |
| `nav.menu.open` | Open menu |
| `nav.menu.close` | Close menu |
| `nav.menu.label` | Menu |
| `nav.mobile.label` | Main |
| `nav.home.label` | Levav Talent Afrika, home |
| `workspace.eyebrow` | Your workspace |
| `workspace.title` | Welcome, {name} |
| `workspace.title.anonymous` | Welcome |
| `workspace.subtitle` | Your work, your practice and what to do next. |
| `workspace.loading` | Loading your workspace |
| `workspace.error.title` | We could not load your workspace |
| `workspace.error.body` | Refresh the page. If this keeps happening, log out and log in again. |
| `workspace.nav.label` | Workspace |
| `workspace.profile.title` | Your profile |
| `workspace.profile.none.body` | One profile powers your applications, your CV and being found by employers. |
| `workspace.profile.create` | Build my profile |
| `workspace.profile.edit` | Edit profile |
| `workspace.profile.hidden` | Hidden from employer search |
| `workspace.profile.visible` | Verified employers can find you |
| `workspace.next.cv` | Create your CV |
| `workspace.tools.title` | Your tools |
| `workspace.employer.title` | Your organisation |
| `workspace.employer.none` | Hiring? Register your organisation to post jobs and search vetted talent. |
| `workspace.employer.register` | Register to hire |
| `workspace.employer.jobs` | Go to your jobs |
| `workspace.signedInAs` | Signed in as {email} |
| `org.status.pending` | Waiting for a check |
| `org.status.in_review` | Being checked |
| `org.status.verified` | Verified |
| `org.status.rejected` | Not verified |
| `employers.title` | Hire people you can reach and trust. |
| `employers.body` | Post jobs free, review applicants in one place, and search vetted talent once Levav has verified your organisation. |
| `employers.post.title` | Post jobs free |
| `employers.post.body` | Posting and hiring are free during our pilot. Jobs from new organisations are checked before they go live, and applicants never pay to apply. |
| `employers.applicants.title` | Applicants in one place |
| `employers.applicants.body` | Applications arrive in your dashboard. Move each person through review, shortlist, interview and offer. |
| `employers.search.title` | Search vetted talent |
| `employers.search.body` | Verified organisations can search profiles Levav has vetted and ask to contact people. Each person decides whether to share their details. |
| `employers.quickwork.title` | Get a short task done |
| `employers.quickwork.body` | With QuickWork, you book checked talent for a few hours or a few weeks. Both sides sign the work and the price on Levav first. |
| `employers.steps.label` | How verification works |
| `employers.steps.title` | Three steps to hiring |
| `employers.step1.title` | Register your organisation |
| `employers.step1.body` | Create an account and add your organisation's details. |
| `employers.step2.title` | Levav checks your details |
| `employers.step2.body` | We confirm the organisation is real and that the person registering it can act for it. |
| `employers.step3.title` | Post and search |
| `employers.step3.body` | Verified organisations carry a clear mark on their jobs and can search vetted talent. |
| `employers.cta.title` | Register your organisation |
| `employers.cta.body` | Create a Levav account first, then add your organisation. |
| `employers.cta.signup` | Create an account |
| `employers.cta.signin` | Log in |
| `employers.loading` | Loading your organisation |
| `employers.status.pending.title` | We are checking your organisation |
| `employers.status.pending.body` | Levav is checking the details you sent. You can post jobs now; they are checked before they go live. |
| `employers.status.verified.title` | Your organisation is verified |
| `employers.status.verified.body` | Your jobs carry the verified mark, and you can search vetted talent. |
| `employers.status.rejected.title` | We could not verify your organisation |
| `employers.status.rejected.body` | Contact Levav to find out why and what to send. |
| `employers.status.jobs` | Go to your jobs |
| `employers.status.talent` | Browse talent |
| `employers.status.contact` | Contact Levav |
| `employers.form.title` | Register your organisation |
| `employers.form.subtitle` | Levav uses these details to check that your organisation is real. |
| `employers.form.step.business` | Organisation |
| `employers.form.step.contact` | Contact person |
| `employers.form.step.of` | Step {step} of 2 |
| `employers.form.business.title` | About your organisation |
| `employers.form.contact.title` | Who Levav should check with |
| `employers.form.optional` | optional |
| `employers.form.name` | Organisation name |
| `employers.form.regNo` | Business registration number |
| `employers.form.industry` | Industry |
| `employers.form.industry.none` | Choose an industry |
| `employers.form.size` | Number of employees |
| `employers.form.size.none` | Choose a size |
| `employers.form.website` | Website |
| `employers.form.description` | What your organisation does |
| `employers.form.address` | Business address |
| `employers.form.city` | Town or city |
| `employers.form.country` | Country |
| `employers.form.contactName` | Full name |
| `employers.form.contactTitle` | Job title |
| `employers.form.contactEmail` | Work email |
| `employers.form.contactPhone` | Phone number |
| `employers.form.next` | Next: contact person |
| `employers.form.back` | Back |
| `employers.form.submit` | Send for checking |
| `employers.form.submitting` | Sending… |
| `employers.form.error.name` | Enter your organisation's name. |
| `employers.form.error.industry` | Choose an industry. |
| `employers.form.error.size` | Choose a size. |
| `employers.form.error.website` | Enter the full web address, starting with https:// |
| `employers.form.error.contactName` | Enter the contact person's full name. |
| `employers.form.error.contactTitle` | Enter their job title. |
| `employers.form.error.contactEmail` | Enter a work email address. |
| `employers.form.error.CONFLICT` | You already belong to an organisation on Levav. |
| `employers.form.error.generic` | We could not send your details. Check your connection and try again. |
| `employers.status.rejected.bodyNoContact` | Levav could not verify your organisation from the details you sent. |
| `about.eyebrow` | About Levav |
| `about.title` | Prove what you can do. |
| `about.body` | A job advert is only the start. Levav helps people in Zambia get ready for work, show what they can do and get hired, and helps employers find people who are ready. |
| `about.today.label` | What makes Levav different |
| `about.today.28.title` | Levav 28 |
| `about.today.28` | Practise the hard moments of a job before you meet them, and get coached on every decision. |
| `about.today.profiles.title` | Levav ID |
| `about.today.profiles` | One professional identity that Levav checks and verified employers can find. Your contact details stay private until you agree. |
| `about.today.quickwork.title` | QuickWork |
| `about.today.quickwork` | Short pieces of paid work, agreed and signed on Levav. For people with open time, and businesses that cannot hire full time. |
| `about.today.cv.title` | One CV, many jobs |
| `about.today.cv` | Build your CV once, and get a letter to start from for each job that fits you. |
| `about.today.wri.title` | Workforce Readiness Index |
| `about.today.wri` | How a person works, shown by evidence and not by their own description. It is new and is not measuring anyone yet. |
| `about.today.jobs.title` | Open jobs across Zambia |
| `about.today.jobs` | Free to search, free to apply, and sent to your email if you want them. |
| `about.rules.label` | What we will not do |
| `about.rules.fees` | Charge anyone to apply for a job. |
| `about.rules.data` | Share a person's phone number or email without their agreement. |
| `about.rules.invent` | Invent figures, salaries or reviews. |
| `about.cta` | Find jobs |
| `contact.eyebrow` | Contact |
| `contact.title` | Get help with Levav |
| `contact.body` | Tell us what you need and we will reply by email. |
| `contact.email.label` | Email |
| `contact.email.action` | Write to us |
| `contact.office.title` | Our office |
| `contact.office.owner` | Levav Talent is a product of Créer Afrika. |
| `contact.office.address` | First Floor, Sunshare Tower, Plot No. 15584/1, Katima Mulilo Road, Olympia, Lusaka, Zambia |
| `contact.seekers.title` | Looking for work |
| `contact.seekers.body` | Most answers are in My jobs and your profile. Start there. |
| `contact.employers.title` | Hiring |
| `contact.employers.body` | Register your organisation to post jobs and search vetted talent. |

## 24. Start from your CV (PDR-0026)

Shown only when the CV reader is configured on the server. Levav reads the CV and proposes details; nothing reaches the profile until the member saves it (PDR-0016). The file is not kept.

| Key | Value |
|---|---|
| `cvImport.title` | Start from your CV |
| `cvImport.body` | Upload your CV and Levav fills in your profile for you to check. The text is read by an AI service outside Zambia, after we remove phone numbers, email addresses and NRC numbers. Nothing is added until you save it, and your file is not kept. |
| `cvImport.choose` | Choose a CV file |
| `cvImport.hint` | PDF or Word, up to 2 MB. |
| `cvImport.reading` | Reading your CV… |
| `cvImport.done` | Your CV has been read. Check each detail below, then save. |
| `cvImport.remaining` | {count} reads left today |
| `cvImport.remaining.one` | 1 read left today |
| `cvImport.remaining.none` | No reads left today. Try again tomorrow. |
| `cvImport.basics.applied` | Details from your CV are filled in below where your profile was empty. Check them, then save. |
| `cvImport.suggestions.title` | From your CV |
| `cvImport.suggestions.body` | Check each entry, correct anything wrong, then save it. |
| `cvImport.suggestions.review` | Check and add |
| `cvImport.suggestions.dismiss` | Skip |
| `cvImport.suggestions.missingYear` | Add the start year |
| `cvImport.error.CV_IMPORT_LIMIT` | You have used today's CV reads. Try again tomorrow. |
| `cvImport.error.CV_TOO_LARGE` | That file is over 2 MB. |
| `cvImport.error.CV_WRONG_TYPE` | That file is not a PDF or Word document. |
| `cvImport.error.CV_NO_TEXT` | This CV looks like a scanned picture, so there is no text to read. Upload the original PDF or Word file, or fill in your profile below. |
| `cvImport.error.CV_UNREADABLE` | We could not open that file. Try saving it again as a PDF. |
| `cvImport.error.CV_READ_FAILED` | We could not read this CV clearly. Try again, or fill in your profile below. |
| `cvImport.error.AI_PROVIDER_ERROR` | The CV reader is not responding. Try again in a few minutes. |
| `cvImport.error.AI_UNAVAILABLE` | The CV reader is switched off at the moment. Fill in your profile below. |

## 25. Admin overview (PDR-0027)

The first tab of the admin desk. Live counts from the database; nothing estimated except the CV reader's cost, which is labelled as an estimate.

| Key | Value |
|---|---|
| `admin.tab.overview` | Overview |
| `admin.overview.title` | What is happening on Levav |
| `admin.overview.updated` | Counted {time} |
| `admin.overview.refresh` | Count again |
| `admin.overview.error` | We could not load the overview. Count again in a moment. |
| `admin.overview.people` | People |
| `admin.overview.people.total` | Accounts |
| `admin.overview.people.week` | {count} joined in the last 7 days |
| `admin.overview.talent` | Talent profiles |
| `admin.overview.talent.waiting` | Waiting for vetting |
| `admin.overview.talent.vetted` | Vetted |
| `admin.overview.talent.draft` | Started, not sent for vetting |
| `admin.overview.talent.rejected` | Not vetted |
| `admin.overview.orgs` | Employers |
| `admin.overview.orgs.waiting` | Waiting for verification |
| `admin.overview.orgs.verified` | Verified |
| `admin.overview.jobs` | Jobs |
| `admin.overview.jobs.open` | Open now |
| `admin.overview.jobs.waiting` | Posted by employers, waiting for review |
| `admin.overview.adverts` | Adverts Levav found |
| `admin.overview.adverts.waiting` | Waiting for you to approve |
| `admin.overview.adverts.note` | Nothing goes on the site until you approve it. |
| `admin.overview.applications` | Applications |
| `admin.overview.applications.total` | All time |
| `admin.overview.applications.week` | {count} in the last 7 days |
| `admin.overview.contact` | Contact requests |
| `admin.overview.contact.waiting` | Waiting for the person to answer |
| `admin.overview.contact.accepted` | Accepted |
| `admin.overview.ai` | AI service |
| `admin.overview.ai.reads` | CV read attempts, last 30 days |
| `admin.overview.ai.scout` | Job scout checks and reads, last 30 days |
| `admin.overview.ai.cost` | Estimated cost: {month} in 30 days · {total} in all |
| `admin.overview.act` | Review now |

## 26. Job scout (PDR-0028)

Admin desk only. Levav reads vacancy pages from sources the admin controls; every listing is checked and published by an admin.

| Key | Value |
|---|---|
| `admin.tab.scout` | Jobs from the internet |
| `scout.title` | Find real vacancies |
| `scout.body` | Levav reads vacancy pages from the sources below and drafts each advert for you. Nothing goes live until you check it and publish it. Only admins see where an advert was found. |
| `scout.remaining` | Left today: {checks} checks, {reads} reads |
| `scout.loading` | Loading the job scout |
| `scout.loadError` | The job scout could not load. Refresh the page in a moment. |
| `scout.unavailable` | The job scout needs the AI service, which is switched off at the moment. You can still add jobs by hand in "Add a vacancy". |
| `scout.paste.label` | Vacancy link |
| `scout.paste.hint` | Paste the address of one advert, or of a page listing several posts. Job pages on Greenhouse, Lever, SmartRecruiters and Workable are read straight from the employer's own system. |
| `scout.paste.submit` | Read advert |
| `scout.sources.title` | Sources |
| `scout.sources.empty` | No sources yet. Add the vacancy page of a job board, employer, government body or NGO. |
| `scout.source.kind.board` | Job board |
| `scout.source.kind.employer` | Employer |
| `scout.source.kind.government` | Government |
| `scout.source.kind.ngo` | NGO or UN |
| `scout.source.never` | Not checked yet |
| `scout.source.checked` | Checked {time} · {count} new |
| `scout.source.paused` | Paused |
| `scout.source.check` | Check for new vacancies |
| `scout.source.readPage` | Read this page |
| `scout.source.pause` | Pause |
| `scout.source.resume` | Resume |
| `scout.add.title` | Add a source |
| `scout.add.name` | Name |
| `scout.add.kind` | Type |
| `scout.add.url` | Vacancy page address |
| `scout.add.submit` | Add source |
| `scout.results.title` | New adverts on {source} |
| `scout.results.empty` | No new adverts on this page. {count} already listed on Levav. |
| `scout.results.read` | Read advert |
| `scout.drafts.title` | Drafts from {source} |
| `scout.drafts.none` | This page does not advertise a vacancy that Levav could read. Open it yourself, or add the job by hand. |
| `scout.drafts.alreadyListed` | This advert is already listed on Levav. |
| `scout.drafts.closed` | Closing date has passed |
| `scout.drafts.review` | Check and publish |
| `scout.drafts.hide` | Hide form |
| `scout.drafts.published` | Published |
| `scout.drafts.open` | Open the advert |
| `scout.warning.employer_not_found` | Check the employer: the name was not found on the page. |
| `scout.warning.salary_check` | The advert mentions pay. Levav never copies pay figures, so check the advert and add the salary yourself if you want it shown. |
| `scout.warning.summary_short` | The description is short. Add a sentence or two before publishing. |
| `scout.warning.closing_date_unclear` | Check the closing date on the advert. |
| `scout.warning.apply_email_check` | Several email addresses are on the page. Check this is the one for applications. |
| `scout.warning.apply_method_unknown` | The advert does not say clearly how to apply. Applicants will be sent to the advert page. |
| `scout.warning.fields_defaulted` | Some details were not clear and have default values. Check the category, type and level. |
| `scout.warning.open_to_all` | Check that this job is open to everyone. These words may choose people by who they are: “{words}”. If they do, skip the job. |
| `scout.warning.place_check` | Check the place: this job may not be in Zambia. |
| `scout.error.SCOUT_LIMIT` | You have used today's reads. Try again tomorrow. |
| `scout.error.SCOUT_FETCH_BAD_URL` | That is not a web page address Levav can read. |
| `scout.error.SCOUT_FETCH_BLOCKED_HOST` | That address is not a public web page. |
| `scout.error.SCOUT_FETCH_TOO_MANY_REDIRECTS` | That page redirects too many times. Open it and copy the final address. |
| `scout.error.SCOUT_FETCH_TOO_LARGE` | That page is too large to read. |
| `scout.error.SCOUT_FETCH_TIMEOUT` | That page took too long to answer. Try again later. |
| `scout.error.SCOUT_FETCH_HTTP_ERROR` | That page could not be opened. It may have moved or been taken down. |
| `scout.error.SCOUT_FETCH_WRONG_TYPE` | Levav can read web pages, text and PDF files only. |
| `scout.error.SCOUT_FETCH_NETWORK` | That site could not be reached. Try again later. |
| `scout.error.SCOUT_NO_TEXT` | That page has no text to read. It may be a picture of the advert. |
| `scout.error.SCOUT_READ_FAILED` | Levav could not read that page clearly. Open it and add the job by hand. |
| `scout.error.SCOUT_SOURCE_PAUSED` | This source is paused. Resume it first. |
| `scout.error.SCOUT_SOURCE_EXISTS` | That vacancy page is already a source. |
| `scout.error.AI_PROVIDER_ERROR` | The AI service is not responding. Try again in a few minutes. |
| `scout.error.DRAFT_DECIDED` | Another admin has already decided on this draft. Refresh the page. |
| `scout.error.AI_UNAVAILABLE` | The AI service is switched off at the moment. |

## 27. Listing freshness (PDR-0029)

Admin desk, curated listings. Levav re-reads each original advert every day and closes a listing only when its closing date has passed or the advert has been taken down.

| Key | Value |
|---|---|
| `jobs.admin.curated.checked` | Original advert checked {time} |
| `jobs.admin.curated.notChecked` | Original advert not checked yet |
| `jobs.admin.curated.missing` | The original advert was not found on {time}. If it is still missing tomorrow, the listing closes. |
| `jobs.admin.curated.unreachable` | Could not reach the original advert on {time}. Open it to check it is still live. |
| `jobs.admin.autoClosed.AUTO_CLOSED_CLOSING_DATE` | Closed automatically: the closing date passed |
| `jobs.admin.autoClosed.AUTO_CLOSED_ADVERT_MISSING` | Closed automatically: the original advert was taken down |

## 28. Morning scout (PDR-0030)

Admin desk, Jobs from the internet. Every morning Levav checks the sources and reads new adverts into drafts; an admin publishes or skips each one.

| Key | Value |
|---|---|
| `scout.queue.title` | Waiting for you ({count}) |
| `scout.queue.body` | Every morning Levav checks your sources and reads new adverts into drafts. Check each one and publish it, or skip it. Nothing goes live on its own. |
| `scout.ready.title` | {count} jobs are ready to publish |
| `scout.ready.title.one` | 1 job is ready to publish |
| `scout.ready.body` | Levav found nothing to check on these: the employer and the way to apply were clear. Look through the list, then publish them together. The rest stay below for you to check one by one. |
| `scout.ready.noDate` | No closing date given |
| `scout.ready.list` | Jobs ready to publish |
| `scout.ready.action` | Publish these {count} jobs |
| `scout.ready.action.one` | Publish this job |
| `scout.ready.done` | Published: {published}. Left for you to check: {left}. |
| `scout.queue.reading` | {count} new adverts found. Levav reads them in the next morning runs. |
| `scout.queue.reading.one` | 1 new advert found. Levav reads it in the next morning run. |
| `scout.queue.empty` | Nothing waiting. New drafts appear here after the morning run. |
| `scout.queue.runNow` | Run the scout now |
| `scout.queue.ranRead` | Done: {count} new drafts are ready to check. |
| `scout.queue.ranRead.one` | Done: 1 new draft is ready to check. |
| `scout.queue.ranDiscover` | Done: {count} new adverts found. Press again to read them. |
| `scout.queue.ranDiscover.one` | Done: 1 new advert found. Press again to read it. |
| `scout.queue.ranNone` | Done: no new adverts on the sources checked. |
| `scout.source.failed` | Could not read it on {time}. See why below. |
| `scout.queue.ranIdle` | Done: every source was already checked today. |
| `scout.queue.ranNoSources` | No sources are switched on. Add or resume a source first. |
| `scout.queue.queuedTitle` | Adverts waiting to be read ({count}) |
| `scout.queue.loading` | Loading the queue… |
| `jobs.error.ALREADY_PUBLISHED` | This post from this advert is already live on Levav. |
| `jobs.error.DRAFT_DECIDED` | Another admin has already decided on this draft. Refresh the page. |
| `scout.queue.skip` | Skip |
| `scout.queue.failed` | Levav could not read this advert. Open it to check it yourself. |
| `scout.queue.failedTitle` | Adverts Levav could not read ({count}) |
| `scout.source.feed` | Feed |
| `scout.add.listing` | How Levav reads it |
| `scout.add.listing.page` | Web page |
| `scout.add.listing.feed` | RSS or Atom feed |
| `scout.add.jobsOnly` | Every item in this feed is a job advert |
| `scout.error.SCOUT_ROBOTS_DISALLOWED` | This site asks automated readers not to visit that page, so Levav will not read it. Open it yourself instead. |
| `scout.error.SCOUT_NOT_A_FEED` | That address is not an RSS or Atom feed. Add it as a web page instead. |
| `scout.error.SCOUT_NO_VACANCY` | Levav read this page but found no vacancy on it. |
| `scout.error.SCOUT_LEFT_OUT` | This job is in alcohol or gambling, so Levav left it out. |
| `scout.error.ALREADY_LISTED` | This advert is already listed on Levav. |

## 29. Your matches (PDR-0031)

The member's matches page and its dashboard panel. Each match says why it fits and what is worth knowing. There is no percentage or score anywhere.

| Key | Value |
|---|---|
| `matches.nav` | Your matches |
| `matches.title` | Your matches |
| `matches.subtitle` | Open jobs that fit your profile, and why each one fits. |
| `matches.loading` | Finding your matches… |
| `matches.count` | {count} open jobs fit your profile. |
| `matches.count.one` | 1 open job fits your profile. |
| `matches.count.capped` | {count} open jobs fit your profile. These are the closest {shown}. |
| `matches.noProfile.title` | Create your profile to see your matches |
| `matches.noProfile.body` | Levav matches open jobs to the role, skills and place on your profile. |
| `matches.noProfile.action` | Create your profile |
| `matches.thin.title` | Add your role or skills to see matches |
| `matches.thin.body` | Your profile has no role, skills or experience yet, so there is nothing to match on. |
| `matches.thin.action` | Edit your profile |
| `matches.empty.title` | No open jobs match your profile yet |
| `matches.empty.body` | New jobs are added every morning. You can also browse every open job. |
| `matches.empty.action` | Browse all jobs |
| `matches.better` | Adding skills and experience to your profile gives you better matches. |
| `matches.better.action` | Edit your profile |
| `matches.why` | Why it fits |
| `matches.notes` | Worth knowing |
| `matches.reason.role` | It is for the role on your profile: {role}. |
| `matches.reason.field` | It is in your field: {field}. |
| `matches.reason.experience` | You have worked as {title}. |
| `matches.reason.skills` | Skills it asks for that are on your profile: {skills}. |
| `matches.reason.level` | It is at your level: {level}. |
| `matches.reason.place` | It is in {province}, where you are. |
| `matches.reason.remote` | It can be done remotely. |
| `matches.note.missingSkills` | Skills it asks for that are not on your profile: {skills}. |
| `matches.note.level` | It is advertised for a different level: {level}. |
| `matches.note.elsewhere` | It is in {place}. |
| `matches.view` | View the job |
| `matches.dashboard.title` | Your matches |
| `matches.dashboard.none` | No matches yet. New jobs are added every morning. |
| `matches.dashboard.all` | See all your matches |

## 30. The Levav Pledge (PDR-0032)

A mindset pledge for talent: everyone with a talent profile signs it once, before using their workspace. Employers and QuickWork clients do not sign. The wording is the owner's own text, used verbatim (13 Dec 2026). Changing it means a new `PLEDGE_VERSION`, and talent sign again.

| Key | Value |
|---|---|
| `pledge.kicker` | Grow Zambia |
| `pledge.title` | The Levav Pledge |
| `pledge.tagline` | Changing the narrative. Building the future. |
| `pledge.belief1` | I believe in Zambia. I believe in Africa. I believe in my ability to contribute to its growth and development. |
| `pledge.belief2` | I understand that the growth and development of my country depend, in part, on who I become, how I think, how I work and what I contribute. |
| `pledge.belief3` | I have a responsibility to become the best version of myself, not only for my own success but for the advancement of my community, my country and my continent. |
| `pledge.lead` | With this understanding, I make the following commitments: |
| `pledge.item1.title` | I refuse to become a statistic. |
| `pledge.item1.body` | I will not allow negative perceptions about Africa, my background or my circumstances to define who I become. I choose to be part of the evidence that changes the narrative. |
| `pledge.item2.title` | I embrace a strong work culture. |
| `pledge.item2.body` | I am diligent, disciplined, dependable and productive. I do not need someone watching over me to do what is right or give my best. Excellence is a personal conviction. |
| `pledge.item3.title` | I take responsibility for my becoming. |
| `pledge.item3.body` | My growth is my responsibility. I will intentionally invest in my knowledge, skills, character and abilities. I will not wait for someone else to develop me. |
| `pledge.item4.title` | I put my hands and my mind to work. |
| `pledge.item4.body` | I will use my intelligence, creativity, skills and physical abilities to their fullest potential. I take pride in honest work and recognise every responsibility as an opportunity to make a meaningful contribution. |
| `pledge.item5.title` | I take responsibility for my thinking. |
| `pledge.item5.body` | I will think deeply, ask questions, investigate facts and seek understanding. I will challenge my own assumptions and develop the ability to think independently and make informed decisions. |
| `pledge.item6.title` | I am a solution. |
| `pledge.item6.body` | When I encounter a problem, I will ask myself what I can do about it. I will develop the courage to take initiative, bring forward ideas and contribute to finding solutions. |
| `pledge.item7.title` | I refuse to settle for mediocrity. |
| `pledge.item7.body` | I will not accept poor standards because they have become common. Whatever my hands find to do, I will do to the best of my ability. I want my work to reflect the quality of the person I am becoming. |
| `pledge.item8.title` | I create value. |
| `pledge.item8.body` | I understand that my workplace should benefit from my presence. Beyond my qualifications and working hours, I bring my thinking, creativity, energy and commitment to making things better. |
| `pledge.item9.title` | I respect time and honour my commitments. |
| `pledge.item9.body` | I understand that my actions affect other people’s progress. I will be punctual, keep my word, respect deadlines, communicate responsibly and finish what I start. |
| `pledge.item10.title` | I hold myself accountable. |
| `pledge.item10.body` | I will take responsibility for my decisions, my mistakes and my performance. I will welcome correction, learn from feedback and have the humility to acknowledge where I need to improve. |
| `pledge.item11.title` | I never stop learning. |
| `pledge.item11.body` | My education does not end with a certificate, diploma or degree. I will remain curious, develop new skills, embrace technology and prepare myself for the opportunities and challenges of tomorrow. |
| `pledge.item12.title` | I am a person of integrity. |
| `pledge.item12.body` | My word must carry weight. I will be honest, trustworthy and responsible with the information, opportunities and resources entrusted to me. I will not compromise my character for personal gain. |
| `pledge.item13.title` | I hold myself to a global standard. |
| `pledge.item13.body` | I am proud of where I come from, but I will not place geographical limitations on my competence or ambition. I will develop the knowledge, skills and professional standards that enable me to contribute anywhere in the world. |
| `pledge.item14.title` | I contribute to the growth of others. |
| `pledge.item14.body` | I will share what I know, learn from those around me and contribute to an environment where others can thrive. My success should create opportunities for others to succeed. |
| `pledge.item15.title` | I am a nation-builder. |
| `pledge.item15.body` | I understand that the development of Zambia and Africa is also my responsibility. Every problem I solve, every skill I develop, every honest transaction and every task I perform with excellence contributes to that development. |
| `pledge.declaration.title` | My Declaration |
| `pledge.declaration.line1` | I refuse to become a statistic. |
| `pledge.declaration.line2` | I refuse to inherit a culture of complacency or pass it on to another generation. |
| `pledge.declaration.line3` | I choose to think better, work better and become better. |
| `pledge.declaration.line4` | I choose to be the best of what I am capable of becoming. |
| `pledge.declaration.line5` | I pledge to contribute meaningfully and make a lasting impact. |
| `pledge.declaration.line6` | I will use my hands and my mind to the best of my abilities to advance my workplace, my community, my country and Africa at large. |
| `pledge.declaration.line7` | I take pride in my work. I take ownership of my growth. I take responsibility for my contribution. |
| `pledge.declaration.line8` | My becoming is my responsibility. |
| `pledge.declaration.line9` | My excellence is my contribution. |
| `pledge.declaration.line10` | My work is part of Africa’s transformation. |
| `pledge.declaration.line11` | I am an African. |
| `pledge.declaration.line12` | I am changing the narrative. |
| `pledge.declaration.line13` | I am building the future. |
| `pledge.declaration.line14` | I am building the intelligent workforce of tomorrow, today. |
| `pledge.closing.name` | Levav Talent Afrika |
| `pledge.closing.line` | Building the Intelligent Workforce of Tomorrow, Today. |
| `pledge.before` | Type your name and tick the box to make the pledge. |
| `pledge.preamble` | Before you set up your profile, make the Levav Pledge. |
| `pledge.preamble.existing` | Before you continue, make the Levav Pledge. |
| `pledge.preamble.how` | You will go through {count} commitments, one at a time. Read each one and confirm it. Then you sign your declaration. |
| `pledge.begin` | Begin the pledge |
| `pledge.step` | Commitment {n} of {total} |
| `pledge.question` | Do you commit to this? |
| `pledge.commit` | Yes, I commit |
| `pledge.back` | Back |
| `pledge.lastStep` | Last step: your declaration |
| `pledge.readAll` | Read the full pledge |
| `pledge.name.label` | Your full name |
| `pledge.name.help` | Type your name to sign. |
| `pledge.accept` | I make this pledge. |
| `pledge.submit` | Sign the pledge |
| `pledge.signing` | Signing… |
| `pledge.signed` | Signed by {name} on {date}. |
| `pledge.continue` | Continue |
| `pledge.note` | The pledge is a commitment to a standard. It is not a contract, and signing it does not change your readiness index. |
| `pledge.loading` | Loading the pledge… |
| `pledge.error.name` | Type your full name to sign. |
| `pledge.error.accept` | Tick the box to make the pledge. |
| `pledge.error.PLEDGE_CHANGED` | The pledge has just been updated. Reload this page to read the new wording, then sign. |
| `pledge.reload` | Reload the page |
| `pledge.nav` | The Levav Pledge |
| `jobs.error.PLEDGE_REQUIRED` | Make the Levav Pledge before you set up your profile. |

## 31. QuickWork, step 1 (PDR-0033)

QuickWork pages: talent cards, availability and tasks. "Capable and available. Not idle." Paid work, never volunteering (IMPACT-002). Talent cards never show earnings or an "online" dot.

| Key | Value |
|---|---|
| `nav.quickwork` | QuickWork |
| `jobs.error.INTERNAL_ERROR` | Something went wrong on our side. Try again in a moment. |
| `quickwork.title` | QuickWork |
| `quickwork.tagline` | Capable and available. Not idle. |
| `quickwork.intro` | You may not be ready to pay a salary for five months, but you can pay for two days of good work. Startups and small businesses use QuickWork to find verified Levav talent, agree one piece of work and sign for it here. |
| `quickwork.tab.talent` | Find talent |
| `quickwork.tab.post` | Post a task |
| `quickwork.tab.mine` | My availability |
| `quickwork.tab.tasks` | Open tasks |
| `quickwork.filter.category` | Type of work |
| `quickwork.filter.work` | What kind of work? |
| `quickwork.filter.work.help` | For example: tailoring. We look in every type of work. |
| `quickwork.filter.province` | Province |
| `quickwork.filter.any` | Any |
| `quickwork.filter.remote` | Remote only |
| `quickwork.loading` | Loading… |
| `quickwork.count` | {count} talent available |
| `quickwork.count.one` | 1 talent available |
| `quickwork.empty.talent` | No talent match these filters yet. Try another type of work or province. |
| `quickwork.more` | Show more |
| `quickwork.card.verified` | Verified |
| `quickwork.card.new` | New on QuickWork |
| `quickwork.card.free` | Free |
| `quickwork.card.onSite` | On site |
| `quickwork.card.remote` | Remote |
| `quickwork.card.from` | From {date} |
| `quickwork.card.until` | Until {date} |
| `quickwork.card.hours` | {min}–{max} hours a job |
| `quickwork.rate.hour` | K{amount} an hour |
| `quickwork.rate.day` | K{amount} a day |
| `quickwork.rate.job` | K{amount} a job |
| `quickwork.day.mon` | Mon |
| `quickwork.day.tue` | Tue |
| `quickwork.day.wed` | Wed |
| `quickwork.day.thu` | Thu |
| `quickwork.day.fri` | Fri |
| `quickwork.day.sat` | Sat |
| `quickwork.day.sun` | Sun |
| `quickwork.listing.heading` | Your availability |
| `quickwork.listing.body` | Tell businesses what you do, when you are free and your rate. You can pause it at any time. |
| `quickwork.listing.offer` | What you offer |
| `quickwork.listing.offer.help` | One line, for example "Bookkeeping for small businesses". |
| `quickwork.listing.category` | Type of work |
| `quickwork.listing.categoryDetail` | What kind of work is it? |
| `quickwork.listing.categoryDetail.help` | For example: tailoring, catering or photography. |
| `quickwork.listing.skills` | Skills |
| `quickwork.listing.skills.help` | Separate skills with commas. |
| `quickwork.listing.windows` | When you are free |
| `quickwork.listing.windows.help` | Add the days and times you can work each week. |
| `quickwork.listing.addWindow` | Add a time |
| `quickwork.listing.removeWindowN` | Remove time {n}, {time} |
| `quickwork.listing.day` | Day |
| `quickwork.listing.from` | From |
| `quickwork.listing.to` | To |
| `quickwork.listing.availableFrom` | Available from (optional) |
| `quickwork.listing.availableUntil` | Available until (optional) |
| `quickwork.listing.rate` | Your rate (kwacha) |
| `quickwork.listing.rateUnit` | Per |
| `quickwork.unit.hour` | Hour |
| `quickwork.unit.day` | Day |
| `quickwork.unit.job` | Job |
| `quickwork.listing.minHours` | Fewest hours a job (optional) |
| `quickwork.listing.maxHours` | Most hours a job (optional) |
| `quickwork.listing.where` | Where you can work |
| `quickwork.listing.onSite` | On site |
| `quickwork.listing.remote` | Remote |
| `quickwork.listing.province` | Province |
| `quickwork.listing.town` | Area or town (optional) |
| `quickwork.listing.save` | Save my availability |
| `quickwork.listing.saving` | Saving… |
| `quickwork.listing.saved` | Saved. Businesses can now see your card. |
| `quickwork.listing.savedHidden` | Saved. Your card is paused or past its end date, so businesses cannot see it yet. |
| `quickwork.listing.active` | Your card is visible to businesses. |
| `quickwork.listing.paused` | Your card is paused. Businesses cannot see it. |
| `quickwork.listing.pause` | Pause my card |
| `quickwork.listing.resume` | Show my card again |
| `quickwork.standing.QW_NEEDS_PROFILE` | QuickWork is for verified Levav talent. Set up your talent profile first. |
| `quickwork.standing.QW_NEEDS_PROFILE.action` | Set up my profile |
| `quickwork.standing.QW_NEEDS_VETTING` | Your profile is not verified yet. Once Levav has verified it, you can list your time here. |
| `quickwork.standing.QW_NEEDS_VETTING.action` | View my profile |
| `quickwork.standing.PLEDGE_REQUIRED` | Make the Levav Pledge to take part in QuickWork. |
| `quickwork.standing.PLEDGE_REQUIRED.action` | Make the pledge |
| `quickwork.task.heading` | Post a task |
| `quickwork.task.body` | Describe the work, when and where it happens, your budget and what counts as done. Verified talent will see it. |
| `quickwork.task.title` | Task title |
| `quickwork.task.title.help` | For example "Balance our restaurant's books for November". |
| `quickwork.task.details` | What needs doing |
| `quickwork.task.doneMeans` | What counts as done |
| `quickwork.task.doneMeans.help` | For example "A balanced ledger and a one-page summary". |
| `quickwork.task.category` | Type of work |
| `quickwork.task.where` | Where |
| `quickwork.task.remote` | It can be done remotely |
| `quickwork.task.province` | Province |
| `quickwork.task.provinceChoose` | Choose a province |
| `quickwork.field.summary` | Some details need fixing. Each one is marked above. |
| `quickwork.field.required` | Fill this in. |
| `quickwork.field.categoryDetail` | Say what kind of work it is. |
| `quickwork.field.details` | Describe the task in at least 20 characters. |
| `quickwork.field.doneMeans` | Say what done looks like in at least 10 characters. |
| `quickwork.field.amount` | Enter an amount in kwacha, with up to two decimals. |
| `quickwork.field.hours` | Enter whole hours from 1 to 744. |
| `quickwork.field.hoursOrder` | Most hours must be the same as or more than fewest hours. |
| `quickwork.field.timeOrder` | The end time must be after the start time. |
| `quickwork.field.dateOrder` | The end date must be on or after the start date. |
| `quickwork.field.pastDate` | Choose today or a later date. |
| `quickwork.field.date` | Enter a real date between 2000 and 2100. |
| `quickwork.field.skills` | List up to 12 skills, each up to 60 characters. |
| `quickwork.field.where` | Choose on site, remote or both. |
| `quickwork.field.provinceOnSite` | Choose the province where you can work on site. |
| `quickwork.field.provinceTask` | Choose a province, or tick that the work can be done remotely. |
| `quickwork.task.town` | Area or town (optional) |
| `quickwork.task.startsOn` | Start date |
| `quickwork.task.hours` | Hours needed |
| `quickwork.task.budget` | Budget (kwacha) |
| `quickwork.task.budgetUnit` | Per |
| `quickwork.task.submit` | Post the task |
| `quickwork.task.posting` | Posting… |
| `quickwork.task.posted` | Posted. Verified talent can now see it. |
| `quickwork.task.mine` | Your tasks |
| `quickwork.task.none` | You have not posted a task yet. |
| `quickwork.task.close` | Close this task |
| `quickwork.task.status.open` | Open |
| `quickwork.task.status.closed` | Closed |
| `quickwork.task.when` | Starts {date} · {hours} hours |
| `quickwork.task.budgetLine` | Budget: {amount} |
| `quickwork.task.done` | Done means: {text} |
| `quickwork.tasks.heading` | Open tasks |
| `quickwork.tasks.empty` | No open tasks match these filters yet. |
| `quickwork.tasks.count` | {count} open tasks |
| `quickwork.tasks.count.one` | 1 open task |
| `quickwork.error.QW_TOO_MANY_TASKS` | You have 20 open tasks. Close one before posting another. |
| `quickwork.error.invalid` | Some details are missing or not valid. Check the form and try again. |

## 32. Talent photo (PDR-0035)

| Key | Text |
|---|---|
| `photo.heading` | Your photo |
| `photo.body` | A clear, recent photo of your face helps businesses recognise you. Choose one from your phone or computer and it saves straight away. |
| `photo.rules` | Just you, facing the camera, in good light. No logos, groups or filters. |
| `photo.privacy` | Only signed-in members who can see your card will see your photo. We remove location and camera details from it. |
| `photo.choose` | Choose a photo |
| `photo.chooseAnother` | Choose another |
| `photo.uploading` | Saving your photo… |
| `photo.preview` | This is how your photo will look. |
| `photo.notSaved` | This photo is not saved yet. |
| `photo.current` | Your current photo |
| `photo.none` | You have not added a photo. Others see your initials. |
| `photo.status.pending` | Waiting for Levav to check it. Others see your initials until then. |
| `photo.status.approved` | Approved. It shows on your card. |
| `photo.status.approvedHidden` | Approved. It will show once your card is visible to businesses. |
| `photo.status.rejected` | Not approved: {note} Choose another photo. |
| `photo.remove` | Remove photo |
| `photo.remove.confirm` | Remove your photo? Others will see your initials. |
| `photo.remove.yes` | Yes, remove it |
| `photo.remove.no` | Keep it |
| `photo.removed` | Your photo is removed. |
| `photo.needsProfile` | Set up your talent profile first, then add your photo. |
| `photo.error.read` | We could not read that photo. Try a JPG or PNG photo. |
| `photo.error.closed` | Your phone closed this page before the photo was saved. Try again, or pick a photo you have already taken. |
| `photo.error.PHOTO_NOT_AN_IMAGE` | That file is not a photo we can use. Try a JPG or PNG photo. |
| `photo.error.PHOTO_TOO_SMALL` | That photo is too small. Choose one at least 96 pixels on each side. |
| `photo.error.PHOTO_TOO_LARGE` | That photo is too large. Choose one under 3 MB. |
| `photo.error.PHOTO_TOO_SOON` | Wait a few seconds, then try again. |
| `photo.error.generic` | We could not save your photo. Check your connection and try again. |
| `photo.error.load` | We could not load your photo details. Check your connection and try again. |
| `photo.retry` | Try again |
| `photo.admin.error` | We could not load the photos waiting for review. Check your connection and try again. |
| `photo.admin.heading` | Photos to check |
| `photo.admin.body` | Approve a photo only if it is a clear photo of the person. A photo shows on cards only after approval. |
| `photo.admin.empty` | No photos are waiting. |
| `photo.admin.approve` | Approve |
| `photo.admin.reject` | Reject |
| `photo.admin.note` | Reason, shown to the person |
| `photo.admin.notePlaceholder` | For example: please use a clear photo of your face. |
| `photo.admin.changed` | This photo was replaced while you were looking. Reload to see the new one. |
| `photo.admin.alt` | Photo uploaded by {name} |
| `photo.admin.tab` | Photos ({count}) |

## 33. QuickWork booking and phone check (PDR-0036)

| Key | Text |
|---|---|
| `quickwork.tab.bookings` | Bookings |
| `quickwork.tab.bookingsWaiting` | Bookings ({count}) |
| `phone.heading` | Confirm your phone number |
| `phone.body` | Before you book, we send a 6-digit code to your phone. Each number can belong to one Levav account. |
| `phone.label` | Mobile number |
| `phone.hint` | MTN, Airtel or Zamtel, for example 097 123 4567 |
| `phone.send` | Send code |
| `phone.sentTo` | We sent a code to {phone}. It expires in 10 minutes. |
| `phone.code` | 6-digit code |
| `phone.confirm` | Confirm |
| `phone.resend` | Send a new code |
| `phone.verified` | Phone confirmed: {phone} |
| `phone.unavailable` | Booking opens once phone checks are switched on. You can still browse talent and post tasks. |
| `phone.error.PHONE_INVALID` | Enter a Zambian mobile number, for example 097 123 4567. |
| `phone.error.PHONE_TAKEN` | That number is already confirmed on another Levav account. |
| `phone.error.PHONE_TOO_MANY` | Too many codes asked for. Wait an hour, then try again. |
| `phone.error.SMS_FAILED` | We could not send the code. Check the number and try again. |
| `phone.error.SMS_UNAVAILABLE` | Booking opens once phone checks are switched on. |
| `phone.error.CODE_WRONG` | That code is not right. Check the SMS and try again. |
| `phone.error.CODE_LOCKED` | Too many wrong tries. Send a new code. |
| `phone.error.CODE_EXPIRED` | That code has expired. Send a new code. |
| `phone.error.generic` | Something went wrong. Check your connection and try again. |
| `booking.book` | Book {name} |
| `booking.heading` | Book {name} |
| `booking.useTask` | Start from one of my tasks |
| `booking.useTask.none` | Write a new task |
| `booking.title` | What needs doing |
| `booking.details` | Details |
| `booking.doneMeans` | Done means |
| `booking.doneMeans.help` | How you will both know the work is finished. |
| `booking.date` | Date |
| `booking.time` | Start time |
| `booking.hours` | Hours |
| `booking.hours.range` | {name} takes jobs of {min} to {max} hours. |
| `booking.where` | Where |
| `booking.remote` | Can be done remotely |
| `booking.price` | Total price for the whole job (K) |
| `booking.rateNote` | {name}'s rate is {rate}. The smallest QuickWork is K1,000 for the whole job. |
| `booking.agreement.heading` | Your agreement with {name} |
| `booking.send` | Sign and send request |
| `booking.sending` | Sending… |
| `booking.sent` | Signed and sent. {name} can now sign or decline in QuickWork. Do not pay anything until {name} has signed. |
| `booking.cancelForm` | Close |
| `booking.error.QW_BOOK_SELF` | You cannot book yourself. |
| `booking.error.QW_BOOK_HOURS` | Choose hours within the range this talent takes. |
| `booking.error.QW_BOOK_TIME` | Choose a start at least 30 minutes from now and within 90 days. |
| `booking.error.QW_BOOK_PENDING` | You already have a request waiting with this talent. |
| `booking.error.QW_BOOK_TOO_MANY` | You have 10 requests waiting. Wait for replies or cancel some first. |
| `booking.error.QW_BOOK_UNAVAILABLE` | This talent is not available to book right now. |
| `booking.error.QW_BOOK_TASK` | That task is closed or not yours. |
| `booking.error.PHONE_REQUIRED` | Confirm your phone number first. |
| `booking.error.conflict` | This booking has just changed. Here is where it stands now. |
| `booking.error.QW_CHECKIN_TOO_EARLY` | You can check in from one hour before the start. |
| `booking.error.QW_CHECKIN_TOO_LATE` | The booked time has passed. |
| `booking.error.QW_NO_SHOW_TOO_EARLY` | You can record a no-show two hours after the start. |
| `booking.error.generic` | Something went wrong. Check your connection and try again. |
| `bookings.heading.talent` | Booked by clients |
| `bookings.heading.client` | Talent I booked |
| `bookings.empty` | No bookings yet. Book verified talent from Find talent. |
| `bookings.when` | {date} · {hours} hours |
| `bookings.with.client` | Client: {name} |
| `bookings.with.talent` | Talent: {name} |
| `bookings.phone` | Call or message {name}: {phone} |
| `bookings.doneMeans` | Done means: {text} |
| `bookings.declineNote` | Reason: {note} |
| `bookings.status.requested` | Waiting for a reply |
| `bookings.status.expired` | Not answered in time |
| `bookings.status.accepted` | Signed by both |
| `bookings.status.declined` | Declined |
| `bookings.status.cancelled` | Cancelled |
| `bookings.status.cancelledLate` | Cancelled late |
| `bookings.status.started` | Started |
| `bookings.status.no_show` | Did not come |
| `bookings.status.done` | Marked done by the talent |
| `bookings.status.completed` | Work complete, balance due |
| `bookings.status.paid` | Paid and closed |
| `bookings.arrived` | Arrival confirmed by the client |
| `bookings.paidClient` | Client confirmed paying the balance |
| `bookings.paidTalent` | Talent confirmed receiving the balance |
| `bookings.action.accept` | Read and sign |
| `bookings.action.decline` | Decline |
| `bookings.action.declineNote` | Reason (optional) |
| `bookings.action.cancel` | Cancel booking |
| `bookings.action.cancelLate` | Cancel (late: noted on your record) |
| `bookings.action.cancelConfirm` | Cancel this booking? |
| `bookings.action.cancelYes` | Yes, cancel |
| `bookings.action.keep` | Keep it |
| `bookings.action.start` | I've started |
| `bookings.action.arrived` | They arrived |
| `bookings.action.noShow` | They did not come |
| `bookings.action.done` | Work done |
| `bookings.action.complete` | Confirm work is complete |
| `bookings.action.paidClient` | I've paid the balance |
| `bookings.action.paidTalent` | I've received the balance |
| `booking.error.QW_BOOKING_EXPIRED` | The start time has passed, so this request can no longer be accepted or cancelled. |
| `booking.error.QW_ALREADY_CONFIRMED` | You have already confirmed this. |
| `booking.error.QW_CANCEL_TOO_LATE` | The start time has passed, so this booking can no longer be cancelled. |
| `booking.error.QW_BOOK_DAILY` | You have sent the most booking requests allowed today. Try again tomorrow. |
| `booking.ownCard` | This is your card. |
| `sms.code` | Your Levav code is {code}. It expires in 10 minutes. Do not share it with anyone. |
| `sms.bookingRequested` | Levav QuickWork: you have a new booking request. Open levavtalent.com/quickwork to accept or decline. |
| `sms.bookingAccepted` | Levav QuickWork: your booking request was accepted. Open levavtalent.com/quickwork to see the details. |

## 34. Age confirmation (18+ gate)

Members confirm they are 18 or older before applying for jobs, posting or booking QuickWork, or saving a talent profile. Server-enforced; this copy is the prompt.

| Key | Text |
|---|---|
| `age.title` | Confirm you are 18 or older |
| `age.body` | Levav is for people aged 18 and over. Confirm your age to apply for jobs, post or book QuickWork, and save your talent profile. |
| `age.checkbox` | I confirm I am 18 years or older |
| `age.confirm` | Confirm my age |
| `age.error` | We could not save your confirmation. Please try again. |

## 36. Levav 28 practice week (PDR-0039)

One simulated working week, written for the person's own work or chosen ready-made. Practice only. The page never shows a score, and never calls a response right or wrong.

| Key | Text |
|---|---|
| `practice.nav` | Levav 28 |
| `practice.title` | Levav 28 |
| `practice.intro` | A simulated workplace built around your work. Over five days, people bring you real situations and you decide what to do. |
| `practice.label` | Practice: this does not create evidence or change your readiness |
| `practice.optional` | Levav 28 is optional. You can apply for any job without it. |
| `practice.loading` | Opening Levav 28… |
| `practice.form.title` | Tell us about your work |
| `practice.form.work` | What work do you do, or want to do? |
| `practice.form.work.help` | A job title is enough, for example: accountant. Add more if you want the week to be closer to your day. |
| `practice.form.goal` | What would you like to do next? (optional) |
| `practice.form.goal.help` | For example: a job you want, or a business you want to run. |
| `practice.form.seniority` | Which is closest to you? |
| `practice.seniority.starting` | I am new to this work, or want to start |
| `practice.seniority.doing` | I do the work myself |
| `practice.seniority.supervising` | I supervise other people |
| `practice.seniority.heading` | I run it: the department or the business |
| `practice.privacy` | An AI service outside Zambia writes your week. We take out your name and contact details first. Please do not type other people's names, health details or ID numbers. |
| `practice.consent` | I agree to Levav using AI to write my week |
| `practice.form.submit` | Create my workplace |
| `practice.creating` | Creating your workplace. This can take up to a minute. |
| `practice.error.work` | Tell us the work you do, for example: accountant. |
| `practice.error.seniority` | Choose the one closest to you. |
| `practice.error.consent` | Tick the box to agree, or choose a ready-made week below. |
| `practice.error.unclear` | We could not tell what work that is. Use a job title or say what you do each day, then try again. |
| `practice.error.limit` | You have reached the limit for new workplaces. Try again in 24 hours, or choose a ready-made week. |
| `practice.error.limit.day` | You have reached the limit for now. Your answers are saved. Try again in 24 hours. |
| `practice.error.weekLimit` | You have set up many weeks in the last 24 hours. Try again tomorrow. |
| `practice.error.notWritten` | We could not write this part just now. Nothing is lost. Try again, or choose a ready-made week. |
| `practice.error.notWritten.day` | We could not write the next day just now. Your answers are saved. Try again. |
| `practice.ready.title` | Choose a ready-made week |
| `practice.ready.body` | Written in advance for accounts, stores and general work. Starting one uses no AI. |
| `practice.ready.general` | Any other work |
| `practice.personal.next` | You have had your personal week for now. The next one opens on {date}. Until then, a ready-made week keeps you practising. |
| `practice.fallback.week` | You have already had a personal week in the last 28 days, so here is a ready-made one. |
| `practice.fallback.limit` | We cannot write a personal week just now because a limit has been reached, so here is a ready-made one. What you told us is still in the form, and you can try again later. |
| `practice.fallback.failed` | We could not write your personal week just now, so here is a ready-made one. What you told us is still in the form, and you can try again later. |
| `practice.standIn` | This day is ready-made, because we could not write one for your work just now. Your earlier decisions are saved. |
| `practice.ready.legend` | Your level |
| `practice.ready.staff_accountant` | Staff accountant |
| `practice.ready.senior_accountant` | Senior accountant |
| `practice.ready.accounting_manager` | Accounting manager |
| `practice.ready.stores_supervisor` | Stores supervisor |
| `practice.ready.stores_manager` | Stores manager |
| `practice.ready.start` | Set up this week |
| `practice.check.title` | Is this close to your work? |
| `practice.check.role` | Your role: {role} |
| `practice.check.people` | People you will deal with |
| `practice.check.start` | Yes, start Day 1 |
| `practice.check.change` | No, start again |
| `practice.day` | Day {day} of {total} |
| `practice.from` | {name}, {role} |
| `practice.question` | What do you do? |
| `practice.choose` | Decide |
| `practice.choose.error` | Choose what you would do. |
| `practice.saving` | Saving your decision… |
| `practice.chose` | You decided |
| `practice.feedback` | What your decision showed |
| `practice.next` | Go to Day {day} |
| `practice.writing` | Writing the next day. This can take up to a minute. |
| `practice.finished.title` | You finished your week |
| `practice.finished.body` | Here is what you decided each day and what it showed. |
| `practice.finished.jobs` | Find jobs |
| `practice.finished.quickwork` | See QuickWork |
| `practice.finished.again` | Set up another week |
| `practice.back` | Back to my week |
| `practice.workplace` | About this workplace |
| `practice.dashboard.body` | A practice week set in your kind of work. |
| `practice.profile.label` | From your profile |
| `practice.profile.body` | Levav 28 will create a workplace for you from these details, then bring you a different situation each day. |
| `practice.profile.jobs` | Jobs held |
| `practice.profile.skills` | Skills |
| `practice.profile.province` | Province |
| `practice.profile.position` | Position |
| `practice.profile.edit` | Change my profile |
| `practice.profile.submit` | Create my week |
| `practice.profile.other` | Use different work |
| `practice.profile.use` | Use my profile |
| `practice.error.profileChanged` | Your profile has changed. Check the new details, then agree again. |
| `practice.offer.title` | Try a week in your own work |
| `practice.offer.body` | Levav 28 can turn this profile into a five-day practice week. It is optional, and employers do not see it. |
| `practice.offer.action` | Open Levav 28 |
| `welcome.work.heading` | Your work |
| `welcome.work.help` | Levav 28 uses this to build a practice week around the work you do. |
| `welcome.work.skip` | Skip for now |
| `welcome.work.consent.error` | Tick the box to agree, or skip for now. |

## 37. QuickWork pilot: signing and direct payment (PDR-0041)

The `agreement.term.*` lines are what people sign. Changing any of them means a new `AGREEMENT_VERSION`; a test holds the two together.

| Key | Approved copy |
|---|---|
| `quickwork.pilot.title` | Levav does not handle money |
| `quickwork.pilot.body` | QuickWork is free during our pilot. You agree the work and sign here. Then the client pays the talent directly: 30% before work starts and the balance when the work is done as agreed. |
| `agreement.stages` | Work that takes more than a week? Sign one stage at a time. Each stage has its own price, down payment and balance, so neither of you is ever far ahead of the other. |
| `agreement.term.record` | This agreement is between the client and the talent. Levav keeps the record of what you both signed. |
| `agreement.term.money` | Levav does not receive, hold or pay out money, charges no fee during the pilot, and cannot refund a payment. |
| `agreement.term.deposit` | After both people sign, the client pays the talent a {percent}% down payment directly. Work starts once the talent confirms it has arrived. |
| `agreement.term.balance` | The client pays the balance directly when the work is done as agreed under "Done means". |
| `agreement.term.cancel` | The talent returns the down payment if the talent cancels or does not come, or if the client cancels 24 hours or more before the start. If the client cancels less than 24 hours before the start, the talent may keep it. If the start time passes before the talent confirms it, the talent returns it unless the work goes ahead. |
| `agreement.money.total` | Total price |
| `agreement.money.deposit` | Down payment, before work starts |
| `agreement.money.balance` | Balance, when the work is done |
| `agreement.sign.label` | Type your full name to sign |
| `agreement.sign.help` | Your typed name is your signature on this agreement. |
| `agreement.sign.missing` | Type your full name to sign. |
| `agreement.sign.submit` | Sign and accept |
| `agreement.signedBy` | Signed by {name}, {date} |
| `agreement.read` | Read the agreement |
| `agreement.details` | The work |
| `agreement.phone` | Your mobile number |
| `agreement.phone.help` | We share this with {name} only after they sign. Levav does not check it by SMS yet. |
| `agreement.phoneUnchecked` | Levav has not checked this number. Call it before you start work. |
| `agreement.phoneUnchecked.talent` | Levav has not checked this number by SMS. Call it before you send money. |
| `agreement.next.return.client` | {name} needs to return the K{amount} down payment to you if it arrived. Call to agree when. Levav cannot refund it. |
| `agreement.next.return.talent` | Return the K{amount} down payment to {name} if it reached you. That is what you both signed. |
| `agreement.next.disputed` | You do not agree about whether the work took place. Levav cannot decide who keeps the K{amount} down payment or whether the balance is owed. Call each other first, then contact Levav if you need help. |
| `bookings.noShow.confirm` | Say that {name} did not come? This ends the booking and goes on the record. |
| `bookings.noShow.yes` | Yes, they did not come |
| `bookings.noShow.back` | Go back |
| `bookings.noShow.withdraw` | They did come: carry on with this booking |
| `booking.error.QW_NO_SHOW_TOO_LATE` | The time to report this has passed. Contact Levav if something is wrong. |
| `bookings.status.disputed` | Not agreed |
| `agreement.next.keep` | The client cancelled less than 24 hours before the start, so the talent may keep the K{amount} down payment if it arrived. |
| `agreement.next.client.pay` | Next: send the K{amount} down payment directly to {name}. Check the name on the mobile money account before you confirm, then mark it here. |
| `agreement.next.client.wait` | You marked the down payment as sent. Work starts when {name} confirms it has arrived. |
| `agreement.next.talent.wait` | Next: the client sends you the K{amount} down payment directly. Do not start work until it is in your account. |
| `agreement.next.talent.check` | The client says the K{amount} down payment was sent. Check your account balance, not only the SMS, before you confirm. |
| `agreement.next.balance.client` | Pay the K{amount} balance directly to {name}, then mark it here. |
| `agreement.next.balance.talent` | The client owes you the K{amount} balance. Check that it is in your account before you confirm. |
| `agreement.action.sent` | I've sent the down payment |
| `agreement.action.received` | The down payment has arrived |
| `agreement.deposit.sent` | Client marked the down payment as sent |
| `agreement.deposit.received` | Talent confirmed the down payment arrived |
| `agreement.help` | Something wrong? Contact Levav |
| `booking.error.QW_DEPOSIT_FIRST` | The talent must confirm that the down payment has arrived first. |
| `booking.error.QW_PRICE_MIN` | The smallest QuickWork is K1,000 for the whole job. |
| `quickwork.error.QW_TASK_MIN` | The smallest QuickWork is K1,000 for the whole job. Raise the budget or the hours. |
| `booking.error.QW_TIME_LAPSED` | The down payment was confirmed after the start time. Agree a new time by phone and start within 14 days, or either of you can cancel with no mark on your record. |
| `booking.error.QW_SIGN_FIRST` | Type your full name to sign before you accept. |
| `booking.error.QW_TERMS_CHANGED` | The agreement terms have changed since this was opened. Refresh the page. If this message stays, the client needs to send a new request. |
| `booking.error.QW_NO_DEPOSIT` | This booking has no down payment. |
| `booking.error.PHONE_INVALID` | Enter a Zambian mobile number, for example 097 123 4567. |
| `jobs.hires.pilot` | Hires recorded: {used}. Hiring through Levav is free during our pilot. |

## 38. Talent dashboard and applying to several matches (PDR-0042)

| Key | Approved copy |
|---|---|
| `applyMany.entry` | Apply to your matches |
| `applyMany.title` | Apply to your matches |
| `applyMany.subtitle` | Choose the jobs you want. Levav writes a first letter for each one from your profile. You read it, change what you like and decide what goes. |
| `applyMany.choose` | Choose up to {max} jobs. The closest matches come first. |
| `applyMany.start` | Start with {count} |
| `applyMany.left` | {count} jobs to go |
| `applyMany.left.one` | Last job |
| `applyMany.readJob` | Read the full job |
| `applyMany.letter` | Your letter |
| `applyMany.letter.help` | Written from your profile. Read it before you send it, and add why this job matters to you. |
| `applyMany.letter.help.main` | Your main letter, fitted to this job. Read it before you send it. |
| `applyMany.cv` | Open my CV |
| `applyMany.how.url` | The employer takes applications on its own page. We copy your letter when you open it, so you can paste it there. |
| `applyMany.how.advert` | The advert explains how to apply. We copy your letter when you open it, so you can paste it where it is needed. |
| `applyMany.how.email` | The employer takes applications by email. Your email app opens with the letter written. Attach your CV, then send it. |
| `applyMany.open.url` | Open the application page |
| `applyMany.open.email` | Open my email |
| `applyMany.sendLevav` | Send to {employer} |
| `applyMany.confirm.help` | Sent it? Mark it here so you can follow it on your dashboard. |
| `applyMany.confirm` | I have applied |
| `applyMany.skip` | Skip this job |
| `applyMany.next` | Go to the next job |
| `applyMany.done.title` | You have reached the end of your list |
| `applyMany.done.body` | The applications you sent are on your dashboard. When an employer replies, update the job so it stays right. |
| `applyMany.done.action` | Go to my dashboard |
| `applyMany.held.title` | Your other matches open after your profile is checked |
| `applyMany.held.body` | These employers take applications inside Levav, from checked profiles. |
| `applyMany.none.title` | No matches waiting |
| `applyMany.none.body` | You have dealt with every match, or your profile has none yet. New jobs are added every morning. |
| `workspace.now.label` | Next for you |
| `workspace.now.booking.title` | QuickWork bookings waiting for you: {count} |
| `workspace.now.booking.body` | Someone needs your answer or your confirmation before the work can move. |
| `workspace.now.booking.action` | See my bookings |
| `workspace.now.requests.title` | Employers asking to talk to you: {count} |
| `workspace.now.requests.body` | Your phone number stays private until you agree. |
| `workspace.now.requests.action` | Answer them |
| `workspace.now.profile.title` | Tell your work story once |
| `workspace.now.profile.body` | Your experience counts, whether you were employed, self-employed, volunteering or caring for others. One profile finds your matches and writes your letters and CV. |
| `workspace.now.vetting.title` | Send your profile for checking |
| `workspace.now.vetting.body` | A checked profile lets you apply to employers hiring on Levav and take QuickWork. It also lets employers find you. |
| `workspace.now.vetting.action` | Finish my profile |
| `workspace.now.checking.title` | Your profile is being checked |
| `workspace.now.checking.body` | You can apply for jobs on other websites now. Jobs from employers hiring on Levav and QuickWork open once the check is done. |
| `workspace.now.checking.action` | See my matches |
| `applyMany.copyFailed` | Your browser did not allow copying. Select the letter and copy it yourself. |
| `workspace.now.apply.title` | {count} open jobs fit you |
| `workspace.now.apply.title.one` | 1 open job fits you |
| `workspace.now.apply.body` | Go through them one after another, with a letter ready for each. |
| `workspace.now.browse.title` | See what opened today |
| `workspace.now.browse.body` | New jobs are added every morning. |
| `workspace.board.title` | Your applications |
| `workspace.board.empty` | Save a job or apply for one and it appears here, with its closing date. |
| `workspace.board.all` | Update my jobs |
| `workspace.practice.progress` | {done} of {total} days done |
| `workspace.practice.continue` | Continue my week |
| `workspace.quickwork.body` | Short paid tasks with the finish line agreed before you start. |
| `workspace.quickwork.bookings` | My bookings |
| `workspace.quickwork.mine` | My availability |
| `workspace.quickwork.tasks` | Open tasks |
| `practice.pace` | Go at your own pace: one sitting, two days or a full week. |
| `share.tab` | Share |
| `share.intro` | Job lists ready to send to WhatsApp groups, university career offices and student pages. Each list is made from jobs open now. Jobs closing within a day and a half are left out. |
| `share.title.internships` | Internships |
| `share.title.entry` | Entry-level jobs |
| `share.title.all` | Newest jobs |
| `share.head.internships` | Internships open in Zambia now |
| `share.head.entry` | Entry-level jobs open in Zambia now |
| `share.head.all` | New jobs open in Zambia |
| `share.foot` | See them all, free, on Levav: {link} You never pay to apply for a job. |
| `share.whatsapp` | Send on WhatsApp |
| `share.none` | No open jobs for this list today. |

## 39. Home page (PDR-0045)

| Key | Approved copy |
|---|---|
| `landing.quick.entry` | Entry level |
| `landing.employers.title` | Who is hiring now |
| `landing.employers.count` | {count} open jobs |
| `landing.employers.one` | 1 open job |
| `landing.employers.row.all` | See all {count} |
| `landing.employers.row.next` | Next job from {employer} |
| `landing.jobs.view` | View job |
| `landing.jobs.next` | Next employer |
| `landing.jobs.back` | Previous employer |
| `landing.doors.label` | Choose where to start |
| `landing.doors.seeker.title` | Find your next job |
| `landing.doors.seeker.body` | Tell your work story once. See the jobs that fit, with a letter ready for each. |
| `landing.doors.employer.title` | Find the right person |
| `landing.doors.employer.body` | Post a job free, meet your applicants in one place, or book someone for a day. |

## 40. Notifications and letter polish (PDR-0046)

| Key | Approved copy |
|---|---|
| `alerts.title` | Notifications |
| `alerts.bell.count` | Notifications, {count} waiting |
| `alerts.people` | People waiting for you |
| `alerts.matches` | Jobs that match you |
| `alerts.new` | New |
| `alerts.none.title` | You are up to date |
| `alerts.none.body` | When a job that fits your profile opens, it appears here. |
| `letter.polish` | Polish with AI |
| `letter.polish.working` | Polishing. This can take up to a minute. |
| `letter.polish.undo` | Go back to my version |
| `letter.polish.done` | Polished. Read it through before you use it. |
| `letter.polish.note` | An AI service outside Zambia improves the wording. We take out your name and contact details first. Read it through before you use it. Some employers do not allow AI, so check the advert. |
| `letter.error.LETTER_AI_FORBIDDEN` | This advert appears to limit AI in applications, so please write this one yourself. Check the advert for the employer's rule. |
| `letter.error.LETTER_LIMIT` | You have used today's AI help with letters. Try again tomorrow, or send your own version. |
| `letter.error.LETTER_NOT_FAITHFUL` | The AI's version did not keep to what you wrote, so we did not use it. Try again, or keep your version. |
| `letter.error.short` | Write a little more first: two or three sentences are enough. |
| `letter.error.LETTER_FAILED` | We could not polish this letter. Your version is unchanged. Try again in a moment. |

## 41. How Levav uses AI (PDR-0049)

| Key | Approved copy |
|---|---|
| `ai.link` | How Levav uses AI |
| `ai.title` | How Levav uses AI |
| `ai.intro` | AI helps with writing and reading on Levav. It never scores you and never decides who gets a job. You can use Levav without it. |
| `ai.week.title` | Levav 28 |
| `ai.week.body` | AI writes your practice week from the work details you agree to send, your position, the decisions you make and the titles of your earlier weeks. Levav keeps the workplace, which may repeat some of what you typed, with your position and your decisions. Ready-made weeks are written in advance, and starting one uses no AI. |
| `ai.coach.title` | The Levav 28 coach |
| `ai.coach.body` | The coach is AI. It reads the workplace and the situation, your job title and position in it, the choices you had, your decision, what Levav told you about it, and what you type. The workplace may repeat some of what you told us about your work. It answers with questions and suggestions. It never scores you, and employers never see the conversation. Levav keeps the conversation so you can read it again, after taking out phone numbers, email addresses and NRC numbers. |
| `ai.letter.title` | Cover letters |
| `ai.letter.body` | When you press Polish with AI, it improves the wording of your letter. We check that it added no new numbers, names or qualifications. Levav sends a letter to an employer only when you press send, and keeps a copy of what you sent so you can read it again. |
| `ai.cv.title` | Reading your CV |
| `ai.cv.body` | If you upload a CV, AI reads the text so Levav can fill in your profile for you to check. The CV is read with your name and past employers in it. Nothing is added until you save it, and the file is not kept. |
| `ai.improve.title` | Checking your CV and letters |
| `ai.improve.body` | When you press Check my CV or Check my letter, AI reads it beside your profile and the job. It is sent your jobs, employers, education and skills. It points out what an employer may doubt, in your own words, and suggests better wording for your CV. We drop suggestions that use facts you did not write, but this check can miss something. Nothing changes until you accept it, so read each one, and your CV and letter, yourself. |
| `ai.match.title` | Your matches |
| `ai.match.body` | If you turn it on, AI reads your work beside open jobs and picks the ones that fit. It is sent your headline, job titles, years, duties, skills, studies and level, and your profile text if you have listed no jobs. We take out your contacts, and your name, employers and schools where we find them, but our check can miss one. It gives no score, employers never see it, and you can turn it off at any time. Every job stays open to you, whether it is picked or not. |
| `ai.brief.title` | Employers describing who they need |
| `ai.brief.body` | When an employer describes the person they need, AI turns their words into a list of what the job needs. It is not sent anyone’s profile. The employer checks the list, and Levav compares it with profiles without AI. Words about age, sex, marriage, children, faith, tribe, nationality, looks, health or disability are taken out where we find them. |
| `ai.jobs.title` | Job adverts |
| `ai.jobs.body` | AI reads public job adverts and drafts a short summary of each. No member's details are involved. |
| `ai.removed.title` | What we take out first |
| `ai.removed.body` | Phone numbers, email addresses and NRC numbers are taken out before anything is sent. For Levav 28, your matches, cover letters and better CV wording we also take out your name where we find it. Our checks can miss something, so please do not type names, health details or ID numbers where they are not needed. |
| `ai.who.title` | Where your words go |
| `ai.who.body` | Levav uses AI services based outside Zambia, so the text you agree to send leaves the country. To know which services receive it, ask us and we will tell you. |
| `ai.ask.title` | Questions |
| `ai.ask.body` | Ask us what we hold about you, or ask us to remove it. |

## 42. Home page story, Levav ID card and workspace (PDR-0050)

| Key | Approved copy |
|---|---|
| `story.why.title` | A place to find work, and to get better at it |
| `story.why.body` | A country grows when its people grow in how they think, solve problems and finish what they start. Levav exists to build that capacity. You come for a job, and you leave each visit knowing something you can use at work tomorrow. |
| `story.28.title` | Levav 28: meet the hard day before it happens |
| `story.28.body` | Every workplace has moments nobody trains you for. The count that does not add up. The customer who is angry in front of others. The favour you should refuse. Levav 28 is a workplace simulation built on 28 of those moments. Each round brings you five. |
| `story.28.why` | We created it so that your first hard day in a new job is not the first time you face it. It is practice, so a wrong answer costs you nothing. |
| `story.28.step.1.title` | It learns your work |
| `story.28.step.1.body` | Tell us what you do, and AI sets the round in your kind of workplace. When it cannot, you get a round we wrote ourselves. |
| `story.28.step.2.title` | People bring you problems |
| `story.28.step.2.body` | Simulated colleagues, managers and clients come to you, and wait for your answer. |
| `story.28.step.3.title` | You decide, then you are coached |
| `story.28.step.3.body` | After each decision you read what it showed, and what would have made it stronger. |
| `story.28.step.4.title` | You set the pace |
| `story.28.step.4.body` | Finish a round in one sitting, or take a day or a week over it. |
| `story.28.action` | Start Levav 28 |
| `story.try.label` | Try one now |
| `story.try.from` | Mutale, your manager |
| `story.try.stimulus` | It is Friday afternoon. Your report is due at four, and Mutale is already asking for it. You notice that two of the figures do not match last week’s. |
| `story.try.sound` | Tell Mutale about the two figures, send the rest now, and say when you will confirm them. |
| `story.try.partial` | Ask Mutale for another hour, and check the two figures before you send anything. |
| `story.try.unsound` | Send the report as it is, and look at the two figures on Monday morning. |
| `story.try.sound.feedback` | Mutale can use what is ready, and knows exactly what is not. Being open about a gap makes the rest of your work easier to trust. |
| `story.try.partial.feedback` | Checking was right. Mutale still does not know why the report is late, or that most of it is ready to use. |
| `story.try.unsound.feedback` | The report arrived on time. If someone acts on the wrong figures over the weekend, that is harder to put right than a short note today. |
| `story.try.again` | Try another answer |
| `story.id.title` | Your Levav ID shows what a CV cannot |
| `story.id.body` | A CV is a list. It limits you to what fits on the page and what you say about yourself. Your Levav ID is one professional identity that stays with you. Levav can check it, and it is built to show how you work. |
| `story.id.cv.title` | A CV can tell people |
| `story.id.cv.1` | Where you worked |
| `story.id.cv.2` | What you studied |
| `story.id.cv.3` | What you say you are good at |
| `story.id.levav.title` | Your Levav ID can also show |
| `story.id.levav.1` | That Levav has checked your profile |
| `story.id.levav.2` | Who you are at work: your photo, skills and experience |
| `story.id.levav.3` | Next, how you work, through the Workforce Readiness Index |
| `story.id.wri.title` | The Workforce Readiness Index |
| `story.id.wri.body` | The WRI looks at ten parts of how a person works, from critical thinking to reliability. It is worked out from evidence of your work, never from your own description. It is new and is not measuring anyone yet. When it starts, you see yours first, and only you. |
| `story.id.found` | Once your profile is checked, verified employers can find you and ask to talk. Your phone number stays private until you agree. |
| `story.id.action` | Create my Levav ID |
| `story.behind.title` | What happens behind the scenes |
| `story.behind.1.title` | We go looking for jobs |
| `story.behind.1.body` | Every morning Levav reads employers’ own career pages and public vacancy notices, looking for work across Zambia. |
| `story.behind.2.title` | We check each one |
| `story.behind.2.body` | Who is hiring, how to apply and when it closes. Once the closing date passes, the job comes down. |
| `story.behind.3.title` | We match it to you |
| `story.behind.3.body` | Your skills, experience, level and province are compared with the newest open jobs. The ones that fit are waiting when you sign in, each with the reason. |
| `story.behind.4.title` | We help you apply |
| `story.behind.4.body` | Choose the matches you want, up to 15 at a time. Each one gets its own cover letter, started from your profile, and AI can polish the wording. You read it, and you decide what to send. |
| `id.card.label` | Levav ID |
| `id.card.sample.name` | Your name |
| `id.card.sample.headline` | The work you do |
| `id.card.sample.place` | Your town, your province |
| `id.card.sample.note` | An example of a Levav ID card |
| `id.card.checked` | Checked by Levav |
| `id.card.checked.help` | Levav has checked that this profile belongs to a real person. Skills, past jobs and qualifications are self-declared, except a certificate marked as seen. |
| `id.card.wri` | Workforce Readiness Index |
| `id.card.wri.none` | No evidence yet |
| `id.card.wri.loading` | Loading |
| `id.card.wri.unavailable` | We could not load this just now. |
| `workspace.now.org.title` | Your organisation is on Levav |
| `workspace.now.org.body` | Post a job, and see the people who apply in one place. |
| `id.card.wri.private` | Only you can see this |
| `workspace.matches.title` | Jobs that fit you |
| `workspace.stage.label` | Applications by stage |

## 43. One-tap sending (PDR-0052)

| Key | Approved copy |
|---|---|
| `cv.levavId` | Levav ID |
| `cv.download` | Download my CV |
| `cv.levavId.soon` | When Levav has checked your profile, your CV carries your Levav ID and the copper seal. |
| `send.title` | Send your applications |
| `send.title.one` | Send your application |
| `send.intro` | Each employer gets their own email with your letter and your CV. No employer sees the others. Replies come to {email}. |
| `send.cv` | See the CV they will get |
| `send.to` | To {email} |
| `send.subject` | Email subject |
| `send.letter` | Letter |
| `send.remove` | Leave this one out |
| `send.read` | I have read every letter, and I want Levav to send them with my CV. |
| `send.read.main` | I want these jobs. Send my letters as they are here, with my CV. |
| `send.read.main.one` | I want this job. Send my letter as it is here, with my CV. |
| `send.read.main.needed` | Tick the box first. |
| `send.error.long` | This letter is too long to send. Keep it under 4,000 characters. |
| `send.intro.main` | Your main letter is fitted to each job. Open a letter to read or change it. |
| `send.read.one` | I have read the letter, and I want Levav to send it with my CV. |
| `send.read.needed` | Read the letters and tick the box first. |
| `send.action` | Send {count} applications |
| `send.action.one` | Send 1 application |
| `send.working` | Sending {number} of {count} |
| `send.keepOpen` | Keep this page open until they have all gone. |
| `send.state.sending` | Sending |
| `send.state.sent` | Sent |
| `send.state.waiting` | Waiting |
| `send.state.notSent` | Not sent |
| `send.state.unknown` | Not certain |
| `send.retry` | Try again |
| `send.done.title` | {count} applications sent |
| `send.done.title.one` | 1 application sent |
| `send.done.none` | Nothing was sent |
| `send.done.unsure` | We are not certain it went |
| `send.done.unsure.body` | No answer came back. Try again below: it repeats the same email, so the employer cannot get it twice. |
| `send.repeats` | Levav tried to send this and got no answer. Sending again repeats exactly this email, so the employer cannot get it twice. |
| `send.warn.unknown` | Levav tried to email this employer and could not confirm that it went. If you also send it yourself, they may get it twice. |
| `send.done.body` | You can read what you sent under My jobs. Watch your email for replies, and check the spam folder too. |
| `send.more` | Continue with the other {count} |
| `send.more.one` | Continue with the other job |
| `send.others` | {count} of your jobs cannot go this way: the employer uses its own page, or asks for more than a CV and a letter. We take you through those next. |
| `send.others.one` | One of your jobs cannot go this way: the employer uses its own page, or asks for more than a CV and a letter. We take you through it next. |
| `send.overLimit` | You chose more email jobs than you can send now. The rest come next, for you to send from your own email. |
| `send.oneByOne` | I would rather send them myself, one by one |
| `send.left` | You can send {count} more in the next 24 hours. |
| `send.left.none` | You have sent 15 in the last 24 hours. You can still apply from your own email. |
| `send.unchecked` | When Levav has checked your profile, you can send your email applications together from here. Until then, send each one from your own email. |
| `send.asksForMore` | This employer asks for more than a CV and a letter. Read the full job, and attach what it asks for. |
| `send.entry` | Apply with Levav |
| `send.test.role` | Test |
| `send.test.first` | This is a test from the Levav admin desk. No employer received it. |
| `send.test.second` | If you can read this and open both files attached, sending works. Reply to this email to check that replies reach you. |
| `send.admin.title` | Sending applications by email |
| `send.admin.noKey` | Not set up yet. The email key is missing. |
| `send.admin.ready` | Ready to test. Members cannot send yet. |
| `send.admin.open` | Open. Checked members can send applications through Levav. |
| `send.admin.test` | Send me a test email |
| `send.admin.sent` | Sent to {email}. Open the CV attached, then reply to check that replies arrive. |
| `send.admin.failed` | The test did not go. Tell the developer, and leave sending closed. |
| `send.admin.unsure` | We could not confirm that the test went. Check your inbox and spam folder before you send another. |
| `send.admin.error` | We could not check whether sending works. Reload the page to try again. |
| `send.admin.noProfile` | Set up your own talent profile first. The test uses your CV. |
| `send.error.SEND_ALREADY_SENT` | You have already sent this one. |
| `send.error.SEND_ALREADY_APPLIED` | You have marked this job as applied. |
| `send.error.SEND_SAME_ADVERT` | Levav has already sent, or tried to send, your application to this employer for this role. |
| `send.error.SEND_TOO_MANY_TRIES` | This one keeps being refused. Send it from your own email. |
| `send.error.SEND_IN_PROGRESS` | This one is still going. Wait two minutes, then try again. |
| `send.error.SEND_NO_ANSWER` | We cannot tell yet if this one went. Try again: the employer will not get it twice. |
| `send.error.SEND_UNCERTAIN` | We could not confirm if this one went. Ask the employer, or send it from your own email. |
| `send.error.SEND_DAY_LIMIT` | You have sent 15 in the last 24 hours. You can still apply from your own email. |
| `send.error.SEND_BUSY` | Levav has sent all the emails it can for now. Try again tomorrow, or apply from your own email. |
| `send.error.SEND_FAILED` | This one did not go. Try again, or send it from your own email. |
| `send.error.SEND_UNAVAILABLE` | Sending through Levav is not available now. Apply from your own email. |
| `send.error.SEND_NOT_FOR_THIS_JOB` | This job cannot go this way. Open the job to see how to apply. |
| `send.error.short` | The letter is too short to send. Write a little more. |
| `send.error.subject` | Write a subject for this email. |
| `send.mine.sent` | Sent by Levav to {email} on {date} |
| `send.mine.unknown` | Levav could not confirm that your email to {email} went |
| `send.mine.again` | Try again |
| `send.mine.letter` | Read what you sent |
| `send.email.subject` | Application for {role}: {name} |
| `send.email.from` | {name} via Levav |
| `send.email.attached` | My CV and cover letter are attached. |
| `send.email.footer` | Levav sent this email for {name}, who chose this job and pressed send. Reply to this email to reach them directly. |
| `send.email.stop` | If you do not want applications sent through Levav, tell us at {link} and we will stop. |

## 44. Better CV wording, and staying up to date (PDR-0053)

| Key | Approved copy |
|---|---|
| `version.ready` | A newer Levav is ready. |
| `version.action` | Update |
| `version.typed` | You have typed on this page. Save or copy it first, or it may be lost. |
| `version.anyway` | Update now |
| `version.close` | Close this message |
| `improve.title` | Check my CV |
| `improve.body` | Levav reads your CV the way a careful employer would. It points out anything you may be asked to prove, suggests clearer wording, and asks about what is missing. You decide on every change. |
| `improve.action` | Check my CV |
| `improve.again` | Check it again |
| `improve.working` | Reading your CV |
| `improve.note` | AI does this, outside Zambia. We take out your name and contact details first. It can make mistakes, so read each suggestion. |
| `improve.found` | {count} suggestions for you |
| `improve.found.one` | 1 suggestion for you |
| `improve.check` | Check that each one is true. You can change the words before you use them. |
| `improve.finished` | That is everything for now |
| `improve.nothing` | Nothing to change this time |
| `improve.blank` | Write the new words first, or press Keep mine. |
| `improve.now` | Now |
| `improve.empty` | Nothing yet |
| `improve.suggested` | Suggested |
| `improve.use` | Use this |
| `improve.keep` | Keep mine |
| `improve.part.headline` | Headline |
| `improve.part.summary` | Profile |
| `improve.questions` | An employer may ask |
| `improve.questions.action` | Answer these in my profile |
| `improve.error.CV_TOO_THIN` | Write a few words about yourself, or about what you did in one job, first. Then Levav can help with the wording. |
| `improve.error.CV_LIMIT` | You have used this 5 times in the last day. Try again tomorrow. |
| `improve.error.CV_FAILED` | This did not work now. Your CV has not changed. Try again in a few minutes. |
| `improve.error.CV_CHANGED` | You have changed this part since, so your newer words were kept. Check your CV again for a new suggestion. |
| `improve.error.AI_UNAVAILABLE` | This is not available now. Your CV has not changed. |
| `improve.points` | Your CV: what to look at |
| `check.title` | Check before you send |
| `check.body` | An employer may ask you to prove these. Correct or take out anything you cannot show. |
| `check.proof` | Levav has not seen a certificate for: {items}. Add a photo of it to your profile, or keep it only if you can show it. |
| `check.years` | You write “{quote}”. The jobs on your profile cover about {covered} years. Correct the number, or add the missing jobs. |
| `check.years.one` | You write “{quote}”. The jobs on your profile cover about 1 year. Correct the number, or add the missing jobs. |
| `check.years.none` | You write “{quote}”. Your profile lists no jobs that show this. Add them, or take it out. |
| `check.kind.unproven` | Nothing else on your profile shows this. Add what shows it, or take it out. |
| `check.kind.conflict` | This does not agree with another part of your profile. Correct the one that is wrong. |
| `check.kind.vague` | This does not tell an employer what you do. Say it plainly. |
| `check.letter` | Check my letter |
| `check.letter.working` | Reading your letter |
| `check.letter.note` | AI reads your letter beside your CV and the job, and points out what an employer may doubt. It changes nothing. |
| `check.letter.done` | Here is what to look at. |
| `check.letter.clear` | Nothing stood out. Read it once more yourself before you send it. |
| `check.letter.failed` | We could not check this letter. Your letter is unchanged. Try again in a moment. |
| `check.letter.questions` | What the job may ask for |
| `check.proof.many` | Levav has not seen certificates for these. Add a photo of each to your profile, or keep only what you can show. |
| `check.letter.changed` | You have changed the letter since it was checked. Check it again when you are ready. |

## 45. Certificates seen by Levav (PDR-0054)

| Key | Copy |
|---|---|
| `cert.seen` | Certificate seen by Levav |
| `cert.seen.cv` | Certificate seen by Levav, not confirmed with the school |
| `cert.seen.hint` | A person at Levav has looked at this certificate. The school has not confirmed it. |
| `cert.none` | Have the certificate? Add a clear photo. Only you and Levav can see it, and we delete the photo once we have looked. |
| `cert.pending` | Waiting for Levav to look at your certificate. If you change this entry or your name first, we delete the photo and you can send it again. |
| `cert.done` | Levav has seen this certificate and deleted the photo. Employers see the mark on your CV and profile. If you change this entry or your name, the mark goes. |
| `cert.lapsed` | You changed this entry or your name after sending the certificate. Send it again so we can compare it. |
| `cert.rejected` | Not accepted: {note} You can send another photo. |
| `cert.add` | Add certificate |
| `cert.again` | Send another photo |
| `cert.sending` | Sending your certificate… |
| `cert.remove` | Remove certificate |
| `cert.remove.confirm` | Remove it? The mark on your CV goes too. |
| `cert.remove.yes` | Yes, remove it |
| `cert.remove.no` | Keep it |
| `cert.error.CERT_NOT_AN_IMAGE` | We could not read that file. Take a photo of the certificate, or choose a JPG or PNG picture. |
| `cert.error.CERT_TOO_SMALL` | That picture is too small to read. Take a clearer photo of the whole certificate. |
| `cert.error.CERT_TOO_LARGE` | That picture is too large. Take a new photo of the certificate. |
| `cert.error.CERT_TOO_SOON` | Wait a few seconds, then try again. |
| `cert.error.CERT_TOO_MANY` | You have 10 certificates waiting. Wait until Levav has looked at one. |
| `cert.error.CERT_ENTRY_GONE` | This entry is no longer on your profile. Reload the page. |
| `cert.error.generic` | That did not work. Check your connection and try again. |
| `cert.admin.tab` | Certificates ({count}) |
| `cert.admin.heading` | Certificates to check |
| `cert.admin.body` | Compare the name, qualification, school and year with the certificate. Mark it as seen only if they all agree. The photo is deleted as soon as you decide. This does not confirm it with the school. |
| `cert.admin.empty` | No certificates are waiting. |
| `cert.admin.error` | We could not load the certificates. Check your connection and try again. |
| `cert.admin.alt` | Certificate sent by {name} |
| `cert.admin.open` | Open full size |
| `cert.admin.name` | Name |
| `cert.admin.noYear` | No year given |
| `cert.admin.seen` | Everything agrees, mark as seen |
| `cert.admin.reject` | Not accepted |
| `cert.admin.notePlaceholder` | For example: the name on the certificate is different. |
| `cert.admin.CERT_CHANGED` | This entry or photo changed while you were looking. Look at it again. |
| `cert.admin.CERT_OWN` | This is your own certificate. Another admin must check it. |

## 46. Job alerts by email (PDR-0059)

| Key | Copy |
|---|---|
| `jobAlerts.title` | New jobs in your email |
| `jobAlerts.body` | Choose what you are looking for. We email you when new jobs are posted, and only then. |
| `jobAlerts.field.all` | All fields |
| `jobAlerts.type.all` | All job types |
| `jobAlerts.province.all` | All of Zambia |
| `jobAlerts.email` | Email address |
| `jobAlerts.frequency` | How often? |
| `jobAlerts.frequency.daily` | Daily |
| `jobAlerts.frequency.weekly` | Weekly |
| `jobAlerts.frequency.monthly` | Monthly |
| `jobAlerts.submit` | Create job alert |
| `jobAlerts.submitting` | Creating your alert… |
| `jobAlerts.note` | Free, and no account needed. Stop any time from the link in each email. An alert ends by itself after 12 months. |
| `jobAlerts.check.title` | Check your email |
| `jobAlerts.check.body` | Press the link in our message to start your alert. Nothing after a few minutes? Look in spam, or sign in with this address to start one at once. |
| `jobAlerts.on.title` | Your job alert is on |
| `jobAlerts.on.body` | We will email you when new jobs match. |
| `jobAlerts.another` | Create another alert |
| `jobAlerts.browse` | See open jobs |
| `jobAlerts.entry` | Get new jobs by email |
| `jobAlerts.nav` | Job alerts |
| `jobAlerts.manage.title` | Your job alert |
| `jobAlerts.manage.start.title` | Start your job alert? |
| `jobAlerts.manage.start` | Yes, start it |
| `jobAlerts.manage.for` | Sent to {email} |
| `jobAlerts.manage.ends` | Ends on {date} |
| `jobAlerts.manage.save` | Save |
| `jobAlerts.manage.saved` | Saved. |
| `jobAlerts.manage.stop` | Stop this alert |
| `jobAlerts.manage.ignore` | You did not ask for this? Tell us, and nobody can use this form to email you again. If you do nothing, no jobs are sent and we delete your address within 8 days. |
| `jobAlerts.manage.notMe` | This was not me |
| `jobAlerts.manage.stop.title` | Stop this job alert? |
| `jobAlerts.stopped.title` | This alert has stopped |
| `jobAlerts.stopped.body` | We have deleted your email address from it. We keep only a scrambled code of the address, so nobody can use this form to email you again and again. |
| `jobAlerts.gone.title` | This link no longer works |
| `jobAlerts.gone.body` | Open the newest email from Levav, or create a new alert. |
| `jobAlerts.error.ALERT_BUSY` | No more alerts can be started by email today. Try again tomorrow, or sign in with this address to start one now. |
| `jobAlerts.error.ALERT_TOO_MANY` | You already have three job alerts. Stop one first. |
| `jobAlerts.error.ALERT_TOO_FAST` | Too many tries from your connection. Wait an hour, then try again. |
| `jobAlerts.error.ALERT_UNAVAILABLE` | Job alerts are switched off at the moment. |
| `jobAlerts.error.email` | Enter an email address, for example name@example.com. |
| `jobAlerts.error.generic` | That did not work. Check your connection and try again. |
| `jobAlerts.mail.from` | Levav Talent |
| `jobAlerts.mail.confirm.subject` | Start your Levav job alert |
| `jobAlerts.mail.confirm.body` | Someone, we hope you, asked Levav to email new jobs to this address: {what}. |
| `jobAlerts.mail.confirm.action` | Start my job alert |
| `jobAlerts.mail.confirm.ignore` | If this was not you, do nothing and no jobs will be sent. To make sure nobody can use the form to email you again, open the link and press “This was not me”. |
| `jobAlerts.mail.subject.one` | 1 new job: {what} |
| `jobAlerts.mail.subject` | {count} new jobs: {what} |
| `jobAlerts.mail.heading` | {count} new jobs for you |
| `jobAlerts.mail.heading.one` | 1 new job for you |
| `jobAlerts.mail.more` | Showing the newest {shown} of {count}. |
| `jobAlerts.mail.view` | View job |
| `jobAlerts.mail.closes` | Closes {date} |
| `jobAlerts.mail.all` | See all matching jobs on Levav |
| `jobAlerts.mail.pay` | Never pay to apply for a job. |
| `jobAlerts.mail.why` | You get this because you created a job alert on Levav. It ends on {date}. |
| `jobAlerts.mail.manage` | Change or stop this alert |

## 47. What search engines and shared links show (PDR-0060)

| Key | Copy |
|---|---|
| `seo.home.title` | Levav: prove what you can do |
| `seo.home.description` | Levav helps people in Zambia get ready for work, show what they can do and get hired. Practise with Levav 28, build your Levav ID, take QuickWork, find jobs. |
| `seo.jobs.title` | Open jobs in Zambia · Levav |
| `seo.jobs.description` | Search open jobs across Zambia, see the ones that fit you and apply. Free to use, no outside ads, and you never pay to apply. |
| `seo.alerts.title` | New jobs in Zambia by email · Levav |
| `seo.alerts.description` | Choose your field, job type and province. Levav emails you when new jobs are posted. Free, and no account needed. |
| `seo.employers.title` | Hire people who are ready to work · Levav |
| `seo.employers.description` | Post a job free, find people whose profiles Levav has checked, or get a short piece of work done with QuickWork. |
| `seo.about.title` | What makes Levav different · Levav |
| `seo.about.description` | Practice for real work with Levav 28, a checked Levav ID, signed QuickWork and open jobs. Built in Zambia to help people get ready, be seen and get hired. |
| `seo.ai.title` | How Levav uses AI · Levav |
| `seo.ai.description` | Where Levav uses AI, what it never decides, and what happens to your information. |
| `seo.contact.title` | Contact Levav |
| `seo.contact.description` | Reach Levav Talent, a product of Créer Afrika, in Olympia, Lusaka. |
| `seo.job.title` | {title} at {employer} · Levav |
| `seo.job.description` | {title} at {employer}, {place}. See what the job needs and how to apply on Levav. |

## 48. QuickOffer (PDR-0063)

Owner's name for it, 28 Dec 2026. Never "bid": that says the lowest price wins.

| Key | Copy |
|---|---|
| `offer.send` | Send a QuickOffer |
| `offer.heading` | Your QuickOffer |
| `offer.private` | Only the client sees your offer. Other talent do not. |
| `offer.budget` | The client’s budget: {amount} |
| `offer.price` | Your price for the whole job (kwacha) |
| `offer.price.help` | At least K1,000. You can offer the budget, more or less. |
| `offer.date` | Day you can start |
| `offer.time` | Time |
| `offer.message` | Why you |
| `offer.message.help` | Say how you would do this work and what you have done like it. Leave out phone numbers, emails and links: you get each other’s number once you both sign. |
| `offer.submit` | Send QuickOffer |
| `offer.update` | Save changes |
| `offer.sending` | Sending… |
| `offer.sent` | Sent. The client can now choose your offer. You sign before anything is agreed. |
| `offer.change` | Change |
| `offer.withdraw` | Withdraw |
| `offer.withdraw.confirm` | Take this offer back? The client will no longer see it. |
| `offer.withdraw.yes` | Yes, withdraw it |
| `offer.back` | Back |
| `offer.mine.heading` | Your QuickOffers |
| `offer.mine.line` | K{amount} · can start {date} |
| `offer.state.sent` | Waiting for the client |
| `offer.state.lapsed` | Your start time is too near or has passed. Change it so the client can choose you |
| `offer.lapsed.client` | The start time in this offer is too near or has passed. {name} can change it. |
| `offer.lapsed.over` | The start time in this offer has passed. Post the task again with a new date. |
| `offer.task.reopen` | Open this task again |
| `offer.choose.work` | The work |
| `offer.choose.photo` | The client also sees your name, role and photo. |
| `offer.state.chosen` | Chosen. Open Bookings to read and sign |
| `offer.state.agreed` | Agreed |
| `offer.state.declined` | You declined the request |
| `offer.state.withdrawn` | Withdrawn |
| `offer.state.closed` | This task has closed |
| `offer.openBookings` | Open Bookings |
| `offer.list.heading` | QuickOffers |
| `offer.list.count` | {count} QuickOffers |
| `offer.list.count.one` | 1 QuickOffer |
| `offer.list.none` | No QuickOffers yet. Checked talent can see this task. |
| `offer.list.order` | People who have finished more QuickWork come first. Price does not change the order. |
| `offer.completed` | {count} QuickWork assignments finished |
| `offer.completed.one` | 1 QuickWork assignment finished |
| `offer.completed.none` | New on QuickWork |
| `offer.choose` | Choose {name} |
| `offer.choose.body` | {name} signs next. Nothing is agreed, and no money is due, until you have both signed. |
| `offer.choose.submit` | Sign and send to {name} |
| `offer.chosen` | Sent to {name}. When they sign, you will both see it in Bookings. |
| `offer.waiting` | Waiting for {name} to sign |
| `offer.waiting.help` | You can choose someone else if {name} says no, or if you cancel the request in Bookings first. |
| `offer.now` | {count} tasks of yours have QuickOffers to look at. |
| `offer.now.one` | 1 task of yours has QuickOffers to look at. |
| `booking.error.QW_OFFER_GONE` | This offer is no longer open. Refresh to see the latest. |
| `booking.error.QW_OFFER_CHANGED` | This offer has just changed. Read it again before you sign. |
| `booking.error.QW_OFFER_WAITING` | You are already waiting for someone to sign for this task, or it is agreed. |
| `booking.error.QW_OFFER_TASK` | This task is no longer open. |
| `booking.error.QW_OFFER_SELF` | This is your own task. |
| `booking.error.QW_OFFER_CHOSEN` | The client has chosen this offer. Open Bookings to sign or decline. |
| `booking.error.QW_OFFER_CONTACT` | Take out the phone number, email or link. You get each other’s number once you both sign. |
| `booking.error.QW_OFFER_TOO_MANY` | You have 20 offers waiting. Withdraw one before you send another. |
| `booking.error.QW_OFFER_FULL` | This task takes no more offers for now. |
| `booking.error.QW_OFFER_MESSAGE` | Write at least 20 characters about how you would do this work. |

## 49. QuickWork notices (PDR-0064)

Each step tells the other person: `line` on Levav, `heading`, `body` and `action` by email. Emails carry no words a member typed.

| Key | Copy |
|---|---|
| `notice.offer_received.line` | New QuickOffer on “{title}” |
| `notice.offer_received.heading` | You have a QuickOffer |
| `notice.offer_received.body` | Checked talent have started answering the task you posted on Levav. Compare their prices, start times and messages, then choose the person you want. |
| `notice.offer_received.action` | See your QuickOffers |
| `notice.offer_chosen.line` | The client chose your QuickOffer for “{title}”. Read and sign |
| `notice.offer_chosen.heading` | Your QuickOffer was chosen |
| `notice.offer_chosen.body` | A client on Levav chose your offer and signed. Read the agreement and sign it before the start time. Do not start work until the down payment is in your account. |
| `notice.offer_chosen.action` | Read and sign |
| `notice.booking_requested.line` | New booking request: “{title}”. Read and sign |
| `notice.booking_requested.heading` | Someone wants to book you |
| `notice.booking_requested.body` | A client on Levav wants to book you and has signed. Read the agreement, then sign or decline before the start time. |
| `notice.booking_requested.action` | Read and sign |
| `notice.booking_accepted.line` | “{title}” is signed by both. Send the down payment next |
| `notice.booking_accepted.heading` | Your booking is signed by both |
| `notice.booking_accepted.body` | The talent has signed, so your agreement is in place. Open Bookings for their number, send the 30% down payment directly to them, then mark it as sent. |
| `notice.booking_accepted.action` | Open the booking |
| `notice.booking_declined.line` | “{title}” was declined. You can choose someone else |
| `notice.booking_declined.heading` | Your booking was declined |
| `notice.booking_declined.body` | The talent cannot take this work. Nothing is owed. You can choose someone else on Levav. |
| `notice.booking_declined.action` | Choose someone else |
| `notice.booking_cancelled.line` | “{title}” was cancelled |
| `notice.booking_cancelled.heading` | A booking was cancelled |
| `notice.booking_cancelled.body` | The other person cancelled a QuickWork booking with you. Open Bookings to see what this means for any down payment. |
| `notice.booking_cancelled.action` | Open the booking |
| `notice.deposit_sent.line` | “{title}”: the client marked the down payment as sent. Check your account |
| `notice.deposit_sent.heading` | The client says the down payment is sent |
| `notice.deposit_sent.body` | The client marked your down payment as sent. Check your own account first, and confirm it on Levav only when the money is there. |
| `notice.deposit_sent.action` | Check and confirm |
| `notice.deposit_received.line` | “{title}”: the talent has the down payment. Work can start as agreed |
| `notice.deposit_received.heading` | Your down payment arrived |
| `notice.deposit_received.body` | The talent confirmed that your down payment arrived. The work can start as agreed. |
| `notice.deposit_received.action` | Open the booking |
| `notice.work_started.line` | “{title}”: the talent has checked in. Confirm they arrived |
| `notice.work_started.heading` | Work has started |
| `notice.work_started.body` | The talent has checked in. Open Bookings to confirm that they arrived. |
| `notice.work_started.action` | Open the booking |
| `notice.work_done.line` | “{title}” is marked as done. Check it against what you agreed |
| `notice.work_done.heading` | The work is marked as done |
| `notice.work_done.body` | The talent says the work is done. Check it against what you both agreed, then accept it on Levav and pay the balance directly. |
| `notice.work_done.action` | Check the work |
| `notice.work_accepted.line` | “{title}”: the client accepted your work. The balance is due |
| `notice.work_accepted.heading` | The client accepted your work |
| `notice.work_accepted.body` | The client accepted your work, so the balance is due. When it reaches your account, confirm it on Levav. |
| `notice.work_accepted.action` | Open the booking |
| `notice.payment_confirmed.line` | “{title}”: the other person confirmed the balance |
| `notice.payment_confirmed.heading` | A payment was confirmed |
| `notice.payment_confirmed.body` | The other person confirmed the balance for a QuickWork booking. Open Bookings to confirm your side. |
| `notice.payment_confirmed.action` | Open the booking |
| `notice.payment_settled.line` | “{title}” is paid and finished |
| `notice.payment_settled.heading` | This work is paid and finished |
| `notice.payment_settled.body` | You have both confirmed the balance, so this QuickWork booking is complete. The record stays in your Bookings, where the client can now leave a review. |
| `notice.payment_settled.action` | See the record |
| `notice.no_show.line` | “{title}”: the client says you did not come |
| `notice.no_show.heading` | The client says you did not come |
| `notice.no_show.body` | The client reported that you did not come for a QuickWork booking. Open Bookings to see the record and what happens to any down payment. |
| `notice.no_show.action` | Open the booking |
| `notice.no_show_withdrawn.line` | “{title}”: the client confirmed that you came |
| `notice.no_show_withdrawn.heading` | The client took back their report |
| `notice.no_show_withdrawn.body` | The client confirmed that you came after all. The booking carries on. |
| `notice.no_show_withdrawn.action` | Open the booking |
| `notice.review_received.line` | “{title}”: the client left a review |
| `notice.review_received.heading` | You have a new review |
| `notice.review_received.body` | The client of a paid QuickWork booking has reviewed your work. Open Bookings to read it and reply. |
| `notice.review_received.action` | Read the review |
| `notice.section` | QuickWork |
| `notice.open` | Open |
| `notice.many` | {count} new QuickWork updates |
| `notice.pledge.why` | QuickWork opens once you have signed the Levav Pledge. |
| `quickwork.choose.title` | What do you want to do? |
| `quickwork.choose.client` | Get work done |
| `quickwork.choose.client.body` | Find checked talent, or post a task and let them come to you. |
| `quickwork.choose.talent` | Earn from your skills |
| `quickwork.choose.talent.body` | See open tasks and send a QuickOffer, or list the time you have free. |

## 50. Full job details (PDR-0065)

| Key | Copy |
|---|---|
| `job.details.duties` | What you will do |
| `job.details.offered` | What is offered |
| `job.details.apply` | How to apply |
| `job.details.document` | Open the full job description |
| `scout.details.title` | Full job details |
| `scout.details.left` | {count} open jobs still show only a summary. |
| `scout.details.left.one` | 1 open job still shows only a summary. |
| `scout.details.body` | Levav reads each advert again and writes out all of it. It also does this by itself each morning. |
| `scout.details.working` | Writing them out now. Keep this page open, or leave and the rest are done in the morning. |
| `scout.details.start` | Write them out now |
| `scout.details.failed` | Could not read after three tries: {count}. Starting again tries them once more. |
| `job.details.admin.hidden` | Members cannot see this document yet. Open it first and check that it is this employer’s own job description. |
| `job.details.admin.shown` | Members can see this document. |
| `job.details.admin.show` | Show it to members |
| `job.details.admin.hide` | Hide it from members |

## 51. Page loading (PDR-0066)

| Key | Copy |
|---|---|
| `page.failed.title` | This page did not load |
| `page.failed.body` | Your connection may have dropped. Nothing you saved is lost. |
| `page.failed.action` | Try again |
| `page.noscript` | Levav needs JavaScript. Turn it on in your browser settings, then open this page again. |

## 52. Work and reviews on QuickWork (PDR-0067)

| Key | Copy |
|---|---|
| `work.heading` | Your work |
| `work.body` | Show clients what you have done. Add up to {max} photos of finished work, such as a garment, a website, a repaired engine or an event. |
| `work.rules` | Only work that you did yourself. Ask before you show other people or a client’s private information. |
| `work.noLinks` | Leave out phone numbers, emails and links, in the words and in the photo. |
| `work.check` | Levav checks each photo before clients see it. |
| `work.title` | What is it? |
| `work.title.help` | For example: school uniforms for 40 pupils |
| `work.about` | What did you do? (optional) |
| `work.photo` | Choose a photo |
| `work.photo.another` | Choose another photo |
| `work.photo.chosen` | The photo you chose |
| `work.photo.missing` | Choose a photo first. |
| `work.title.missing` | Say what the work is. |
| `work.add` | Add this work |
| `work.adding` | Adding… |
| `work.added` | Added. Clients see it once Levav has checked it. |
| `work.full` | You have added {max}, the most there can be. Remove one to add another. |
| `work.status.pending` | Waiting for Levav to check it |
| `work.status.approved` | Shown to clients |
| `work.status.rejected` | Not approved: {note} |
| `work.remove` | Remove |
| `work.remove.label` | Remove {title} |
| `work.remove.confirm` | Remove “{title}”? The photo is deleted. |
| `work.remove.yes` | Yes, remove it |
| `work.remove.no` | Keep it |
| `work.preview` | See what clients see |
| `work.load.error` | We could not load this. Check your connection and try again. |
| `work.error.WORK_NOT_AN_IMAGE` | We could not read that photo. Try a JPG or PNG photo. |
| `work.error.WORK_TOO_SMALL` | That photo is too small. Choose one at least 300 pixels on each side. |
| `work.error.WORK_TOO_LARGE` | That photo is too large. Choose another. |
| `work.error.WORK_FULL` | You already have the most there can be. Remove one to add another. |
| `work.error.WORK_DAILY` | You have added many photos today. Try again tomorrow. |
| `work.error.QW_OFFER_CONTACT` | Take out the phone number, email or link. Clients get your number once you have both signed. |
| `work.error.generic` | We could not save that. Check your connection and try again. |
| `show.open` | See work and reviews |
| `show.heading` | {name}’s work and reviews |
| `show.intro` | Reviews come only from clients with a signed Levav booking that both people marked as paid. |
| `show.hidden.none` | This is a preview. You are not in Find talent yet, because you have not saved your availability. |
| `show.hidden.paused` | This is a preview. You are not in Find talent, because your card is paused. |
| `show.hidden.ended` | This is a preview. You are not in Find talent, because your card is past its end date. |
| `show.hidden.age` | This is a preview. You are not in Find talent, because you have not confirmed your age. Save your availability to confirm it. |
| `show.hidden.other` | This is a preview. You are not in Find talent at the moment. |
| `show.hidden.still` | Clients with an open QuickOffer from you, and employers you let find you, can still see you. |
| `show.work` | Work |
| `show.work.note` | Added by {name}. Levav checks that the photos are suitable, not who did the work. |
| `show.work.none` | {name} has not added any work yet. |
| `show.reviews` | Reviews |
| `show.reviews.none` | No reviews yet. |
| `show.card.samples` | Photos of work |
| `rating.line` | {rating} out of 5 |
| `rating.count` | {count} reviews |
| `rating.count.one` | 1 review |
| `rating.none` | No reviews yet |
| `show.reviews.latest` | Showing the latest {shown} of {count}. |
| `rating.jobs` | {count} paid bookings |
| `rating.jobs.one` | 1 paid booking |
| `rating.how` | The average for quality, communication and initiative. Each client counts once. |
| `review.meta` | {hours} hours of work, {date} |
| `review.meta.one` | 1 hour of work, {date} |
| `review.reply.from` | {name} replied |
| `review.again.yes` | Would book again |
| `review.again.no` | Would not book again |
| `review.give` | Review this work |
| `review.give.why` | Say what you saw. It helps the next client choose, and it helps {name} get more work. |
| `review.give.public` | Members who can see {name}’s card will read this, without your name. {name} will know it is from you. You cannot change it after sending. |
| `review.start` | Did they start on time? |
| `review.start.on_time` | On time |
| `review.start.little_late` | A little late |
| `review.start.late` | Late |
| `review.completion` | Was the work finished as agreed? |
| `review.completion.fully` | Fully |
| `review.completion.mostly` | Mostly |
| `review.completion.partly` | Partly |
| `review.completion.not_done` | Not done |
| `review.quality` | Quality |
| `review.quality.1` | Most of it had to be redone |
| `review.quality.2` | Below what we agreed |
| `review.quality.3` | What we agreed |
| `review.quality.4` | Better than we agreed |
| `review.quality.5` | Excellent |
| `review.communication` | Communication |
| `review.communication.1` | I could not reach them |
| `review.communication.2` | I had to keep asking |
| `review.communication.3` | They answered when I asked |
| `review.communication.4` | They kept me informed |
| `review.communication.5` | They raised problems early, without excuses |
| `review.initiative` | Initiative |
| `review.initiative.1` | Waited to be told everything |
| `review.initiative.2` | Needed a lot of direction |
| `review.initiative.3` | Worked well once we agreed |
| `review.initiative.4` | Solved small problems alone |
| `review.initiative.5` | Saw what was needed before I did |
| `review.points` | {points} out of 5: {meaning} |
| `review.again` | Would you book them again? |
| `review.yes` | Yes |
| `review.no` | No |
| `review.comment` | Anything else? (optional) |
| `review.comment.help` | Leave out names, phone numbers and private details. |
| `review.missing` | Answer every question first. Only the comment is optional. |
| `review.missing.one` | Choose an answer. |
| `review.done` | Your review is sent. Thank you. |
| `review.short` | Write at least {min} characters. |
| `review.send` | Send review |
| `review.sending` | Sending… |
| `review.cancel` | Not now |
| `review.sent` | Your review |
| `review.received` | The client’s review |
| `review.reply` | Reply |
| `review.reply.label` | Your reply. Everyone who sees the review will see it. Leave out the client’s name and private details. You can reply once and cannot change it. |
| `review.reply.send` | Send reply |
| `review.report` | Ask Levav to check it |
| `review.report.label` | What is untrue or unfair about it? Only Levav reads this. |
| `review.report.send` | Send to Levav |
| `review.reported` | Levav is checking this review. It stays up until we have decided. |
| `review.kept` | Levav checked this review and kept it: {note} |
| `review.removed` | Levav took this review down: {note} |
| `review.error.REVIEW_NOT_PAID` | Reviews open once you have both confirmed the balance. |
| `review.error.REVIEW_DONE` | You have already reviewed this work. |
| `review.error.REVIEW_UNAVAILABLE` | This review cannot be changed now. |
| `review.error.QW_OFFER_CONTACT` | Take out the phone number, email or link. |
| `review.error.generic` | We could not save that. Check your connection and try again. |
| `showcase.admin.work` | Work to check |
| `showcase.admin.work.body` | Approve a photo if it plainly shows work, matches its words, and has no phone number, email, web address, private document or unsuitable content. |
| `showcase.admin.work.empty` | No work is waiting. |
| `showcase.admin.note` | Reason, shown to the person |
| `showcase.admin.approve` | Approve |
| `showcase.admin.reject` | Reject |
| `showcase.admin.reviews` | Reviews to check |
| `showcase.admin.reviews.body` | The talent says these are untrue or unfair. Compare them with the booking. A bad review is not a reason to take one down; a false, abusive or private one is. |
| `showcase.admin.reviews.empty` | No reviews are waiting. |
| `showcase.admin.client` | Client: {email} |
| `showcase.admin.times` | Booked for {start}. Checked in: {checked}. |
| `showcase.admin.notCheckedIn` | no check-in |
| `showcase.admin.reason` | {name} says: {note} |
| `showcase.admin.decision` | Your reason. The talent reads it, and so does the client if you take the review down. |
| `showcase.admin.keep` | Keep it up |
| `showcase.admin.remove` | Take it down |
| `showcase.admin.own` | You are part of this booking, so another admin has to decide it. |
| `showcase.admin.saved` | Saved. |
| `showcase.admin.error` | That did not save. It may already be decided. Reload and look again. |

## 53. The Levav 28 coach (PDR-0069)

| Key | Approved copy |
|---|---|
| `coach.title` | Talk it through with the coach |
| `coach.invite` | Say why you chose that. The coach will question it, show you how {name} might answer, and leave you with one thing to try. |
| `coach.start` | Talk it through |
| `coach.label` | Practice: no score, and employers do not see it |
| `coach.privacy` | The coach is AI, run by a service outside Zambia. It reads this workplace and situation, your job title and position, your decision and what you type. Levav keeps the conversation so you can read it again. Please leave out real people's names, health details and ID numbers. |
| `coach.consent` | I agree to Levav sending these details and what I type to the AI coach, and keeping the conversation |
| `coach.opening` | You have decided. What made you choose that, rather than the other two? |
| `coach.name` | Coach |
| `coach.you` | You |
| `coach.answers` | {name} answers |
| `coach.close.strong` | What worked |
| `coach.close.sharpen` | What to sharpen |
| `coach.close.words` | You could say |
| `coach.close.next` | Try this week |
| `coach.field` | Your answer |
| `coach.field.help` | A sentence or two is enough. |
| `coach.send` | Send |
| `coach.thinking` | The coach is thinking… |
| `coach.show` | Read your talk with the coach |
| `coach.care` | This sounds like more than practice, so the coach has stopped here. Your last message was not kept. You do not have to handle this alone. Talk to someone you trust. Lifeline Zambia listens free on 933, and children can call 116. If anyone is in danger now, call 999. |
| `coach.error.short` | Write a few words first. |
| `coach.error.consent` | Tick the box to agree first. |
| `coach.error.failed` | The coach could not answer just now. What you wrote is still here. Try again. |
| `coach.error.limit` | The coach has reached its limit for now. What you wrote is still here. Try again later, or carry on with your week. |
| `coach.error.unrelated` | The coach could not use that as an answer. Say it another way, about this situation. |
| `coach.error.movedOn` | This conversation has moved on. Here is where it stands. |
| `coach.earlier` | Talks from earlier weeks |
| `coach.earlier.day` | {week}, day {day} |

## 54. One CV and letter for every application (PDR-0070)

| Key | Approved copy |
|---|---|
| `welcome.cv.heading` | Your CV |
| `welcome.cv.help` | Add it once and use it for every job. |
| `welcome.cv.body` | Upload the CV you have and check what Levav reads from it, or type your details yourself. Levav then makes your CV, and a letter for each job you choose. |
| `welcome.cv.start` | Add my CV |
| `welcome.cv.later` | Do this later |
| `cv.reuse` | This CV is saved on Levav. It goes with every application you send from here. |
| `letter.preview` | How your letter will look |
| `letter.edit` | Change the words |
| `jobs.apply.cv.goes` | Your Levav CV goes with this application. |
| `jobs.apply.subtitle.unchecked` | {employer} will see your name, email, phone number, letter and the summary on your profile. |
| `jobs.apply.cv.later` | Levav has not finished checking this employer, so they cannot open your CV yet. They can once they are checked. |
| `jobs.employer.applicants.levavCv` | See CV |

## 55. Matches read by AI (PDR-0071)

| Key | Approved copy |
|---|---|
| `matches.ai.title` | Get closer matches |
| `matches.ai.body` | AI compares your CV with what employers are looking for, then shows you the jobs that fit and why. New matches appear in your alerts. You choose where to apply. |
| `matches.ai.start` | Turn on AI matching |
| `matches.ai.reading` | Checking {count} jobs against your CV. This can take up to a minute. |
| `matches.ai.reading.one` | Checking 1 new job against your CV. |
| `matches.ai.on` | AI matching is on. New jobs are checked when you open this page. |
| `matches.ai.paused` | AI matching is paused. Your matches come from the words in your profile. |
| `matches.ai.stop` | Turn off |
| `matches.ai.more` | Check the other {count} jobs |
| `matches.ai.more.one` | Check the other job |
| `matches.ai.failed` | We could not check the jobs just now. Your matches below still work. |
| `matches.ai.limit` | That is all the AI matching for today. Your matches below still work, and you can continue tomorrow. |
| `matches.ai.busy` | The jobs are still being checked. Try again in a minute. |
| `matches.ai.retry` | Try again |
| `matches.reason.read.strong` | Strong fit. Your profile says “{cv}”, and the job asks for “{job}”. |
| `matches.reason.read.possible` | Worth a look. Your profile says “{cv}”, and the job asks for “{job}”. |
| `matches.note.check` | The job asks for “{words}”. If you have it, add it to your profile. |

## 56. Describe who you need (PDR-0072)

| Key | Approved copy |
|---|---|
| `brief.title` | Describe who you need |
| `brief.body` | Tell us about the work in your own words. We show you only the people whose profiles answer it, and why. |
| `brief.label` | What will this person do, and what must they know? |
| `brief.placeholder` | We need a bookkeeper in Ndola who can do bank reconciliations and use Sage. At least 2 years of experience. Payroll would help. |
| `brief.start` | Find them |
| `brief.reading` | Reading what you need |
| `brief.short` | Write a little more, so we know what the work is. |
| `brief.check.title` | This is what we understood |
| `brief.check.body` | Remove anything that is not right. The people below change with it. |
| `brief.check.work` | The work |
| `brief.check.must` | Must have |
| `brief.check.helpful` | Helpful |
| `brief.check.also` | also counts: |
| `brief.check.years` | {count} years of experience |
| `brief.check.years.one` | 1 year of experience |
| `brief.check.remove` | Remove {words} |
| `brief.leftOut` | We left out {words}. Levav matches on talent, skill and experience, never on who someone is or where they are from. |
| `brief.empty` | We could not tell what the work is. Describe what the person will do each day. |
| `brief.found` | {count} people fit what you need |
| `brief.found.one` | 1 person fits what you need |
| `brief.found.more` | Showing the closest {count}. Add what matters most to narrow it. |
| `brief.none.title` | Nobody fits this yet |
| `brief.none.body` | We would rather say so than send you people who do not fit. Remove something from the list, or post the job free and let people come to you. |
| `brief.none.post` | Post a job free |
| `brief.fit.strong` | Strong fit |
| `brief.fit.possible` | Worth a look |
| `brief.met` | {need}: “{says}” |
| `brief.unsure` | {need}: ask them. Their profile says “{says}” |
| `brief.unused` | We could not match {words} alone. Describe the work, for example “caring for children”. |
| `brief.missing` | Not on their profile: {words}. Ask them about it. |
| `brief.years` | About {count} years of this work on their profile |
| `brief.years.one` | About 1 year of this work on their profile |
| `brief.years.none` | Less than a year of this work on their profile |
| `brief.level` | Their level: {level} |
| `brief.elsewhere` | Lives in {place} |
| `brief.again` | Describe someone else |
| `brief.everyone` | Or search everyone |
| `brief.failed` | We could not read that just now. You can still search below. |
| `brief.limit` | That is all for today. You can still search below. |
| `brief.busy` | Still reading. Try again in a minute. |

## 57. Privacy and terms (PDR-0073)

| Key | Approved copy |
|---|---|
| `legal.updated` | Last updated 2 January 2027 |
| `legal.privacy` | Privacy and cookies |
| `legal.terms` | Terms of use |
| `legal.agree.before` | By creating a Levav ID you agree to the |
| `legal.agree.middle` | . We use your information as the |
| `legal.agree.after` |  page explains. |
| `legal.alert.before` | How we use your email: |
| `privacy.title` | Privacy and cookies |
| `privacy.intro` | What Levav keeps about you, why, who sees it, and how to have it corrected or removed. |
| `privacy.who.title` | Who is responsible |
| `privacy.who.body` | Levav Talent is a product of Créer Afrika, the trading name of Creer Adworx Africa Limited, a company registered in Zambia (number 120241014484). Our address is at the foot of this page, and you can reach us from the contact page. |
| `privacy.keep.title` | What we keep |
| `privacy.keep.body` | Your name, email and password, which is stored scrambled. What you add to your profile, CV and letters: work, studies, skills, phone number, photo and proof of study. The jobs you save and apply for, and messages from employers who ask to talk to you. Your QuickWork card, tasks, offers, agreements, work pictures and reviews. Your Levav 28 practice, any readiness records, your signed pledge and your confirmation that you are 18 or over. For employers, the organisation and its jobs. If you ask for job alerts without an account, your email address and what you asked for. We also keep a scrambled record of sign-in attempts, to stop people guessing passwords. |
| `privacy.why.title` | Why we keep it |
| `privacy.why.body` | To run your account, show you jobs, send what you ask us to send, keep agreements both sides can read again, and keep Levav safe. Only your name, email and password are needed to join. Some things you choose to do need more: an employer needs a CV, for example. We do not sell your information. |
| `privacy.see.title` | Who sees it |
| `privacy.see.body` | When you apply for a job, that employer sees your application, your contact details and your whole Levav profile, even if your profile is closed to other employers. Verified employers can find your profile only when you open it to them and Levav has checked it, and they do not see your phone number or email until you agree. On QuickWork, signed-in members can see a card you publish. If you send an offer, that client sees your name, photo, past work and reviews. Once you both sign an agreement, each of you sees the other’s phone number. Levav staff see what they need to check profiles, jobs and problems. |
| `privacy.services.title` | Our service providers |
| `privacy.services.body` | Levav is built and run by Créer Afrika, a Zambian-owned company, and its hosting service, Créer Clouds, runs our mailboxes. Specialist providers handle other parts, such as secure sign-in, data storage, hosting, email delivery, employer logos and AI. Each one receives only what it needs to do its part, which can include your internet address. You can ask us for more detail at any time. |
| `privacy.where.title` | Where your information is processed |
| `privacy.where.body` | We use established international services where the technology we need, such as AI, is not readily available in Zambia. This means your information is stored and processed outside the country. |
| `privacy.ai.title` | AI |
| `privacy.ai.body` | AI helps with writing and reading. It does not decide who gets a job. What is sent, and when, is on its own page. |
| `privacy.cookies.title` | Cookies |
| `privacy.cookies.body` | We use one cookie, which keeps you signed in for up to 7 days. Your browser also holds a few small notes, such as a draft you have not finished. We use no advertising or tracking cookies, so there is no cookie banner to click. |
| `privacy.long.title` | How long we keep it |
| `privacy.long.body` | We keep your information while you have an account. Our record of sign-in attempts goes within 90 days of your last sign-in from that place. If you stop a job alert, we delete your email address from it and keep only a scrambled code of it, so nobody can use the form to email you again and again. An agreement or application that someone else relies on may be kept after you leave, where there is a good reason. |
| `privacy.rights.title` | Your rights |
| `privacy.rights.body` | You can ask for a copy of what we hold, have it corrected or removed, object to how we use it, or take it elsewhere. Write to us from the email on your account. If our answer is not good enough, you can complain to the Data Protection Commissioner of Zambia. |
| `privacy.children.title` | Under 18 |
| `privacy.children.body` | Employers cannot find anyone who has not confirmed that they are 18 or over. |
| `terms.title` | Terms of use |
| `terms.intro` | The rules for using Levav, in plain words. By creating a Levav ID you agree to them. |
| `terms.who.title` | Who we are |
| `terms.who.body` | Levav Talent is a product of Créer Afrika, the trading name of Creer Adworx Africa Limited, a company registered in Zambia (number 120241014484). Our address is at the foot of this page. |
| `terms.account.title` | Your account |
| `terms.account.body` | Use your own name and true information. Keep your password to yourself. One person, one Levav ID. |
| `terms.jobs.title` | Jobs |
| `terms.jobs.body` | Searching and applying are free, and no employer on Levav may ask you for money to apply. Some jobs here were first advertised elsewhere by the employer. We check what we can, but the employer decides who to hire and is responsible for what its advert says. We do not promise anyone a job. |
| `terms.employers.title` | Employers |
| `terms.employers.body` | Post only real jobs you are allowed to fill. Use a person’s details only for the work they applied for. Choose people for what they can do, never for who they are or where they are from. We do not list a job that asks for a sex, an upper age, a marriage status, a faith, a tribe, looks or an HIV status, unless it is a faith body asking for its own faith, and we take down any we find. |
| `terms.quickwork.title` | QuickWork |
| `terms.quickwork.body` | A QuickWork agreement is between the client and the person doing the work. Both should read it before signing. Levav gives you the agreement and a record of it, and is not a party to it. |
| `terms.money.title` | Money and refunds |
| `terms.money.body` | Levav is free during the pilot, so there is nothing for us to refund. QuickWork clients pay the person directly. Levav does not receive, hold or pay out that money and cannot refund it. What happens when work is cancelled is written in each agreement. If we start to charge, you will see the full price and the refund rules before you pay. |
| `terms.practice.title` | Levav 28 and AI |
| `terms.practice.body` | Levav 28 is practice. It is not a qualification and it does not change how employers see you. AI can make mistakes, so read what it writes before you use it. |
| `terms.content.title` | What you write and upload |
| `terms.content.body` | It stays yours. You let us show it to the people you choose, so Levav can work. Upload only what you have the right to use. |
| `terms.not.title` | What is not allowed |
| `terms.not.body` | False information, asking people for money, abuse, copying other members’ details, or trying to break into Levav. We may take down a listing or close an account that does this, and we will tell you why where we can. |
| `terms.law.title` | Problems and the law |
| `terms.law.body` | Write to us first and we will try to put it right. The laws of Zambia apply, and nothing here takes away a right the law gives you. |
| `terms.change.title` | Changes |
| `terms.change.body` | If we change these terms, the date at the top changes. If a change matters to you, we will tell you before it starts. |
| `seo.privacy.title` | Privacy and cookies · Levav |
| `seo.privacy.description` | What Levav keeps about you, why, who sees it, where it is kept, and how to have it corrected or removed. |
| `seo.terms.title` | Terms of use · Levav |
| `seo.terms.description` | The rules for using Levav for jobs, QuickWork and Levav 28, including money and refunds, in plain words. |

## 58. Work open to everyone (PDR-0074)

| Key | Approved copy |
|---|---|
| `openToAll.line` | We do not accept jobs that choose people by sex, age or tribe. |
| `openToAll.formHint` | List what the work needs: skills, experience, licences. Leave out sex, age, marriage, faith, tribe and looks. |
| `jobs.error.JOB_SHUTS_PEOPLE_OUT` | This part chooses people by who they are, not by what they can do: “{words}”. Levav only lists jobs that are open to everyone who can do the work. |
| `quickwork.error.QW_SHUTS_PEOPLE_OUT` | This part chooses people by who they are, not by what they can do: “{words}”. Levav only lists tasks that are open to everyone who can do the work. |
| `openToAll.admin.doubt` | Check this before you approve. These words may choose people by who they are: “{words}”. If the employer wants only some people, reject the job. |
| `openToAll.admin.approve` | Open to everyone: approve |
