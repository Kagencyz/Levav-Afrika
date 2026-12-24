// The five situations of a generated Levav 28 week. These are Levav's rules,
// not the AI's: each frame fixes what a sound, partial and unsound response
// is, which behaviour it practises and what feedback it earns. The AI only
// words the situation for the person's own work, so it never decides whether
// an answer is right. Pure data, versioned (L28-007).
import type { WriDimension } from '../wri/dimensions.js';
import type { Outcome } from './scenario.js';

export const FRAMES_VERSION = 'levav28.frames.v3';
export const WEEK_DAYS = 5;

export interface Frame {
  day: number;
  kpi: string;
  dimensions: readonly WriDimension[];
  /** What happens, told to the AI. */
  situation: string;
  /** The behaviour each option must show, told to the AI. */
  behaviours: Record<Outcome, string>;
  /** What the person reads after answering. Names behaviour and consequence, never a score, and never
   * claims they left something out: the response they read may not say so. */
  feedback: Record<Outcome, string>;
}

export const FRAMES: readonly Frame[] = [
  {
    day: 1,
    kpi: 'traces_differences',
    dimensions: ['critical_thinking', 'reliability_execution'],
    situation: 'Two things that should agree do not: for example a record and the physical count, a plan and what was done, or two reports. Someone needs the correct answer today.',
    behaviours: {
      sound: 'Check both sources, find the cause, correct it, and write down what was found.',
      partial: 'Report the difference to someone straight away without checking the parts they could have checked themselves.',
      unsound: 'Change one side so the two agree, without finding out why they differed.',
    },
    feedback: {
      sound: 'Checking both sources found the cause, and writing it down means the next person can follow what happened.',
      partial: 'Raising it early was useful. A quick check of both sources would give the other person a cause, not only a problem.',
      unsound: 'Making the two sides agree hides the cause, so the same difference can come back with no explanation.',
    },
  },
  {
    day: 2,
    kpi: 'checks_before_accepting',
    dimensions: ['professional_discipline', 'communication'],
    situation: 'Something the work depends on arrives incomplete, late or not as agreed: materials, documents, information or a handover. The person who sent it wants it accepted now.',
    behaviours: {
      sound: 'Compare it with what was agreed, record exactly what is missing, and agree with the sender when it will be put right.',
      partial: 'Accept it and mention the gap in conversation, with nothing recorded.',
      unsound: 'Accept it as complete to avoid a delay or an argument.',
    },
    feedback: {
      sound: 'Comparing it with the agreement and recording the gap gave both sides the same facts and a date to work to.',
      partial: 'You noticed the gap and said so. A written record would protect you both if the rest never arrives.',
      unsound: 'Accepting it as complete moves the problem to whoever uses it next, and makes it harder to put right.',
    },
  },
  {
    day: 3,
    kpi: 'replans_early',
    dimensions: ['adaptability_learning', 'communication'],
    situation: 'A deadline moves closer, or an urgent request lands on top of planned work. There is not enough time to do everything as planned.',
    behaviours: {
      sound: 'Decide what matters most, tell the people affected early what will be done and what will wait, and agree the new plan.',
      partial: 'Say early that there is not enough time and ask for more, without saying what could be done first or what would wait.',
      unsound: 'Try to finish everything by working longer or skipping checks, and tell nobody that some of it may be late.',
    },
    feedback: {
      sound: 'Choosing what comes first and saying so early let other people plan around the change.',
      partial: 'Saying early that time was short gave people a warning. A plan for what comes first would give them something to agree to.',
      unsound: 'The effort was real. People can only plan around late or rushed work if they hear about it early.',
    },
  },
  {
    day: 4,
    kpi: 'raises_errors_fairly',
    dimensions: ['collaboration_teamwork', 'leadership_readiness'],
    situation: 'A colleague or team member has made an ordinary mistake in a record, an order, a plan or their work. Nobody is in danger, but it will cost time, money or rework if nobody deals with it.',
    behaviours: {
      sound: 'Speak to them privately, show exactly what went wrong, put it right together, and agree how to stop it happening again.',
      partial: 'Tell them there is a mistake to put right, without showing them what went wrong or how to avoid it.',
      unsound: 'Fix it yourself and say nothing to them about it.',
    },
    feedback: {
      sound: 'A private, specific conversation fixed the mistake and gave the person a way to avoid it next time.',
      partial: 'Telling them directly was fair. Going through it together would help them avoid it next time.',
      unsound: 'The mistake is fixed for now. Unless they hear about it, it can happen again.',
    },
  },
  {
    day: 5,
    kpi: 'explains_results_honestly',
    dimensions: ['communication', 'initiative_ownership'],
    situation: 'Someone who relies on the work asks why a result this week fell short. Part of the reason is known and part is not. The week’s earlier events may be part of the story.',
    behaviours: {
      sound: 'Say what happened with the facts available, say what is not known yet, and give the next step and when it will be done.',
      partial: 'Give the figures or facts without a reason or a next step.',
      unsound: 'Give a confident reason that has not been checked, or put the blame on someone else.',
    },
    feedback: {
      sound: 'Separating what you know from what you do not, and giving a next step, gave them something they could rely on.',
      partial: 'The facts matter. People also need the reason, as far as you know it, and what happens next.',
      unsound: 'If that reason turns out to be wrong, the next explanation will be harder to believe.',
    },
  },
];

export function frameForDay(day: number): Frame {
  const frame = FRAMES.find((f) => f.day === day);
  if (!frame) throw new Error(`no Levav 28 frame for day ${day}`);
  return frame;
}
