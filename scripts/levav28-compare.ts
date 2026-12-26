/**
 * Writes the same Levav 28 weeks with Kimi, Claude Haiku 5.5 and Claude Sonnet 5.6, so a person can read
 * them side by side (PDR-0048). Invented people, no database, no member data. Every model gets the same
 * person, the same kind of week and the same situations, with the reply limit the live site would use.
 *
 * Run where the keys already are: npx tsx scripts/levav28-compare.ts
 */
import { AiInvalidOutputError, AiProviderError, providerConfig, estimateCostUsd, ratesFor, type AiConfig, type ProviderCall, type Usage } from '../server/lib/ai/kimi.js';
import { drawFrame, drawOccasion, type DrawnFrame } from '../server/lib/levav28/frames.js';
import { generateDay, generateSetting, type EarlierDay, type Intake } from '../server/lib/levav28/generate.js';

const LIMIT = 1500;
const PEOPLE: Array<Intake & { label: string }> = [
  { label: 'accountant', seniority: 'doing', goal: 'Become a senior accountant', work: 'Accountant\nSkills: Reconciliations, Payroll\nProvince: Copperbelt' },
  { label: 'stores-manager', seniority: 'heading', goal: 'Run stores for a bigger company', work: 'Stores manager\nSkills: Stock control, Team supervision\nProvince: Lusaka' },
];
const env = process.env;
const MODELS: Array<{ label: string; config: AiConfig; limit: number }> = [
  { label: 'kimi', config: providerConfig({ ...env, AI_PROVIDER: 'kimi' }), limit: LIMIT },
  { label: 'haiku', config: providerConfig({ ...env, AI_PROVIDER: 'anthropic', ANTHROPIC_MODEL: 'claude-haiku-5-5' }), limit: LIMIT },
  { label: 'haiku-no-thinking', config: { ...providerConfig({ ...env, AI_PROVIDER: 'anthropic', ANTHROPIC_MODEL: 'claude-haiku-5-5' }), thinking: 'off' }, limit: LIMIT },
  { label: 'sonnet', config: providerConfig({ ...env, AI_PROVIDER: 'anthropic', ANTHROPIC_MODEL: 'claude-sonnet-5-6' }), limit: LIMIT },
];
/** The same mixed week for every model, so later days follow the same kind of choices. */
const PICKS = ['partial', 'sound', 'unsound', 'sound', 'partial'] as const;

const out = (kind: string, value: unknown) => console.log(`CMP ${kind} ${JSON.stringify(value)}`);

async function write(model: (typeof MODELS)[number], person: (typeof PEOPLE)[number], frames: DrawnFrame[]) {
  const id = { model: model.label, person: person.label };
  const step = async <T extends { usage: Usage; rounds?: number }>(piece: string, run: (onCall: (call: ProviderCall) => void) => Promise<T>): Promise<T | null> => {
    const calls: ProviderCall[] = [];
    const started = Date.now();
    let error: string | null = null;
    let result: T | null = null;
    try {
      result = await run((call) => calls.push(call));
    } catch (problem) {
      error = problem instanceof AiInvalidOutputError || problem instanceof AiProviderError ? `${problem.name}: ${problem.message}` : (problem as Error).name;
    }
    const usage = calls.reduce((sum, call) => ({ promptTokens: sum.promptTokens + (call.usage?.promptTokens ?? 0), completionTokens: sum.completionTokens + (call.usage?.completionTokens ?? 0) }), { promptTokens: 0, completionTokens: 0 });
    out('call', { ...id, piece, ok: error === null, error, seconds: Math.round((Date.now() - started) / 100) / 10, requests: calls.length, failed: calls.filter((call) => !call.usage).length, most: Math.max(0, ...calls.map((call) => call.usage?.completionTokens ?? 0)), ...usage, usd: estimateCostUsd(usage, ratesFor(model.config.model)), rounds: result?.rounds });
    return result;
  };
  const options = { config: model.config, maxTokens: model.limit };
  const place = await step('workplace', (onCall) => generateSetting(person, { ...options, onCall }));
  if (!place) return;
  out('workplace', { ...id, ...place.setting });
  const earlier: EarlierDay[] = [];
  for (const [index, drawn] of frames.entries()) {
    const day = index + 1;
    const written = await step(`day ${day}`, (onCall) => generateDay({ setting: place.setting, seniority: person.seniority, day, earlier, drawn }, { ...options, onCall }));
    if (!written) continue;
    const { content } = written;
    const chosen = content.options.find((o) => o.outcome === PICKS[index])!;
    out('day', { ...id, day, situation: drawn.frame.kpi, from: content.from, stimulus: content.stimulus, options: content.options.map(({ text, outcome }) => ({ text, outcome })) });
    earlier.push({ day, stimulus: content.stimulus, chosen: chosen.text });
  }
}

for (const model of MODELS) out('model', { label: model.label, model: model.config.model, key: model.config.enabled, limit: model.limit });
await Promise.all(PEOPLE.map(async (person) => {
  const drawn = drawOccasion();
  const frames: DrawnFrame[] = [];
  for (let day = 1; day <= 5; day += 1) frames.push(drawFrame({ day, seniority: person.seniority, thisWeek: frames.map((f) => f.frame.kpi), recent: [] }));
  out('drawn', { person: person.label, ...drawn, frames: frames.map((f) => f.frame.kpi) });
  await Promise.all(MODELS.filter((model) => model.config.enabled).map((model) => write(model, { ...person, drawn }, frames)));
}));
out('done', {});
