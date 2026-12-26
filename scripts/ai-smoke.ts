/**
 * One non-personal smoke call to the configured AI provider.
 *
 * Purpose: prove that the Claude adapter authenticates, reaches the model, validates
 * a structured reply and reports token usage, before any member data is sent.
 *
 * Guards (all must pass, otherwise the script exits without calling anything):
 *   - LETTER_AI_PROVIDER must be exactly "anthropic", so this never silently tests Kimi.
 *   - VERCEL_ENV must not be "production".
 *   - ANTHROPIC_API_KEY must be set. The key is never printed.
 *
 * The prompt contains no personal data. Output is limited to pass or fail, the model ID,
 * token counts and an estimated cost. Provider errors show only their status.
 *
 * Run against Preview only, with Preview environment variables injected:
 *   npx vercel env run -e preview -- npx tsx scripts/ai-smoke.ts
 */
import { z } from 'zod';
import { AiProviderError, AiUnavailableError, chatJson, letterAiConfig, estimateCostUsd, ratesFor } from '../server/lib/ai/kimi.js';

const SMOKE_SCHEMA = z.object({ ok: z.literal(true) }).strict();

function fail(reason: string): never {
  console.error(`SMOKE FAIL: ${reason}`);
  process.exit(1);
}

async function main() {
  if (process.env.VERCEL_ENV === 'production') fail('refusing to run against production.');

  const config = letterAiConfig(process.env);
  if (config.provider !== 'anthropic') fail('set LETTER_AI_PROVIDER=anthropic. Refusing to test another provider.');
  if (!config.enabled || !config.apiKey) fail('ANTHROPIC_API_KEY is not set in this environment.');

  console.log(`Provider: ${config.provider}`);
  console.log(`Model: ${config.model}`);
  console.log(`Environment: ${process.env.VERCEL_ENV ?? 'local (no VERCEL_ENV)'}`);

  try {
    const { data, usage } = await chatJson(
      SMOKE_SCHEMA,
      [
        { role: 'system', content: 'Reply with only a JSON object and no other text.' },
        { role: 'user', content: 'Return the JSON object {"ok": true}.' },
      ],
      { config, maxTokens: 1000, timeoutMs: 20_000, budgetMs: 30_000 },
    );
    const cost = estimateCostUsd(usage, ratesFor(config.model));
    console.log(`Reply validated: ${JSON.stringify(data)}`);
    console.log(`Input tokens: ${usage.promptTokens}`);
    console.log(`Output tokens: ${usage.completionTokens}`);
    console.log(`Estimated cost: $${cost.toFixed(6)}`);
    if (usage.promptTokens <= 0 || usage.completionTokens <= 0) fail('provider returned no token usage.');
    console.log('SMOKE PASS');
  } catch (error) {
    if (error instanceof AiUnavailableError) fail('AI is unavailable in this configuration.');
    if (error instanceof AiProviderError) fail(`provider error (${error.name}): ${error.message}`);
    fail(`unexpected error (${(error as Error).name})`);
  }
}

void main();
