// The situations a generated Levav 28 week can draw on. These are Levav's
// rules, not the AI's: each frame fixes what a sound, partial and unsound
// response is, which behaviour it practises and what feedback it earns. The AI
// only words the situation for the person's own work, so it never decides
// whether an answer is right. Pure data and a random draw, versioned (L28-007).
//
// No two weeks should feel alike, and no habit should win every day: some
// frames reward checking first, others reward deciding, stopping, declining or
// asking. Keep behaviours that also appear in packs.ts at the same outcome.
import { randomInt } from 'node:crypto';
import type { WriDimension } from '../wri/dimensions.js';
import type { Seniority } from './generate.js';
import type { Outcome } from './scenario.js';

export const FRAMES_VERSION = 'levav28.frames.v6';
export const WEEK_DAYS = 5;

export interface Frame {
  /** Unique. Stored with the day, so a person's recent situations are known. */
  kpi: string;
  dimensions: readonly WriDimension[];
  /** The first day it can appear, when it needs earlier events to refer to. */
  minDay?: number;
  /** Who can meet it: anyone, anyone but a newcomer, or only someone who supervises or runs the work. */
  only?: 'experienced' | 'leads';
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
    kpi: 'explains_results_honestly',
    minDay: 4,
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
  {
    kpi: 'owns_own_mistake',
    dimensions: ['initiative_ownership', 'communication'],
    situation: 'They notice that they themselves made an ordinary mistake yesterday. Nobody else has seen it, and someone is about to use the work.',
    behaviours: {
      sound: 'Tell the person who is about to use it now, and say how and when it will be put right.',
      partial: 'Correct it straight away, and mention it to that person later when there is a quieter moment.',
      unsound: 'Wait to see whether it causes any trouble, since nobody has raised it.',
    },
    feedback: {
      sound: 'Telling them yourself, with the fix under way, let them hold back before building on the mistake.',
      partial: 'Correcting it quickly was right. The person about to use it needs to hear first, in case they have already used it.',
      unsound: 'The longer a mistake waits, the more work gets built on top of it.',
    },
  },
  {
    kpi: 'acts_within_authority',
    only: 'experienced',
    dimensions: ['initiative_ownership', 'problem_solving'],
    situation: 'Someone is stuck and needs a small, everyday decision about how work gets done. The story says plainly that this kind of decision has already been left to them. It is never about a child, a patient, money going out or a change to the rules. The person they would usually talk it over with cannot be reached for hours.',
    behaviours: {
      sound: 'Make the decision now, tell the person who is stuck, and let the absent person know afterwards what was decided.',
      partial: 'Let the work start on the part nobody could object to, and hold the rest until the absent person replies.',
      unsound: 'Ask the person who is stuck to wait until the absent person can be reached.',
    },
    feedback: {
      sound: 'The decision was yours, and making it kept the work moving. Saying what you decided keeps trust.',
      partial: 'Starting something was better than stopping. The decision was yours, so the rest did not need to wait.',
      unsound: 'Asking first can feel safe. When the decision is yours, waiting passes the cost to the person who is stuck.',
    },
  },
  {
    kpi: 'declines_improper_request',
    dimensions: ['professional_discipline', 'communication'],
    situation: 'Someone with influence asks, in a friendly way, for a small favour that breaks how the workplace has agreed to do things, such as changing a date on a form or moving them ahead of others.',
    behaviours: {
      sound: 'Decline politely, say why, and offer the proper way to get what they need.',
      partial: 'Say it is not a good moment and suggest they ask somebody else.',
      unsound: 'Agree this once, since the favour is small and the person matters.',
    },
    feedback: {
      sound: 'You kept the agreed way of working and still helped them towards what they need.',
      partial: 'That avoided the favour today. The request will come back, to you or to a colleague, until someone gives a clear answer.',
      unsound: 'A small favour becomes the way things are done, and other people will ask for the same.',
    },
  },
  {
    kpi: 'protects_private_information',
    dimensions: ['professional_discipline', 'contribution_service'],
    situation: 'Someone they know and like asks for private information about a customer or colleague, for a reason that sounds kind.',
    behaviours: {
      sound: 'Say that it is not theirs to share, and offer to pass a message to the person concerned.',
      partial: 'Give a general idea of the situation and keep the details back.',
      unsound: 'Tell them what they want to know, since they mean well.',
    },
    feedback: {
      sound: 'You protected the person who was not in the room and still gave a caring way to reach them.',
      partial: 'Holding back the details was a good instinct. Even a general idea tells people something that was private.',
      unsound: 'Good intentions do not make it theirs to know, and people stop trusting a place that talks.',
    },
  },
  {
    kpi: 'steadies_upset_person',
    dimensions: ['communication', 'contribution_service'],
    situation: 'A customer, client or member of the public is upset. They are right about part of it and mistaken about another part, and other people are watching.',
    behaviours: {
      sound: 'Listen, repeat back what went wrong for them, and say what can be done today.',
      partial: 'Apologise at once and promise that it will be looked into.',
      unsound: 'Show them the record, so they can see which part they have wrong.',
    },
    feedback: {
      sound: 'People calm down when they hear their problem said back and know what happens next.',
      partial: 'The apology helped. They also need to know what will happen, and when.',
      unsound: 'The record may be right, but correcting an upset person first usually makes the conversation longer.',
    },
  },
  {
    kpi: 'puts_urgent_before_loud',
    dimensions: ['critical_thinking', 'contribution_service'],
    situation: 'Two people need them at the same time. One is louder or more senior. The other is quiet, and has the need that cannot wait. Both needs are of the same kind, such as two pieces of paperwork or two customers. Nobody’s health, care or safety is part of the choice.',
    behaviours: {
      sound: 'Ask each what they need and by when, start with the one that cannot wait, and give the other a time.',
      partial: 'Switch between the two, doing a little for each, so that neither feels ignored.',
      unsound: 'Help the louder one first, so that the room settles down.',
    },
    feedback: {
      sound: 'Two short questions showed which need could not wait, and giving a time kept the other person with you.',
      partial: 'Sharing your time was fair to both. The need that could not wait was still only half done.',
      unsound: 'The room is quieter, but the person with the urgent need has learnt that speaking softly costs them.',
    },
  },
  {
    kpi: 'knows_when_done',
    dimensions: ['reliability_execution', 'critical_thinking'],
    situation: 'A piece of work is good enough and due now. One small thing could still be better, and it would not change how anyone uses the work.',
    behaviours: {
      sound: 'Hand it over on time, with a line saying which small thing is still open.',
      partial: 'Ask for a little more time so that the last thing can be finished too.',
      unsound: 'Keep improving it and hand it over later today, when it is as good as it can be.',
    },
    feedback: {
      sound: 'It arrived when it was needed, and the note let them decide whether the last detail mattered.',
      partial: 'Asking was open and polite. Here the time was worth more than the last detail.',
      unsound: 'The care was real, but people were waiting for something that was already good enough.',
    },
  },
  {
    kpi: 'asks_for_help_in_time',
    dimensions: ['adaptability_learning', 'communication'],
    situation: 'They are asked to do something with one part they have never done before. Everyone assumes that they know how. Nobody’s health or safety depends on it.',
    behaviours: {
      sound: 'Say which part is new, ask someone to show it to them today, and start on the parts they know.',
      partial: 'Make a start alone, and ask for help if they are still stuck near the end.',
      unsound: 'Say that it is no problem, and work the new part out as they go.',
    },
    feedback: {
      sound: 'Naming the new part early meant that help arrived while there was still time to use it.',
      partial: 'Trying first is a good habit. Asking near the end leaves whoever helps you little time.',
      unsound: 'People planned around your yes. If the new part goes wrong, they find out when it is hardest to fix.',
    },
  },
  {
    kpi: 'shares_credit',
    dimensions: ['collaboration_teamwork', 'leadership_readiness'],
    situation: 'Someone important praises them, in front of others, for good work that a colleague mostly did. The colleague is not there.',
    behaviours: {
      sound: 'Say in the same conversation who did the work and what they did well.',
      partial: 'Thank them for the praise, and pass it on to the colleague afterwards.',
      unsound: 'Thank them for the praise and move the conversation on to the next piece of work.',
    },
    feedback: {
      sound: 'The person who gives out opportunities now knows whose work it was.',
      partial: 'Your colleague will be glad to hear it. The person who gave the praise still thinks the work was yours.',
      unsound: 'Praise that lands on the wrong person is remembered by the one who did the work.',
    },
  },
  {
    kpi: 'tests_a_new_idea',
    only: 'experienced',
    dimensions: ['adaptability_learning', 'collaboration_teamwork'],
    situation: 'Someone newer than them suggests a different way of doing a routine job. It might be better, and nobody has tried it here.',
    behaviours: {
      sound: 'Ask what problem it would solve, and agree a small trial with a day to look at the result.',
      partial: 'Thank them, and promise to think about it when the week is less busy.',
      unsound: 'Explain why the present way works, so that they understand the reasons for it.',
    },
    feedback: {
      sound: 'A small trial costs little, and it answers the question better than an opinion could.',
      partial: 'Thanking them kept the door open. Ideas left for a quieter week are usually forgotten.',
      unsound: 'The reasons may be good. The next time they notice something, they may keep it to themselves.',
    },
  },
  {
    kpi: 'settles_a_dispute',
    dimensions: ['collaboration_teamwork', 'leadership_readiness'],
    situation: 'Two colleagues disagree about who should do something. Neither is moving, and the work has stopped between them.',
    behaviours: {
      sound: 'Bring the two together, set out what the work needs today, and agree who does which part.',
      partial: 'Talk to the easier-going one and ask them to let it go this time.',
      unsound: 'Work around them both and leave them to settle it themselves.',
    },
    feedback: {
      sound: 'Talking about what the work needs, instead of who is right, gave them something they could agree on.',
      partial: 'That gets today’s work done. The easier-going person will not give way every time.',
      unsound: 'It is their disagreement, but the stopped work belongs to everyone who is waiting for it.',
    },
  },
  {
    kpi: 'hands_over_well',
    dimensions: ['reliability_execution', 'communication'],
    situation: 'They must leave for the rest of the day, and someone else has to finish what they started. It is about work such as orders, records or stock, never a patient or anyone’s safety.',
    behaviours: {
      sound: 'Show the other person where it stands, what comes next and what to watch for, and have them say it back.',
      partial: 'Leave the other person a short note with the main points.',
      unsound: 'Tell the other person to call if anything is not clear, and set off.',
    },
    feedback: {
      sound: 'Having it said back means anything unclear comes out while you are still there to explain.',
      partial: 'A note is much better than nothing. Things that seem obvious to you may not be on it.',
      unsound: 'People often do not know what to ask until something has already gone wrong.',
    },
  },
  {
    kpi: 'uses_free_time_well',
    dimensions: ['initiative_ownership', 'reliability_execution'],
    situation: 'Something planned is cancelled, and they have two free hours that nobody has asked them to account for.',
    behaviours: {
      sound: 'Pick the overdue job that would help this week most, and tell the others what they are doing.',
      partial: 'Go round and ask whether anyone needs a hand with anything.',
      unsound: 'Tidy up and catch up on messages until the next job comes in.',
    },
    feedback: {
      sound: 'You put the time where it would help most, and nobody had to ask you to.',
      partial: 'That was generous. You may also know better than anyone which overdue job matters most.',
      unsound: 'Tidying has its place. Two free hours are rare, and an overdue job will not get many better chances.',
    },
  },
  {
    kpi: 'negotiates_fairly',
    only: 'leads',
    dimensions: ['problem_solving', 'communication'],
    situation: 'A customer or supplier they want to keep asks for better terms today: a lower price, more credit or a faster date.',
    behaviours: {
      sound: 'Ask what matters most to them, offer something that works for both sides, and write down what is agreed.',
      partial: 'Offer to meet them halfway at once, to keep things friendly.',
      unsound: 'Agree to what they ask, since keeping them matters more than one deal.',
    },
    feedback: {
      sound: 'Asking what mattered most to them let you agree on something that worked for you both.',
      partial: 'Halfway feels fair and keeps the peace. You may have given up something they did not even need.',
      unsound: 'They will be pleased today, and they now know that asking is enough.',
    },
  },
  {
    kpi: 'follows_a_small_sign',
    dimensions: ['critical_thinking', 'problem_solving'],
    situation: 'A small thing is a little different from usual, for the second or third time. Nobody has complained, and it would be easy to miss. It is about numbers, habits or orders, never a symptom, a fault in a machine or anyone’s safety.',
    behaviours: {
      sound: 'Look back over the last few weeks for a pattern, and ask one person close to it what has changed.',
      partial: 'Make a note of it, and watch what happens next week.',
      unsound: 'Put it down to a slow week and carry on with the day’s work.',
    },
    feedback: {
      sound: 'Looking back turned a feeling into something you could ask about while it was still small.',
      partial: 'The note will help. After the third time, there is probably enough to ask about now.',
      unsound: 'It may be nothing. Small signs are cheapest to follow up while they are still small.',
    },
  },
  {
    kpi: 'changes_a_decision_openly',
    only: 'experienced',
    minDay: 2,
    dimensions: ['adaptability_learning', 'leadership_readiness'],
    situation: 'They told people about a decision or plan earlier. New information now shows that it was the wrong one, and some people have already started on it.',
    behaviours: {
      sound: 'Tell the people affected that the plan has changed and why, and agree what happens to the work already started.',
      partial: 'Keep the plan and make a small change to allow for the new information.',
      unsound: 'Stay with the plan, so that people can see decisions here are kept.',
    },
    feedback: {
      sound: 'Saying what changed your mind makes the next decision easier to trust, not harder.',
      partial: 'A small change is less trouble today. It may leave people working on a plan you no longer believe in.',
      unsound: 'People respect a firm decision, and they respect a corrected one more than a wrong one that was kept.',
    },
  },
  {
    kpi: 'delegates_with_care',
    only: 'leads',
    dimensions: ['leadership_readiness', 'collaboration_teamwork'],
    situation: 'There is more work than they can do. Someone who reports to them is ready to take on a job that they have always done themselves.',
    behaviours: {
      sound: 'Give the person the whole job, with the result needed, the deadline and a time to check in halfway.',
      partial: 'Give the person the simple parts and keep the difficult part.',
      unsound: 'Do it themselves this time, since explaining it would take longer.',
    },
    feedback: {
      sound: 'They have a whole job to be proud of, and the check-in means that neither of you is surprised.',
      partial: 'That lightens your load a little. People grow on the difficult part.',
      unsound: 'It is quicker today. Next week the same job will be waiting for you again.',
    },
  },
  {
    kpi: 'clears_up_an_instruction',
    dimensions: ['communication', 'critical_thinking'],
    situation: 'They are given an instruction that could mean two different things. The person who gave it is about to leave, and both meanings would take most of the day.',
    behaviours: {
      sound: 'Say back what they understood, and ask which of the two is meant before the person leaves.',
      partial: 'Start on the part that is the same either way, and send a message later to ask about the rest.',
      unsound: 'Choose the meaning that seems most likely, and get on with the work.',
    },
    feedback: {
      sound: 'One short question, asked before the person left, saved a day of work on the wrong thing.',
      partial: 'Starting on the shared part used the time well. The answer may now come too late for the rest of the day.',
      unsound: 'A good guess is still a guess. If it is wrong, the day is gone and so is the person who could have told you.',
    },
  },
  {
    kpi: 'takes_criticism_well',
    dimensions: ['adaptability_learning', 'professional_discipline'],
    situation: 'Someone tells them bluntly, with a colleague listening, that a recent piece of their work was not good enough. Part of the criticism is fair. One point is not, because the person did not know an important fact.',
    behaviours: {
      sound: 'Accept the fair part and say what they will do differently, then calmly give the fact the person did not know.',
      partial: 'Accept all of it, including the point that is not right, and promise to do better next time.',
      unsound: 'Begin with the point that is not right, and explain why the rest turned out the way it did.',
    },
    feedback: {
      sound: 'Taking the fair part first showed you had listened, so the missing fact could be heard as help and not as an excuse.',
      partial: 'Staying calm was a strength. The person still believes something that is not true, and may decide other things on it.',
      unsound: 'That point deserved an answer. Coming first, it can seem as if none of the criticism was heard.',
    },
  },
  {
    kpi: 'compares_before_spending',
    only: 'experienced',
    dimensions: ['critical_thinking', 'professional_discipline'],
    situation: 'They must choose between two offers for something the work needs. One is cheaper. The other costs more and includes something the first does not. Nobody’s health or safety depends on the choice.',
    behaviours: {
      sound: 'Compare what each offer includes with what the work needs, choose one, and write down the reason.',
      partial: 'Ask a colleague who has bought it before, and choose the one that they used.',
      unsound: 'Take the cheaper one, since saving money is always easy to explain.',
    },
    feedback: {
      sound: 'Starting from what the work needs made the price easy to judge, and the note lets others follow your reasoning.',
      partial: 'Experience is worth asking for. What suited them then may not be what this work needs now.',
      unsound: 'The saving is real today. If the missing part has to be bought later, the cheaper offer may cost more.',
    },
  },
  {
    kpi: 'helps_a_newcomer',
    only: 'experienced',
    dimensions: ['collaboration_teamwork', 'contribution_service'],
    situation: 'It is somebody’s first day. Everyone is busy, and the new person has been sitting alone, not sure what to do. Looking after new people is not their job.',
    behaviours: {
      sound: 'Introduce themselves, show the new person one thing they can start on today, and agree when to check in.',
      partial: 'Greet the new person warmly, and tell them who to ask when that person is free.',
      unsound: 'Leave it to whoever is in charge of new people, since they will have a plan.',
    },
    feedback: {
      sound: 'Ten minutes of your time gave someone a useful first day, and the team one more pair of hands.',
      partial: 'A warm welcome matters. They are still waiting for something they can do.',
      unsound: 'There may be a plan. People remember their first day, and who noticed them.',
    },
  },
  {
    kpi: 'uses_ai_with_care',
    dimensions: ['adaptability_learning', 'professional_discipline'],
    situation: 'A message or short document is needed quickly. The workplace allows staff to use AI tools for writing. A colleague suggests using one, and offers to paste in everything they have, including a customer’s or colleague’s private details.',
    behaviours: {
      sound: 'Use the tool for a first draft with the private details left out, and check every fact before sending it.',
      partial: 'Write it by hand without the tool, and let the person know that it will take longer.',
      unsound: 'Paste everything in to save time, and send what comes back, since it reads well.',
    },
    feedback: {
      sound: 'You got the speed of the tool, kept private details private, and stayed responsible for what was sent.',
      partial: 'That was careful, and nobody’s details were at risk. Used well, the tool could have given you the same care in less time.',
      unsound: 'It reads well, but nobody has checked it, and somebody’s private details have left the workplace.',
    },
  },
  {
    kpi: 'brings_a_meeting_to_a_decision',
    only: 'experienced',
    dimensions: ['leadership_readiness', 'communication'],
    situation: 'A short meeting has drifted from one subject to another. There are ten minutes left, and the one decision it was called for has not been made.',
    behaviours: {
      sound: 'Name the decision that is needed, hear each person briefly, and agree who will do what by when.',
      partial: 'Suggest meeting again tomorrow, when everyone has had time to think about it.',
      unsound: 'Let the discussion run on, since people seem to be finding it useful.',
    },
    feedback: {
      sound: 'Naming the decision gave everyone the same target, and people left knowing what happens next.',
      partial: 'More time can help with a hard question. This one may only have needed someone to ask it.',
      unsound: 'The talk was not wasted. The work that was waiting for a decision is still waiting.',
    },
  },
];

