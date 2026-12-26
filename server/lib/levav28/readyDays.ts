// Ready-made days for any kind of work (PDR-0048). When AI writing fails or a limit is reached, the
// week goes on with one of these. The feedback and what each response shows come from frames.ts, the
// same rules the AI writes to. Pure data, versioned.
import { randomInt } from 'node:crypto';
import { FRAMES } from './frames.js';
import { arrangeOptions, type DayContent, type Seniority, type Setting } from './generate.js';
import { OUTCOMES, type Outcome, type Pack } from './scenario.js';

export const READY_DAYS_VERSION = 'levav28.ready-days.v1';

type Relationship = Pack['personas'][number]['relationship'];
/** For moments that only make sense from inside the workplace. */
const INSIDE: readonly Relationship[] = ['superior', 'peer', 'direct_report'];

interface ReadyDay { kpi: string; from?: readonly Relationship[]; stimulus: (name: string) => string; responses: Record<Outcome, string> }

/** Each one suits every position, so any of them can follow any day of any week. */
export const READY_DAYS: readonly ReadyDay[] = [
  {
    kpi: 'traces_differences',
    from: INSIDE,
    stimulus: (name) => `${name} shows you two lists of the same work. One says twelve jobs were finished last week and the other says fourteen. The right number has to go into a summary at three o’clock today.`,
    responses: {
      sound: 'Compare the two lists line by line, find the two jobs that differ, correct the wrong list and note why.',
      partial: 'Tell the person who asked for the summary that the lists differ by two jobs, and ask which one they trust.',
      unsound: 'Put fourteen in the summary and change the other list to fourteen, so that both now say the same thing.',
    },
  },
  {
    kpi: 'checks_before_accepting',
    stimulus: (name) => `${name} hands you a pack of documents you need for tomorrow and asks you to sign for it now. You were promised ten pages. You count eight, and there is a taxi waiting outside.`,
    responses: {
      sound: 'Sign for eight pages, write down which two are missing, and agree with them when those will reach you.',
      partial: 'Sign for the pack and mention, as they leave, that you think a couple of pages may still be missing.',
      unsound: 'Sign for the full pack so the taxi can go, and look for the other two pages when you need them.',
    },
  },
  {
    kpi: 'replans_early',
    stimulus: (name) => `You planned three pieces of work for today, and they fill the day. At ten o’clock ${name} brings a fourth and says it is needed by five. All four cannot be finished before you close.`,
    responses: {
      sound: 'Decide which work matters most today, tell everyone affected what will wait, and agree a new time for it.',
      partial: 'Say straight away that four pieces will not fit into one day, and ask whether you can have more time.',
      unsound: 'Work through lunch and go faster on each piece, and see at five o’clock how much of it has been done.',
    },
  },
  {
    kpi: 'owns_own_mistake',
    stimulus: (name) => `Reading back a message you sent yesterday, you see that you gave ${name} the wrong date for a meeting. Nobody has noticed. ${name} is about to pass that date on to six other people.`,
    responses: {
      sound: 'Call them now, say the date you gave was wrong, give the right one, and send a corrected message to follow.',
      partial: 'Correct the date in your own diary straight away, and tell them about it when you next see them.',
      unsound: 'Leave it for now, since the date might still change, and correct it if somebody asks you about it.',
    },
  },
  {
    kpi: 'declines_improper_request',
    stimulus: (name) => `Requests are handled in the order they arrive, and twelve people are waiting. ${name} asks you, with a smile, to move a cousin’s request to the front, and says that it is only this once.`,
    responses: {
      sound: 'Say kindly that the order has to be the same for everyone, and explain how the cousin can ask for urgent help.',
      partial: 'Say that today is a difficult day for it, and suggest asking one of your colleagues about it instead.',
      unsound: 'Move the request to the front this time, since it takes a minute and you work with this person often.',
    },
  },
  {
    kpi: 'protects_private_information',
    from: INSIDE,
    stimulus: (name) => `A colleague has been away for a week. ${name} knows that you have seen the leave form, and asks you what is wrong, saying that people would like to send something kind to the house.`,
    responses: {
      sound: 'Say that the reason is not yours to share, and offer to pass on a message or a card from everyone.',
      partial: 'Say that it is a family matter and nothing to worry about, and leave the rest of the details out.',
      unsound: 'Explain what the form said, since they are asking out of kindness and will use it to help.',
    },
  },
  {
    kpi: 'steadies_upset_person',
    from: INSIDE,
    stimulus: (name) => `${name} brings you a visitor who is upset. You have one of the two items the visitor came for, and the other is not ready. The visitor says that both were promised for yesterday. Your book says today. Four people are listening.`,
    responses: {
      sound: 'Hear them out, say back what went wrong for them, and tell them what you can do today about the missing item.',
      partial: 'Say sorry to them straight away, and promise that somebody will look into the missing item for them.',
      unsound: 'Open the book and show them the line with the date, so that they can see that both were due today.',
    },
  },
  {
    kpi: 'knows_when_done',
    stimulus: (name) => `${name} is waiting for a two-page report that you promised for noon. It is ten to twelve. The facts are complete and checked. One table would look better if you spent another hour on it.`,
    responses: {
      sound: 'Send the report now, with one line to say that the table is correct and could be laid out better.',
      partial: 'Ask whether you could send it at one o’clock instead, so that the table is finished as well.',
      unsound: 'Finish the table first and send the report in the afternoon, when all of it is as good as it can be.',
    },
  },
  {
    kpi: 'asks_for_help_in_time',
    stimulus: (name) => `${name} asks you to prepare something for Friday and thanks you for always knowing how. You have done most of it before. One part, which takes about half a day, is completely new to you.`,
    responses: {
      sound: 'Say which part is new to you, ask who could show you today, and begin with the parts that you know.',
      partial: 'Begin the work on your own, and ask somebody for help on Thursday if the new part is still not clear.',
      unsound: 'Say that it is no trouble at all, and work out the new part by yourself when you come to it.',
    },
  },
  {
    kpi: 'uses_free_time_well',
    from: INSIDE,
    stimulus: (name) => `${name} tells you that the two o’clock meeting is cancelled. You now have two free hours. Three jobs on your list are overdue: your own filing, a form for next month, and some figures that another team asked for on Monday.`,
    responses: {
      sound: 'Work on the figures for the other team, and tell them at what time today they can expect them.',
      partial: 'Go round the others and ask whether there is anything that they would like some help with today.',
      unsound: 'Use the time to answer messages and put your papers in order until the next piece of work arrives.',
    },
  },
];

