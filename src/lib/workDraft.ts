// What a person typed about their work for Levav 28, kept in this tab so a failure never makes them type it twice.
const KEY = 'levav28.draft';

export interface WorkDraft { work: string; goal: string; seniority: string | null }

export function readWorkDraft(): WorkDraft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? '{}') as Partial<WorkDraft>;
    return { work: String(saved.work ?? ''), goal: String(saved.goal ?? ''), seniority: saved.seniority ?? null };
  } catch { return { work: '', goal: '', seniority: null }; }
}

export function saveWorkDraft(draft: WorkDraft) {
  try { sessionStorage.setItem(KEY, JSON.stringify(draft)); } catch { /* Storage can be blocked; the form still works. */ }
}

/** Once a week has been written from it, and at sign-out. */
export function clearWorkDraft() {
  try { sessionStorage.removeItem(KEY); } catch { /* As above. */ }
}
