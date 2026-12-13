# Prototype reference (archived 13 Dec 2026)

**Why this exists.** Before Levav was rebuilt on real data, a clickable prototype showed the full product vision. Its pages ran on invented data stored in the visitor's browser, and PDR-0025 switched them off on 11 Dec 2026. This document keeps the ideas, wording and layouts so the owner's vision is not lost when the prototype code is deleted.

**What to trust here.** The *concepts* are the owner's. Every *figure, name, organisation, rating and amount* in the prototype was invented sample data and must never be shown as real (invariant 9). Examples: "120+ Active Gigs", "2,400+ Completed", "4.7 Avg Rating", "2,500+ Verified Talents", the leadership names on the old About page, Teach For Zambia, Zambia Organics and FinVentures Zambia.

**Product authority.** The Master PRD v4.1 decides how each feature is built. Where the prototype and the PRD differ, the PRD wins. The differences that matter are noted below.

**Recovering the code.** The full prototype is in git history. Check out commit `6187b32` (the last `main` before deletion) to see any page as it was.

## The owner's intent (13 Dec 2026, in his words, lightly edited)

> The backbone of why we created Levav is that people should see what somebody can do, not just what they have written. Employees struggle to find a place that does not only use their CVs but creates opportunities for them to show what they can do beyond what is written.

**Levav 28.** CONFRONT, DISSECT, OWN and EXECUTE are really about critical thinking and diligence. Employers struggle to find these qualities. Levav 28 gives both employees and employers an opportunity: the employee shows what they can do, and the employer sees it.

**QuickWork.** It is designed to help qualified people who have been waiting a long time for formal jobs:
- **For talent.** Only verified talents can take part. A person lists their time, for example "I've got a 3-hour window", or 4 hours, 1 week or 2 weeks, and makes some money while they wait. The goal is to move away from "I've just been looking for a job".
- **For buyers.** A new startup can hire an accountant for 4 hours at a small rate instead of paying an old consulting firm. A shop can get someone to run its errands.

Levav aims at great jobs, but not everyone will get one at once.

---