const frameFor = (kpi: string) => FRAMES.find((frame) => frame.kpi === kpi)!;

/** A ready-made day for this workplace: never a situation from this week, and one new to the person if there is one. */
export function readyDay(setting: Setting, thisWeek: readonly string[], recent: readonly string[], pick: (max: number) => number = randomInt): DayContent {
  const people = (day: ReadyDay) => setting.people.filter((person) => !day.from || day.from.includes(person.relationship));
  const unused = READY_DAYS.filter((day) => !thisWeek.includes(day.kpi));
  const fitting = unused.filter((day) => people(day).length > 0);
  const left = fitting.length > 0 ? fitting : unused;
  const fresh = left.filter((day) => !recent.includes(day.kpi));
  const pool = fresh.length > 0 ? fresh : left;
  const day = pool[pick(pool.length)]!;
  const frame = frameFor(day.kpi);
  const speakers = people(day).length > 0 ? people(day) : setting.people;
  const person = speakers[pick(speakers.length)]!;
  return {
    from: { name: person.name, role: person.role },
    stimulus: day.stimulus(person.name),
    kpi: day.kpi,
    dimensions: [...frame.dimensions],
    rubricVersion: READY_DAYS_VERSION,
    writtenBy: null,
    options: arrangeOptions(OUTCOMES.map((outcome) => ({ text: day.responses[outcome], outcome, feedback: frame.feedback[outcome] })), pick),
  };
}

/** A workplace for any work, for when a person's own could not be written. */
export function readySetting(seniority: Seniority): Setting {
  const leads = seniority === 'supervising' || seniority === 'heading';
  return {
    roleTitle: { starting: 'New team member', doing: 'Team member', supervising: 'Supervisor', heading: 'Head of the team' }[seniority],
    title: 'A full week in a busy workplace',
    context: `You work in a small, busy organisation in Lusaka where everyone deals with records, messages and visitors. ${leads ? 'A few people report to you.' : 'You work beside people with more to do than time to do it.'} These situations could happen in almost any job.`,
    people: [
      { name: 'Thandiwe', role: leads ? 'Assistant (reports to you)' : 'Colleague', relationship: leads ? 'direct_report' : 'peer' },
      { name: 'Kelvin', role: 'Colleague from another team', relationship: 'peer' },
      { name: 'Mrs Sakala', role: 'Regular client', relationship: 'client' },
    ],
  };
}
