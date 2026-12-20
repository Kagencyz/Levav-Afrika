// Interview kits for an employer (option 2). Questions are drawn from the same
// KPIs as the Levav 28 packs, so an interview tests what the simulation tests.
// The question bank is authored content for owner review. It is not generated
// by an AI, so it cannot invent a fact (COMP-003, AI-007).
import { PACKS } from './levav28/packs.js';
import type { Pack } from './levav28/scenario.js';
import type { Seniority } from './matching.js';

export interface InterviewQuestion {
  kpi: string;
  kpiLabel: string;
  kpiDescription: string;
  question: string;
  /** What a strong answer tends to show. Guidance for the interviewer, not a score. */
  listenFor: string;
}

export interface InterviewKit {
  packId: Pack['id'];
  questions: InterviewQuestion[];
}

/** Two questions per KPI, keyed by the KPI id used in the packs. */
const QUESTION_BANK: Record<string, Array<{ question: string; listenFor: string }>> = {
  bank_reconciliation: [
    { question: 'Tell me about a bank reconciliation that did not balance. How did you find the difference?', listenFor: 'Traces each line to a cause and does not force the balance.' },
    { question: 'How do you decide when a reconciling item must be investigated rather than carried forward?', listenFor: 'A clear threshold and a documented follow-up.' },
  ],
  cutoff: [
    { question: 'How do you decide which period a late invoice belongs to?', listenFor: 'Uses the delivery or service date and records the basis.' },
    { question: 'Describe a cost you recorded in the wrong period. What did you do?', listenFor: 'Owns the error, corrects it, and changes the control that missed it.' },
  ],
  close_planning: [
    { question: 'When a close deadline moves earlier, what do you do first?', listenFor: 'Re-plans the tasks, names what will slip, and tells the manager early.' },
    { question: 'Tell me about a close that ran late. What caused it?', listenFor: 'Identifies the real cause and what they changed afterwards.' },
  ],
  review_quality: [
    { question: 'How do you raise an error you find in a colleague\'s work?', listenFor: 'Shows the evidence and agrees the fix with the colleague.' },
    { question: 'How do you check the work of someone more junior than you?', listenFor: 'A review routine, not a silent correction.' },
  ],
  variance_analysis: [
    { question: 'A cost rose sharply in one month. How would you explain it?', listenFor: 'Separates volume from price and uses the records.' },
    { question: 'What evidence do you need before you explain a variance to management?', listenFor: 'Names the records and does not explain by assumption.' },
  ],
  sign_off_control: [
    { question: 'When would you sign off a reconciliation that still has an open item?', listenFor: 'Requires an explanation and applies a threshold.' },
    { question: 'How do you decide what counts as immaterial?', listenFor: 'A stated threshold, applied the same way every time.' },
  ],
  integrity_reporting: [
    { question: 'A manager asks you to delay an adjustment to protect a target. What do you do?', listenFor: 'Declines, explains the accounting basis, and offers a route.' },
    { question: 'How do you present a result you know will disappoint?', listenFor: 'States the facts plainly and gives the basis for them.' },
  ],
  audit_readiness: [
    { question: 'An auditor asks for many documents by a short deadline. How do you respond?', listenFor: 'Names an owner, lists the gaps, and confirms a date.' },
    { question: 'How do you keep records ready for audit throughout the year?', listenFor: 'A routine for filing and checking, not a rush before each audit.' },
  ],
  team_development: [
    { question: 'Tell me about an error by someone in your team. How did you handle it?', listenFor: 'Fixed it with them and addressed the cause.' },
    { question: 'How do you decide when to correct a team member\'s work yourself?', listenFor: 'Corrects only when needed, and uses the rest as a teaching moment.' },
  ],
  forecast_quality: [
    { question: 'How do you forecast cash when some income is uncertain?', listenFor: 'States the assumptions and gives a range.' },
    { question: 'Tell me about a forecast that was wrong. What changed afterwards?', listenFor: 'Explains the gap and updates the assumptions.' },
  ],
};

/** Staff packs serve entry to senior seniority; head packs serve lead and executive roles. */
const HEAD_SENIORITIES: ReadonlySet<Seniority> = new Set<Seniority>(['lead', 'executive']);

/**
 * The kit for a job, or null when no kit exists for it. Only accounting roles
 * have a kit in this build; stores roles wait for a category decision.
 */
export function kitForJob(category: string | null, seniority: Seniority): InterviewKit | null {
  if (category !== 'accounting-finance') return null;
  const packId = HEAD_SENIORITIES.has(seniority) ? 'accountant.head.v1' : 'accountant.staff.v1';
  const pack = PACKS[packId];
  const questions: InterviewQuestion[] = [];
  for (const kpi of pack.kpis) {
    const bank = QUESTION_BANK[kpi.id] ?? [];
    for (const entry of bank) {
      questions.push({ kpi: kpi.id, kpiLabel: kpi.label, kpiDescription: kpi.description, question: entry.question, listenFor: entry.listenFor });
    }
  }
  return { packId, questions };
}
