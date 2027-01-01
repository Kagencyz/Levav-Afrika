// PDR-0031: how a match explains itself. Every line is approved copy (§29);
// there is no percentage or score.
import { Check, Info } from 'lucide-react';
import type { inferRouterOutputs } from '@trpc/server';
import type { AppRouter } from '@api/router';
import { t } from '@/copy';
import { joinList } from '@/lib/coverLetter';
import { JobCard, label } from '@/components/jobs/jobUi';

export type MatchesResult = inferRouterOutputs<AppRouter>['jobs']['myMatches'];
export type MatchItem = Extract<MatchesResult, { state: 'ok' }>['matches'][number];
type Reason = MatchItem['reasons'][number];
type Note = MatchItem['notes'][number];

export function reasonText(reason: Reason): string {
  switch (reason.kind) {
    case 'role': return t('matches.reason.role', { role: reason.role });
    case 'field': return t('matches.reason.field', { field: reason.field });
    case 'experience': return t('matches.reason.experience', { title: reason.title });
    case 'skills': return t('matches.reason.skills', { skills: joinList(reason.skills) });
    case 'level': return t('matches.reason.level', { level: label('jobs.seniority', reason.level) });
    case 'place': return t('matches.reason.place', { province: reason.province });
    case 'remote': return t('matches.reason.remote');
    case 'read': return t(`matches.reason.read.${reason.fit}`, { cv: reason.cv, job: reason.job });
  }
}

export function noteText(note: Note): string {
  switch (note.kind) {
    case 'missingSkills': return t('matches.note.missingSkills', { skills: joinList(note.skills) });
    case 'level': return t('matches.note.level', { level: label('jobs.seniority', note.level) });
    case 'check': return t('matches.note.check', { words: note.words });
    case 'elsewhere': return t('matches.note.elsewhere', { place: note.place });
  }
}

/** One match: the job card, then why it fits and what is worth knowing. */
export function MatchCard({ match }: { match: MatchItem }) {
  return (
    <article aria-label={match.job.title} className="rounded-2xl border border-rule bg-paper">
      <JobCard job={match.job} bare />
      <div className="grid gap-5 px-5 pb-5 pt-4 sm:grid-cols-2">
        <section>
          <h3 className="label-mono text-ink-muted">{t('matches.why')}</h3>
          <ul className="mt-2 space-y-2">
            {match.reasons.map((reason) => (
              <li key={reason.kind} className="flex gap-2 text-sm leading-relaxed text-ink">
                <Check size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-malachite" />
                <span>{reasonText(reason)}</span>
              </li>
            ))}
          </ul>
        </section>
        {match.notes.length > 0 && (
          <section>
            <h3 className="label-mono text-ink-muted">{t('matches.notes')}</h3>
            <ul className="mt-2 space-y-2">
              {match.notes.map((note) => (
                <li key={note.kind} className="flex gap-2 text-sm leading-relaxed text-ink/80">
                  <Info size={16} aria-hidden="true" className="mt-0.5 shrink-0 text-copper-deep" />
                  <span>{noteText(note)}</span>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  );
}