/** What kind of week it is, so two people in the same job get different workplaces. */
const OCCASIONS = [
  'a visitor or inspection is expected', 'the place has just moved or rearranged', 'a new person has just joined', 'a big customer or client is deciding whether to stay', 'a long-serving person is leaving',
  'a new system or way of recording has just started', 'it is the busiest season', 'it is the quietest season and money is tight', 'a public holiday shortens the week', 'they are opening or closing a second site',
  'something important arrived late last week', 'the place is preparing for an event', 'two teams have just been joined', 'a promise was made to a customer last week and is now due',
] as const;
const PLACES = ['a small family business', 'a growing private company', 'a busy public or community institution', 'a charity or project office', 'a branch far from its head office', 'a co-operative or shared workplace'] as const;

export const drawOccasion = (pick: (max: number) => number = randomInt) => ({ occasion: OCCASIONS[pick(OCCASIONS.length)]!, place: PLACES[pick(PLACES.length)]! });

/** How the moment reaches the person, and what presses on it. Colour for the writer, never part of the rules. */
const ARRIVALS = [
  'a phone call', 'a WhatsApp message', 'someone walking in without warning', 'a note left on their desk or workspace', 'a word in passing on the way in',
  'a short meeting that takes an unexpected turn', 'a voice note', 'a question asked in front of others',
] as const;
const PRESSURES = [
  'the power has just gone off', 'someone is waiting with transport outside', 'it is the end of the day', 'it is the first hour of the morning', 'the network is down',
  'a visitor is present', 'it has started to rain', 'a colleague is off sick', 'it is payday', 'it is an unusually quiet day', 'everyone is in a good mood after good news', 'they were about to take their break',
] as const;