| Concept | Status | PRD section | Screenshot |
|---|---|---|---|
| **WRI** (readiness) | **Built for real** (PR #36). Unaffected | §12 | (live at /wri) |
| **Levav 28** | Planned. Prototype archived here | §13 | `prototype-archive/levav28.jpg` |
| **QuickWork** | Planned. Prototype archived here | §14 | `prototype-archive/quickwork.jpg` |
| **Levav Impact** | Planned. Prototype archived here | §20 | `prototype-archive/impact.jpg` |
| **Levav Learn** | Planned. Prototype archived here | §21 | `prototype-archive/learn.jpg` |
| **Professional feed** | Planned. Prototype archived here | §23 | `prototype-archive/feed.jpg` |
| Skill gap, Smart match | Superseded by WRI explanations and "Your matches" | §12, §18 | `skill-gap.jpg`, `smart-match.jpg` |
| Messages | Planned later (contact requests today) | none | `messages.jpg` |
| Projects, milestone payments | Planned with QuickWork | §14 | `projects.jpg` |
| Employer analytics | Planned once real hiring data exists | §16 | `employer-analytics.jpg` |

---

## Levav 28

**The idea.** A 28-day guided transformation in four phases, each a week long:

- **CONFRONT** (days 1–7): face your gaps honestly.
- **DISSECT** (days 8–14): break down your craft and your performance.
- **OWN** (days 15–21): take ownership of your path.
- **EXECUTE** (days 22–28): deliver, and leave with proof.

Tagline: "28 days. One transformed professional."

**Prototype screen.** The screen showed four phase cards, "You are on Day N of 28" with a percentage bar, a row of day tiles (future days locked), today's card (number, phase badge, title, subtitle, three tasks), and a "Your journey" panel (days done, tasks crushed, current phase). Tasks were typed action, reflection, quiz, upload or external, and many linked out to QuickWork, Learn or Impact.

**What the PRD requires (build to this, not to the prototype).** §13 makes Levav 28 an *adaptive workforce simulation*. The user enters a persistent simulated workplace with a manager, colleagues and realistic tasks, and the experience must feel like entering a workplace, not answering a questionnaire. The first 28 days set a readiness baseline, and readiness keeps evolving afterwards. Results feed WRI as evidence through the server pipeline, never as a client-computed score (invariants 1 and 11).

**Where the prototype contradicts the PRD (do not carry these over):**
- **Structure.** The prototype used four 7-day phases. §13.3 sets six:
  - Days 1–5: Baseline and work habits.
  - Days 6–10: Reasoning and execution.
  - Days 11–15: Complexity and collaboration, ending in an evidence-sufficiency checkpoint.
  - Days 16–21: Pressure and adaptability.
  - Days 22–27: Integrated workplace performance, a multi-day capstone.
  - Day 28: Baseline readiness report and next plan.
- **Day 28.** The prototype ended with "Levav Graduate" and a certificate. L28-006 forbids presenting Day 28 as graduation: the report recommends a next path.
- **Day 15.** The checkpoint depends on evidence sufficiency, not on reaching the calendar day (L28-005).
- **Assessment versus development.** Not every activity affects WRI (L28-003). The prototype's course completions, star reviews and self-ratings are not readiness evidence (invariant 6).
- **Links.** Task links to /skill-gap, /learn and similar retired pages no longer exist.

The CONFRONT / DISSECT / OWN / EXECUTE names are the owner's language and may survive as voice. Their weekly structure may not.

**The prototype's 28-day plan.** It is kept as a record of tone and of task ideas only. It is not a scenario design; rework any item into a §13.3 work scenario before use.
### CONFRONT

**Day 1: Meet Yourself.** _Honest self-assessment. Who are you really?_
- (action) Complete your Levav ID profile: Fill in all profile fields — be honest about your current skills and gaps. [links to /dashboard]
- (reflection) Rate yourself honestly: Rate your confidence, communication, and leadership on a scale of 1-10. No one sees this but you.
- (reflection) Write your "before" statement: Describe where you are today professionally. What are you struggling with? What do you want to change?

**Day 2: The Mirror.** _CONFRONT your gaps. No excuses._
- (reflection) Identify your top 3 skill gaps: Research 3 roles you want. List the skills you are missing for each.
- (quiz) Take the Skill Gap Assessment: Complete a short assessment to identify your weakest areas. [links to /skill-gap]
- (external) Share one gap with the community: Post in your cohort channel about one skill gap. Vulnerability builds connection.

**Day 3: First Step.** _Pick up your first QuickWork™._
- (action) Browse QuickWork™ gigs: Look through available gigs and find one that matches your current skills. [links to /quickwork]
- (action) Apply to your first gig: Submit a thoughtful application. Explain why you are the right person.
- (reflection) Set your work schedule: Block out time on your calendar for gig work. Treat it like a real job.

**Day 4: Learn Something.** _Start your first lesson._
- (action) Enroll in a Learn course: Find a course in your field and enroll. Commit to finishing it. [links to /learn]
- (action) Complete Lesson 1: Finish the first lesson of your chosen course. Take notes.
- (external) Share one key takeaway: Post one thing you learned in your cohort channel.

**Day 5: Give Back.** _Volunteer at a Levav Impact™ partner._
- (action) Find an Impact opportunity: Browse NGOs and community organizations that need your skills. [links to /impact]
- (action) Apply to volunteer: Submit a volunteer application. Even 2 hours counts.
- (reflection) Document your commitment: Write a short post about why you chose this cause.

**Day 6: The Grind.** _CONFRONT the hard work._
- (action) Work on your gig: Spend at least 2 hours on your QuickWork™ gig. Deliver something.
- (action) Complete Lesson 2: Continue your learning journey. Finish the next lesson. [links to /learn]
- (reflection) Track your time: Log your hours honestly. Accountability is a skill.

**Day 7: Week 1 Checkpoint.** _Review. Reflect. Recalibrate._
- (quiz) Complete the Week 1 review: Answer reflection questions about your first week.
- (action) Review your progress: Review the work you completed this week. [links to /dashboard]
- (external) Celebrate small wins: Share one win from this week with your cohort. You have earned it.


### DISSECT

**Day 8: Deep Dive.** _DISSECT your craft._
- (action) Complete Lesson 3: Push through the hard parts of your course. [links to /learn]
- (action) Submit gig milestone: Send your employer a progress update. Communication builds trust.
- (action) Study a champion's journey: Read or watch a Levav Champion's story. What can you learn? [links to /learn]

**Day 9: Feedback Loop.** _DISSECT your performance._
- (action) Request feedback on your gig: Ask your employer for honest feedback on your work so far.
- (reflection) Reflect on the feedback: Write down what you heard. What will you do differently?
- (external) Join a peer review session: Attend a cohort peer review call. Give and receive feedback.

**Day 10: Skill Sprint.** _DISSECT and sharpen._
- (action) Complete a course project: Finish a hands-on project from your Learn course. [links to /learn]
- (action) Complete your volunteer hours: Finish your committed volunteer hours at the NGO.
- (action) Update your portfolio: Add your new project to your Levav profile. [links to /dashboard]

**Day 11: Network.** _DISSECT your connections._
- (action) Reach out to a champion: Send a thoughtful message to a Levav Champion in your field.
- (external) Attend a virtual event: Join a Levav community event or webinar.
- (external) Help someone in your cohort: Answer a question or share a resource with a fellow learner.

**Day 12: Deliver.** _DISSECT your work quality._
- (action) Submit your completed gig: Deliver your final work to the employer. Make it excellent.
- (action) Request a review: Ask your employer to leave a review of your work.
- (reflection) Document what you learned: Write a case study about your gig experience. What worked? What did not?

**Day 13: Double Down.** _DISSECT your weaknesses._
- (action) Apply for a second gig: Now that you have experience, apply for a more challenging gig. [links to /quickwork]
- (action) Start a second course: Begin learning in a complementary skill area. [links to /learn]
- (quiz) Reassess your skill gaps: Take the skill gap assessment again. Have you improved? [links to /skill-gap]

**Day 14: Week 2 Checkpoint.** _DISSECT your progress._
- (quiz) Complete Week 2 review: Reflect on your growth over the past two weeks.
- (external) Celebrate with your cohort: Share your biggest win from Week 2.
- (reflection) Plan Week 3 goals: Set specific, measurable goals for the next phase.


### OWN

**Day 15: Take Ownership.** _OWN your path._
- (action) Create something original: Build a small project, write an article, or create a design entirely your own.
- (action) Complete your first course: Finish the Learn course you started. Claim your certificate. [links to /learn]
- (reflection) Write your OWN manifesto: Write 3 paragraphs about who you are becoming. No limits.

**Day 16: Teach.** _OWN by teaching others._
- (external) Mentor a new cohort member: Help someone who is behind you in the program.
- (action) Share your knowledge: Create a short post or video teaching one thing you have learned.
- (action) Complete your second gig: Deliver excellent work on your second QuickWork™ gig.

**Day 17: Build.** _OWN your portfolio._
- (action) Polish your Levav profile: Add all your completed work, reviews, and certificates. [links to /dashboard]
- (action) Complete another volunteer session: Return to your Impact partner. Consistency matters. [links to /impact]
- (action) Get a positive review: Earn a 4+ star review on your completed work.

**Day 18: Specialize.** _OWN your niche._
- (reflection) Choose your specialization: Decide on one area to become exceptional at.
- (action) Deep-dive course: Start an advanced course in your specialization. [links to /learn]
- (action) Apply to a premium gig: Apply for a higher-budget gig in your specialty area. [links to /quickwork]

**Day 19: Lead.** _OWN your influence._
- (external) Lead a cohort discussion: Facilitate a group discussion or study session.
- (action) Volunteer as a team lead: Take a leadership role in your Impact project. [links to /impact]
- (action) Request a recommendation: Ask someone you have worked with to write you a recommendation.

**Day 20: Iterate.** _OWN your improvement._
- (action) Complete another course module: Keep learning. Momentum compounds. [links to /learn]
- (action) Deliver another gig milestone: Consistent delivery builds your reputation.
- (reflection) Reflect on your transformation: Compare yourself today to Day 1. What has changed?

**Day 21: Week 3 Checkpoint.** _OWN your progress._
- (quiz) Complete Week 3 review: Assess your progress across all dimensions.
- (action) Review your progress: Review the work you completed this week. [links to /dashboard]
- (reflection) Plan your EXECUTE phase: Set goals for the final week of transformation.


### EXECUTE

**Day 22: The Sprint.** _EXECUTE with everything you have._
- (action) Pick up an urgent gig: Find a gig with a tight deadline. Test yourself under pressure. [links to /quickwork]
- (action) Accelerate your learning: Complete two lessons in one day. Sprint mode. [links to /learn]
- (external) Help someone complete a challenge: Support a struggling cohort member. Teaching reinforces learning.

**Day 23: Excellence.** _EXECUTE at your highest level._
- (action) Deliver exceptional work: Go above and beyond on your current gig. Make the client say "wow".
- (action) Complete your specialization course: Finish your advanced course. Claim your certificate. [links to /learn]
- (action) Document your best work: Create a showcase of your best deliverables from the program.

**Day 24: Legacy.** _EXECUTE for impact._
- (action) Complete your Impact project: Deliver your volunteer project. Document the impact. [links to /impact]
- (action) Get a 5-star review: Earn a top review by delivering outstanding work.
- (reflection) Write an impact report: Document what your volunteer work achieved for the community.

**Day 25: Showcase.** _EXECUTE your presentation._
- (action) Create your portfolio showcase: Compile your best work into a presentable portfolio. [links to /dashboard]
- (upload) Record a 2-minute intro video: Create a short video introducing yourself and your skills.
- (external) Share your portfolio: Post your portfolio in the community for feedback.

**Day 26: Connect.** _EXECUTE your network._
- (action) Apply to 3 opportunities: Apply to real jobs or gigs using your new profile and portfolio. [links to /opportunities]
- (external) Attend a networking event: Join a Levav networking event. Make 3 new connections.
- (action) Follow up with a champion: Revisit a champion connection. Share what you have built.

**Day 27: Final Push.** _EXECUTE the last mile._
- (action) Complete all pending tasks: Go back and finish any incomplete tasks from previous days.
- (action) Deliver final gig work: Complete all outstanding gig deliverables.
- (reflection) Write your transformation story: Document your full 28-day journey. This is your story.

**Day 28: Levav Graduate.** _You are not the same person who started._
- (quiz) Complete the Final Assessment: Demonstrate everything you have learned in the final assessment.
- (action) Claim your Levav 28™ Certificate: Download your certificate of completion. You earned it.
- (reflection) Write your "after" statement: Compare to your Day 1 statement. Celebrate the transformation.
- (external) Become a mentor: Commit to helping the next cohort. Leadership is service.

---

## QuickWork

**The idea.** "Capable and available. Not idle." No one with a working mind and body should wait idle for a formal offer. Lend 3 hours, 2 days or 2 months, get paid, and build a work record through completed work. The prototype showed three promises ("Your time, your terms", "Built for startups too", "Build a work record"), tabs for Available gigs, My applications and Completed, and "Post a gig" for clients.

**Prototype gig fields.** Title, description, category, skills, budget, duration, location, employer, employer rating, posted date, deadline, applicant count, and status (open, in progress, completed, closed). After completion: a review and a rating.

**What the PRD adds.** §14: QuickWork is "not a side-gig board" but Levav's immediate economic-activation and E3 evidence engine. It serves both talent between roles and startups that need capability before a permanent hire. Engagement types (§14.1, full list): micro-task, hourly capacity, fixed project, short contract, fractional role, recurring support, and outcome-based assignment. Completed, verified work becomes evidence. It needs real payments (Techpay), dispute handling and verified clients before it can go live.

---

## Levav Impact

**The idea.** "Contribution matters." Capability should be matched with contribution. The prototype let members browse volunteer opportunities (search by cause, skill or organisation), apply with a message and committed hours, track "My Impact", and let organisations post and manage opportunities and applicants (pending, accepted, declined, completed).

**Prototype fields.** Organisation, type (education, environment and so on), location, description, hours required, skills, commitment.

**What the PRD adds (firm rules).** §20: Impact is a first-class contribution system. Only verified organisations publish opportunities (IMPACT-001). Its types (IMPACT-001, full list) are skilled volunteering, community projects, mentorship and professional service, pro bono professional assignments, time-bound campaigns and field initiatives, and organisational service placements with defined outputs. It must never become disguised unpaid employment: contribution is shown as contribution, never as a job, and the user must know which pathway they are on. Participation never raises WRI on its own (IMPACT-002, invariant 5). Only sufficiently verified observations count as evidence (IMPACT-002).

---

## Levav Learn

**The idea.** Short courses led by practitioners ("Champions"), with lessons as video, article, quiz or project, plus enrolment, progress and completion. Prototype course titles: Professional Development Fundamentals, UX Design for African Markets, Data Science for African Problems, Champion Leadership Program, Full-Stack Web Development.

**What the PRD adds.** §21: course completion alone never raises WRI (LEARN-002, invariant 6). Only demonstrated, assessed skill becomes evidence. The platform must also work on low bandwidth: no surface may depend on video loading (AFR-002).

---

## Professional feed

**The idea.** A community feed of posts tagged by mood (milestone, launch, learning, community, idea, quick win), with likes and comments, and with author name, role and city shown.

**What the PRD adds.** §23: social activity never affects readiness (FEED-008, invariant 4). There is no unsourced news (FEED-005), and no surface may depend on media loading (FEED-007).

---

## Smaller prototype screens

- **Skill gap:** "Select a role to compare required skills" showed a bar chart of your level against the required level, with suggestions. It is superseded by WRI explanations and, later, Role Fit (kept separate from WRI, invariant 3).
- **Smart match:** sample job matches with salaries. It is superseded by "Your matches", which must use real listings and plain reasons, and no invented salaries (COMP-003).
- **Messages:** a two-pane inbox. Real contact goes through contact requests today (/profile/create#requests).
- **Projects, milestone payments, contracts:** client and talent project rooms, all tied to QuickWork payments. Planned with QuickWork.
- **Employer analytics:** "Track your recruitment performance", a recruitment overview with funnel and cost-per-hire figures. Planned under §16 (Employer Intelligence) once real hiring data exists.
