/**
 * Writes sample Levav 28 weeks for invented people, so a person can read them before generation is
 * switched on (PDR-0039). Uses the real provider and the real prompts and checks. No database, no
 * member data. Prints each week, and what each call took and cost.
 *
 * Run where the AI key already is: KIMI_API_KEY=... npx tsx scripts/levav28-sample.ts
 */
import { AiInvalidOutputError, AiProviderError, aiConfig, estimateCostUsd, ratesFor, type Usage } from '../server/lib/ai/kimi.js';
import { generateDay, generateSetting, type EarlierDay, type Intake } from '../server/lib/levav28/generate.js';

const PEOPLE: Array<Intake & { label: string }> = [
  { label: 'hardware shop owner', seniority: 'heading', goal: 'Open a second shop.', work: 'I run a small hardware shop in Chilenje with two staff. I order stock, serve customers, handle cash and mobile money, and keep the stock book. Some customers buy on credit.' },
  { label: 'nurse', seniority: 'doing', goal: 'Become a ward in-charge.', work: 'I am a nurse at a busy government clinic in Ndola. I see patients, keep the registers, count the medicine cupboard and hand over to the next shift.' },
  { label: 'driver, new', seniority: 'starting', goal: 'Get a permanent driving job with a transport company.', work: 'I have just got my licence and I want to be a delivery driver in Lusaka. I have only helped my uncle with his van.' },
  { label: 'farm supervisor', seniority: 'supervising', goal: 'Manage a whole farm.', work: 'I supervise eight casual workers on a vegetable farm in Chongwe. We plant, weed, harvest and pack tomatoes for traders at Soweto market.' },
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

async function week({ label, ...intake }: (typeof PEOPLE)[number]): Promise<string[]> {
  const out = [`===== ${label} (${intake.seniority})`];
  try {
    const { setting } = await timed(`${label} / workplace`, () => generateSetting(intake));
    out.push(`${setting.roleTitle} | ${setting.title}`, setting.context, ...setting.people.map((p) => `- ${p.name}, ${p.role} [${p.relationship}]`));
    const earlier: EarlierDay[] = [];
    for (let day = 1; day <= 5; day += 1) {
      const { content } = await timed(`${label} / day ${day}`, () => generateDay({ setting, seniority: intake.seniority, day, earlier }));
      const chosen = content.options.find((o) => o.outcome === PICKS[day - 1])!;
      out.push(`--- Day ${day}, ${content.from.name}: ${content.stimulus}`, ...content.options.map((o) => `${o === chosen ? '*' : ' '} ${o.outcome.toUpperCase()}: ${o.text}`));
      out.push(`JSON ${JSON.stringify({ label, day, from: content.from, stimulus: content.stimulus, options: content.options.map(({ text, outcome, feedback }) => ({ text, outcome, feedback })) })}`);
      earlier.push({ day, stimulus: content.stimulus, chosen: chosen.text });
    }
  } catch (error) {
    out.push(`STOPPED: ${(error as Error).message}`);
  }
  return out;
}

if (!aiConfig().enabled) {
  console.log('No AI key here, so no sample was written.');
} else {
  console.log(`Model ${aiConfig().model}`);
  const weeks = await Promise.all(PEOPLE.map(week));
  let n = 0;
  for (const lines of weeks) for (const line of lines) console.log(`SAMPLE ${String((n += 1)).padStart(3, '0')} ${line}`);
  console.log(`TOTAL in ${total.promptTokens} out ${total.completionTokens} $${estimateCostUsd(total, ratesFor(aiConfig().model)).toFixed(4)}`);
}