const suits = (f: Frame, seniority: Seniority) =>
  !f.only || (f.only === 'experienced' ? seniority !== 'starting' : seniority === 'supervising' || seniority === 'heading');

export interface DrawnFrame {
  frame: Frame;
  arrival: string;
  pressure: string;
}

/**
 * Draws the next situation. Never one from this week, and not one from recent weeks while others are
 * left. Avoids two days running that practise the same thing first.
 */
export function drawFrame(
  { day, seniority, thisWeek, recent }: { day: number; seniority: Seniority; thisWeek: readonly string[]; recent: readonly string[] },
  pick: (max: number) => number = randomInt,
): DrawnFrame {
  const allowed = FRAMES.filter((f) => (f.minDay ?? 1) <= day && suits(f, seniority) && !thisWeek.includes(f.kpi));
  const last = FRAMES.find((f) => f.kpi === thisWeek.at(-1))?.dimensions[0];
  const fresh = allowed.filter((f) => !recent.includes(f.kpi));
  const varied = fresh.filter((f) => f.dimensions[0] !== last);
  const pool = [varied, fresh, allowed].find((list) => list.length > 0)!;
  return { frame: pool[pick(pool.length)]!, arrival: ARRIVALS[pick(ARRIVALS.length)]!, pressure: PRESSURES[pick(PRESSURES.length)]! };
}
