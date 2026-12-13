# WP-0704 — CV and cover letters (PDR-0022)

**Reference:** mokaru.co: one base profile reused for every application, tailored copies per job, PDF export.
**Owner decisions (2026-12-09):** no AI in v1; free basics, paid extras.

## Free now
1. **CV from the Levav profile** (`/cv`). No retyping: name, headline, town and province, phone, email, summary (bio), skills, languages, experience (description lines become bullets), education.
   - Two templates: *Classic* (plain and single-column, so hiring software can read it) and *Levav* (Copper & Malachite).
   - A4 print stylesheet, so "Save as PDF" uses the browser itself: zero extra download and selectable text.
2. **Checklist** of what would strengthen the CV. Text only; never a score (WRI-001: no bare readiness numbers).
3. **Cover letter draft** (`/cv/cover-letter?job=<id>` or a typed employer and role).
   - The draft is built only from the person's own profile and the job. Matched skills are an exact comparison of the job's skills with theirs.
   - The person edits everything before use. Nothing is stored on the server in v1.
   - Every sentence the draft uses comes from the copy dictionary (LANG-005). No invented facts (AI-007, invariant 9).
4. **Employer CV** (`/talent/:id/cv`): the same document for an employer allowed to see the profile.
   - Contact details print only if they were released.
   - A footer states that experience and education are self-declared (PROF-001).

## Paid later (needs Lenco, PDR-0034; was Techpay, WP-0705)
Tailored CV copies per job with skills matching, saved versions and letters, extra templates, AI rewriting with accept/reject on each change (AI-004).

## Acceptance
- A member with a profile reaches a printable A4 CV in either template. A member without a profile is sent to build one.
- The cover-letter draft contains no fact absent from the profile or the job.
- The employer CV never shows contact details that `getForEmployer` withheld.
- No new copy outside §21. axe contrast baseline holds. No horizontal overflow at 390 px.
