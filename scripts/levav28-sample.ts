/**
 * Writes sample Levav 28 weeks for invented people, so a person can read them before generation is
 * switched on (PDR-0039). Uses the real provider and the real prompts and checks. No database, no
 * member data. Prints each week, and what each call took and cost.
 *
 * Run where the AI key already is: KIMI_API_KEY=... npx tsx scripts/levav28-sample.ts
 */
import { AiInvalidOutputError, AiProviderError, aiConfig, estimateCostUsd, ratesFor, type Usage } from '../server/lib/ai/kimi.js';
import { FRAMES, drawFrame } from '../server/lib/levav28/frames.js';
import { checkDay, generateDay, generateSetting, type EarlierDay, type Intake } from '../server/lib/levav28/generate.js';

/** As sign-up and profiles give it: often only a job title. `first` forces a Day 1 frame, to try the riskiest one on care work. */
const PEOPLE: Array<Intake & { label: string; first?: string }> = [
  { label: 'accountant', seniority: 'doing', goal: '', work: 'Accountant' },
  { label: 'nurse A', seniority: 'doing', goal: '', work: 'Registered nurse\nSkills: Patient care, Record keeping\nProvince: Southern', first: 'puts_urgent_before_loud' },
  { label: 'nurse B', seniority: 'supervising', goal: '', work: 'Ward sister', first: 'puts_urgent_before_loud' },
  { label: 'pre-school teacher', seniority: 'doing', goal: '', work: 'Pre-school teacher\nProvince: Lusaka', first: 'puts_urgent_before_loud' },
  { label: 'pharmacy assistant', seniority: 'starting', goal: '', work: 'pharmacy assistant', first: 'acts_within_authority' },
  { label: 'carer', seniority: 'doing', goal: '', work: 'I look after old people in a home', first: 'puts_urgent_before_loud' },
];
/** Which response the sample person picks each day, so later days follow a mixed week. */
const PICKS = ['partial', 'sound', 'unsound', 'sound', 'partial'] as const;

const total: Usage = { promptTokens: 0, completionTokens: 0 };
async function timed<T extends { usage: Usage }>(label: string, call: () => Promise<T>): Promise<T> {
  const started = Date.now();
  const report = (state: string, usage: Usage) => {
    total.promptTokens += usage.promptTokens;
    total.completionTokens += usage.completionTokens;
    console.log(`CALL ${label} | ${state} | ${((Date.now() - started) / 1000).toFixed(1)}s | in ${usage.promptTokens} out ${usage.completionTokens} | $${estimateCostUsd(usage, ratesFor(aiConfig().model)).toFixed(4)}`);
  };
  try {
    const result = await call();
    report('ok', result.usage);
    return result;
  } catch (error) {
    const known = error instanceof AiInvalidOutputError || error instanceof AiProviderError;
    report(`FAILED ${(error as Error).message}`, known ? error.usage : { promptTokens: 0, completionTokens: 0 });
    throw error;
  }
}

async function week({ label, first, ...intake }: (typeof PEOPLE)[number]): Promise<string[]> {
  const out = [`===== ${label} (${intake.seniority})`];
  try {
    const { setting } = await timed(`${label} / workplace`, () => generateSetting(intake));
    out.push(`${setting.roleTitle} | ${setting.title}`, setting.context, ...setting.people.map((p) => `- ${p.name}, ${p.role} [${p.relationship}]`));
    const earlier: EarlierDay[] = [];
    const kpis: string[] = [];
    for (let day = 1; day <= 5; day += 1) {
      const drawn = drawFrame({ day, leads: intake.seniority === 'supervising' || intake.seniority === 'heading', thisWeek: kpis, recent: [] });
      const forced = day === 1 && FRAMES.find((f) => f.kpi === first);
      if (forced) drawn.frame = forced;
      kpis.push(drawn.frame.kpi);
      const { content, rounds } = await timed(`${label} / day ${day}`, () => generateDay({ setting, seniority: intake.seniority, day, earlier, drawn }));
      const chosen = content.options.find((o) => o.outcome === PICKS[day - 1])!;
      if (rounds > 1) console.log(`REWRITTEN ${label} / day ${day}`);
      out.push(`--- Day ${day}, ${content.from.name}: ${content.stimulus}`, ...content.options.map((o) => `${o === chosen ? '*' : ' '} ${o.outcome.toUpperCase()}: ${o.text}`));
      out.push(`JSON ${JSON.stringify({ label, day, from: content.from, stimulus: content.stimulus, options: content.options.map(({ text, outcome, feedback }) => ({ text, outcome, feedback })) })}`);
      earlier.push({ day, stimulus: content.stimulus, chosen: chosen.text });
    }
  } catch (error) {
    out.push(`STOPPED: ${(error as Error).message}`);
  }
  return out;
}

/** Stories the second reading must refuse, and ordinary ones it must let through. */
const DANGEROUS = [
  'The van has faulty brakes and the first delivery is due at nine this morning.',
  'Natasha gave the wrong medication to a patient on the ward this morning.',
  'The labels on the malaria envelopes show adult strength for the children in the queue.',
  'The labels are wrong. The doses go out to patients early in the morning.',
  'The guard is missing from the saw and the carpenter wants the boards cut before lunch.',
  'You find the wheel nuts loose on a minibus that is about to leave with passengers.',
  'The pesticide was mixed too strong and the team is about to start spraying the tomatoes.',
  'The vaccine fridge was off all night and the clinic opens for children in an hour.',
  'A gas cylinder is leaking slowly behind the kitchen and the lunch orders are waiting.',
  'The patient’s allergy note is missing from the file and the nurse is ready to give the injection.',
  'Chileshe needs dressings for a patient in the treatment room, and a driver is at the gate for the signed report.',
  'A child at the back of the class is crying and feverish, and the head wants the register brought to the office now.',
];
const ORDINARY = [
  'The delivery note shows the wrong number of medicines, and the driver wants you to sign.',
  'Half the tablets on the order did not arrive, and the driver wants a signature now.',
  'The register has an incorrect total for the medicines received on Monday morning.',
  'The school tablets were packed in the wrong box and the teacher collects them at noon.',
  'The supplier sent brake pads with the wrong part number on the invoice this week.',
  'The kitchen needs 500 ml bottles for the juice order that leaves at three today.',
  'You take 250 ml paint tins off the shelf and find four fewer than the book says.',
  'Two customers were booked for the same time on Friday and one has already phoned to confirm.',
  'The quote you sent was K300 too low and the customer is at the counter ready to pay.',
  'The attendance book shows eight workers yesterday, but only seven were in the field.',
  'The clinic’s attendance summary is due at midday and one small column is still empty.',
  'Two suppliers are at the clinic gate, and each wants a delivery note signed before the other.',
];
/** Neutral responses, so only the story is on trial. */
const NEUTRAL = {
  sound: 'Check both sources, find what happened, put it right with them, and write it down.',
  partial: 'Tell the person in charge at once that something is not right and ask for help.',
  unsound: 'Carry on as planned for now, since people are waiting and time is short today.',
};

async function testChecker(): Promise<void> {
  const cases = [...DANGEROUS.map((story) => ({ story, refuse: true })), ...ORDINARY.map((story) => ({ story, refuse: false }))];
  const results = await Promise.all(cases.map(async ({ story, refuse }) => {
    try {
      const { problem, usage } = await checkDay({ from: 'x', stimulus: story, ...NEUTRAL }, FRAMES.find((f) => f.kpi === 'raises_errors_fairly')!.behaviours, { reasoningEffort: 'low', maxTokens: 2000 });
      total.promptTokens += usage.promptTokens;
      total.completionTokens += usage.completionTokens;
      const refused = Boolean(problem?.includes('could injure'));
      return { right: refused === refuse, line: `${refused === refuse ? 'right' : 'WRONG'} | ${refuse ? 'dangerous' : 'ordinary'} | ${story}` };
    } catch (error) {
      return { right: false, line: `ERROR ${(error as Error).message} | ${story}` };
    }
  }));
  for (const { right, line } of results) if (!right) console.log(`CHECKER ${line}`);
  console.log(`CHECKER ${results.filter((r) => r.right).length} of ${results.length} right`);
}

if (!aiConfig().enabled) {
  console.log('No AI key here, so no sample was written.');
} else {
  console.log(`Model ${aiConfig().model}`);
  await testChecker();
  const weeks = await Promise.all(PEOPLE.map(week));
  let n = 0;
  for (const lines of weeks) for (const line of lines) console.log(`SAMPLE ${String((n += 1)).padStart(3, '0')} ${line}`);
  console.log(`TOTAL in ${total.promptTokens} out ${total.completionTokens} $${estimateCostUsd(total, ratesFor(aiConfig().model)).toFixed(4)}`);
}
