import { levav28AiConfig, letterAiConfig, providerConfig } from './kimi.js';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  AiInvalidOutputError,
  AiProviderError,
  AiUnavailableError,
  aiConfig,
  chatJson,
  estimateCostUsd,
  jsonFromReply,
  ratesFor,
  redactContact,
  webSearch,
} from './kimi';

const config = { enabled: true, provider: 'kimi' as const, apiKey: 'test-key', baseUrl: 'https://api.example.test/v1', model: 'kimi-k2.6' };

function fakeFetch(replies: unknown[], seen: { url: string; body: any; headers: any }[] = []) {
  let i = 0;
  const impl = (async (url: string, init: RequestInit) => {
    seen.push({ url, body: JSON.parse(String(init.body)), headers: init.headers });
    const reply = replies[Math.min(i++, replies.length - 1)];
    if (typeof reply === 'number') return new Response('secret prompt echo', { status: reply });
    return new Response(JSON.stringify(reply), { status: 200 });
  }) as unknown as typeof fetch;
  return impl;
}

const answer = (content: string, usage = { prompt_tokens: 100, completion_tokens: 20 }) => ({
  choices: [{ finish_reason: 'stop', message: { role: 'assistant', content } }],
  usage,
});

describe('aiConfig', () => {
  it('is disabled without a key and defaults to the international endpoint', () => {
    expect(aiConfig({})).toMatchObject({ enabled: false, baseUrl: 'https://api.moonshot.ai/v1', model: 'kimi-k3' });
    expect(aiConfig({ KIMI_API_KEY: ' k ', KIMI_BASE_URL: 'https://api.moonshot.cn/v1/' })).toMatchObject({
      enabled: true, apiKey: 'k', baseUrl: 'https://api.moonshot.cn/v1',
    });
  });
});

describe('redactContact', () => {
  it.each([
    '+260 977 123 456', '(+260) 977 123 456', '+260977123456', '260977123456', '0977123456', '0977 123 456',
    '097 712 3456', '(097) 712-3456', '977 123 456', '0961-234-567', '0211 123456', '+260 211 123 456', '+44 20 7946 0958',
  ])('removes the phone number %s', (phone) => {
    const out = redactContact(`Call me on ${phone} today.`);
    expect(out).toBe('Call me on [phone removed] today.');
  });

  it('removes emails and NRC numbers', () => {
    expect(redactContact('mail mwila.banda@example.co.zm, NRC 123456/78/1')).toBe('mail [email removed], NRC [ID removed]');
  });

  it.each([
    'Worked 2012-2016 2017-2020',
    '2009 2010 2011',
    'ISBN 978-3-16-148410-0',
    'ZMW 1 500 000 000',
    'Employee no 1234567890',
    '5 years, K9,000 per month',
    'Kansanshi 2019 - 2023, Lumwana 2016 - 2019',
  ])('keeps ordinary numbers in "%s"', (text) => {
    expect(redactContact(text)).toBe(text);
  });

  it('removes a bare nine-digit number introduced as "my number"', () => {
    expect(redactContact('My number is 977 123 456')).toBe('My number is [phone removed]');
  });

  it('removes two numbers written with a slash between them', () => {
    expect(redactContact('Phone: 0977123456/0966123456')).toBe('Phone: [phone removed]/[phone removed]');
    expect(redactContact('Cell 0977 123 456 / 0211 252 525')).toBe('Cell [phone removed] / [phone removed]');
  });

  it.each(['Managed 900 000 000 kwacha', 'Budget K 970 000 000', 'Account 712 345 678'])(
    'keeps a bare nine-digit figure that is not introduced as a phone number: "%s"',
    (text) => expect(redactContact(text)).toBe(text),
  );

  it('separates a phone number from a year written next to it', () => {
    expect(redactContact('2019 0977123456')).toBe('2019 [phone removed]');
  });
});

describe('chatJson', () => {
  const schema = z.object({ title: z.string(), score: z.number().int().min(1).max(5) });

  it('refuses to call out when AI is not configured', async () => {
    await expect(chatJson(schema, [{ role: 'user', content: 'x' }], { config: { ...config, enabled: false, apiKey: null } }))
      .rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('returns validated data, sends JSON mode and redacts contact details', async () => {
    const seen: any[] = [];
    const result = await chatJson(schema, [{ role: 'user', content: 'Rate Mwila, 0977123456' }], {
      config, fetchImpl: fakeFetch([answer('{"title":"Electrician","score":4}')], seen),
    });
    expect(result.data).toEqual({ title: 'Electrician', score: 4 });
    expect(result.usage).toEqual({ promptTokens: 100, completionTokens: 20 });
    expect(seen[0].url).toBe('https://api.example.test/v1/chat/completions');
    expect(seen[0].headers.authorization).toBe('Bearer test-key');
    expect(seen[0].body.response_format).toEqual({ type: 'json_object' });
    expect(JSON.stringify(seen[0].body.messages)).not.toContain('0977123456');
  });

  it('repairs once, then gives up rather than return unvalidated output', async () => {
    const repaired = await chatJson(schema, [{ role: 'user', content: 'x' }], {
      config, fetchImpl: fakeFetch([answer('{"title":"A","score":9}'), answer('{"title":"A","score":3}')]),
    });
    expect(repaired.data.score).toBe(3);
    expect(repaired.usage.promptTokens).toBe(200);

    await expect(chatJson(schema, [{ role: 'user', content: 'x' }], {
      config, fetchImpl: fakeFetch([answer('not json'), answer('{"title":1}')]),
    })).rejects.toBeInstanceOf(AiInvalidOutputError);
  });

  it('rejects a 200 response with an unexpected body and keeps tokens already spent', async () => {
    const error = await chatJson(schema, [{ role: 'user', content: 'x' }], {
      config, fetchImpl: fakeFetch([answer('not json'), {}]),
    }).catch((e) => e);
    expect(error).toBeInstanceOf(AiProviderError);
    expect(error.usage).toEqual({ promptTokens: 100, completionTokens: 20 });
  });

  it('reports the tokens spent when the output never validates', async () => {
    const error = await chatJson(schema, [{ role: 'user', content: 'x' }], {
      config, fetchImpl: fakeFetch([answer('not json'), answer('{}')]),
    }).catch((e) => e);
    expect(error).toBeInstanceOf(AiInvalidOutputError);
    expect(error.usage).toEqual({ promptTokens: 200, completionTokens: 40 });
  });

  it('surfaces provider errors without leaking the response body', async () => {
    const error = await chatJson(schema, [{ role: 'user', content: 'x' }], { config, fetchImpl: fakeFetch([429]) }).catch((e) => e);
    expect(error).toBeInstanceOf(AiProviderError);
    expect(error.status).toBe(429);
    expect(error.message).not.toContain('secret');
  });
});

describe('webSearch', () => {
  it('echoes $web_search arguments back and returns the final answer', async () => {
    const seen: any[] = [];
    const toolTurn = {
      choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: '', tool_calls: [
        { id: 'call_1', type: 'function', function: { name: '$web_search', arguments: '{"search_result":{"search_id":"abc"}}' } },
      ] } }],
      usage: { prompt_tokens: 50, completion_tokens: 5 },
    };
    const result = await webSearch([{ role: 'user', content: 'Open accountant vacancies in Lusaka' }], {
      config, fetchImpl: fakeFetch([toolTurn, answer('Found 3 vacancies.')], seen),
    });
    expect(result).toMatchObject({ text: 'Found 3 vacancies.', searches: 1, usage: { promptTokens: 150, completionTokens: 25 } });
    expect(seen[0].body.tools).toEqual([{ type: 'builtin_function', function: { name: '$web_search' } }]);
    const toolMessage = seen[1].body.messages.at(-1);
    expect(toolMessage).toMatchObject({ role: 'tool', tool_call_id: 'call_1', name: '$web_search', content: '{"search_result":{"search_id":"abc"}}' });
  });

  it('rejects tool calls it did not offer', async () => {
    const rogue = { choices: [{ finish_reason: 'tool_calls', message: { role: 'assistant', content: '', tool_calls: [
      { id: 'x', type: 'function', function: { name: 'delete_everything', arguments: '{}' } },
    ] } }] };
    await expect(webSearch([{ role: 'user', content: 'x' }], { config, fetchImpl: fakeFetch([rogue]) })).rejects.toBeInstanceOf(AiInvalidOutputError);
  });
});

describe('estimateCostUsd', () => {
  it('prices tokens at the rates of the model used', () => {
    const million = { promptTokens: 1_000_000, completionTokens: 1_000_000 };
    expect(estimateCostUsd(million, ratesFor('kimi-k2.6'))).toBeCloseTo(4.95);
    expect(estimateCostUsd(million, ratesFor('kimi-k3'))).toBeCloseTo(18);
  });
});

describe('Kimi K3 requests', () => {
  const k3 = { ...config, model: 'kimi-k3' };
  const schema = z.object({ title: z.string() });

  it('sends reasoning effort and max_completion_tokens, and no fixed sampling fields', async () => {
    const seen: any[] = [];
    await chatJson(schema, [{ role: 'user', content: 'x' }], {
      config: k3, temperature: 0.1, maxTokens: 8000, fetchImpl: fakeFetch([answer('{"title":"A"}')], seen),
    });
    const body = seen[0].body;
    expect(body).toMatchObject({ model: 'kimi-k3', reasoning_effort: 'low', max_completion_tokens: 8000 });
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('max_tokens');
    expect(body).not.toHaveProperty('response_format');
  });

  it('reads JSON wrapped in a code fence or a sentence', async () => {
    const fenced = await chatJson(schema, [{ role: 'user', content: 'x' }], {
      config: k3, fetchImpl: fakeFetch([answer('Here it is:\n```json\n{"title":"Clerk"}\n```')]),
    });
    expect(fenced.data.title).toBe('Clerk');
    expect(jsonFromReply('Sure. {"title":"Driver"} Done.')).toEqual({ title: 'Driver' });
  });

  it('skips the repair turn when it would overrun the time budget', async () => {
    const seen: any[] = [];
    const error = await chatJson(schema, [{ role: 'user', content: 'x' }], {
      config: k3, budgetMs: 10_000, fetchImpl: fakeFetch([answer('nope')], seen),
    }).catch((e) => e);
    expect(error).toBeInstanceOf(AiInvalidOutputError);
    expect(seen).toHaveLength(1);
  });
});

describe('Claude provider', () => {
  const claude = { AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-test' };
  const reply = (text: string) => ({
    content: [{ type: 'text', text }],
    stop_reason: 'end_turn',
    usage: { input_tokens: 120, output_tokens: 30 },
  });
  const schema = z.object({ ok: z.boolean() });

  it('is selected only when asked for, with its own key and default model', () => {
    expect(aiConfig({ ANTHROPIC_API_KEY: 'sk-test' })).toMatchObject({ provider: 'kimi', enabled: false });
    expect(providerConfig(claude)).toMatchObject({
      provider: 'anthropic',
      enabled: true,
      apiKey: 'sk-test',
      baseUrl: 'https://api.anthropic.com/v1',
      model: 'claude-haiku-5-5',
    });
    expect(providerConfig({ AI_PROVIDER: 'anthropic' })).toMatchObject({ enabled: false });
    // An unknown provider fails closed rather than falling back to Kimi.
    expect(aiConfig({ AI_PROVIDER: 'openai', ANTHROPIC_API_KEY: 'sk-test', KIMI_API_KEY: 'k' })).toMatchObject({ enabled: false });
  });

  it('sends a Messages request, redacts contact details and validates the reply', async () => {
    const seen: { url: string; body: any; headers: any }[] = [];
    const result = await chatJson(
      schema,
      [
        { role: 'system', content: 'Reply in JSON.' },
        { role: 'user', content: 'Reach me at someone@example.com' },
      ],
      { config: providerConfig(claude), fetchImpl: fakeFetch([reply('{"ok":true}')], seen) },
    );
    expect(result.data).toEqual({ ok: true });
    expect(result.usage).toEqual({ promptTokens: 120, completionTokens: 30 });
    expect(seen[0].url).toBe('https://api.anthropic.com/v1/messages');
    expect(seen[0].headers.authorization).toBe('Bearer sk-test');
    expect(seen[0].headers['anthropic-version']).toBe('2026-10-21');
    expect(seen[0].headers['x-api-key']).toBeUndefined();
    expect(seen[0].body.model).toBe('claude-haiku-5-5');
    expect(seen[0].body.system).toBe('Reply in JSON.');
    expect(seen[0].body.messages).toEqual([{ role: 'user', content: 'Reach me at [email removed]' }]);
    expect(seen[0].body.max_tokens).toBeGreaterThan(0);
    expect(seen[0].body.response_format).toBeUndefined();
  });

  it('fails without echoing the provider body on an error status', async () => {
    await expect(
      chatJson(schema, [{ role: 'user', content: 'x' }], { config: providerConfig(claude), fetchImpl: fakeFetch([401]) }),
    ).rejects.toMatchObject({ name: 'AiProviderError', status: 401, message: 'AI provider returned 401.' });
  });

  it('writes cover letters only when switched on, and changes nothing else', () => {
    const both = { LETTER_AI_PROVIDER: 'anthropic', KIMI_API_KEY: 'k', ANTHROPIC_API_KEY: 'sk-test' };
    expect(letterAiConfig(both)).toMatchObject({ provider: 'anthropic', model: 'claude-sonnet-5-6', apiKey: 'sk-test', enabled: true });
    expect(aiConfig(both)).toMatchObject({ provider: 'kimi', apiKey: 'k' });
    expect(letterAiConfig({ KIMI_API_KEY: 'k', ANTHROPIC_API_KEY: 'sk-test' })).toMatchObject({ provider: 'kimi' });
    expect(letterAiConfig({ KIMI_API_KEY: 'k', LETTER_AI_PROVIDER: 'anthropic' })).toMatchObject({ enabled: false });
  });

  it('writes Levav 28 with Kimi unless switched, and a mistyped switch stops it', () => {
    const both = { KIMI_API_KEY: 'k', ANTHROPIC_API_KEY: 'sk-test' };
    expect(levav28AiConfig(both)).toMatchObject({ provider: 'kimi', apiKey: 'k' });
    expect(levav28AiConfig({ ...both, AI_PROVIDER: 'anthropic' })).toMatchObject({ provider: 'kimi' });
    expect(levav28AiConfig({ ...both, LEVAV28_AI_PROVIDER: 'anthropic' })).toMatchObject({ provider: 'anthropic', model: 'claude-haiku-5-5' });
    expect(levav28AiConfig({ ...both, LEVAV28_AI_PROVIDER: 'anthropic', LEVAV28_CLAUDE_MODEL: 'claude-sonnet-5-6' })).toMatchObject({ model: 'claude-sonnet-5-6' });
    expect(levav28AiConfig({ ...both, LEVAV28_AI_PROVIDER: 'claude' })).toMatchObject({ enabled: false });
  });

  it('never asks for more than 1,500 output tokens, and reports every request', async () => {
    const seen: any[] = [];
    const calls: unknown[] = [];
    await chatJson(z.object({ ok: z.boolean() }), [{ role: 'user', content: 'x' }], { config: levav28AiConfig({ LEVAV28_AI_PROVIDER: 'anthropic', ANTHROPIC_API_KEY: 'sk-test' }), maxTokens: 9000, onCall: (call) => calls.push(call), fetchImpl: fakeFetch([reply('nope'), reply('{"ok":true}')], seen) });
    expect(seen.map((r) => [r.body.max_tokens, r.body.thinking])).toEqual([[1500, { type: 'disabled' }], [1500, { type: 'disabled' }]]);
    expect(calls).toHaveLength(2);
    expect(calls[0]).toMatchObject({ provider: 'anthropic', model: 'claude-haiku-5-5', usage: { promptTokens: expect.any(Number) } });
    expect(ratesFor('claude-something-new')).toEqual({ inputPerMillion: 4, outputPerMillion: 20 });
  });

  it('is closed to work outside the shared budget', () => {
    expect(aiConfig({ ...claude, KIMI_API_KEY: 'k' })).toMatchObject({ enabled: false, apiKey: null });
  });

  it('refuses web search, which has no Claude equivalent here', async () => {
    await expect(
      webSearch([{ role: 'user', content: 'x' }], { config: providerConfig(claude), fetchImpl: fakeFetch([reply('x')]) }),
    ).rejects.toBeInstanceOf(AiUnavailableError);
  });

  it('prices Haiku 5.5 at its list rate', () => {
    expect(ratesFor('claude-haiku-5-5')).toEqual({ inputPerMillion: 0.1, outputPerMillion: 0.5 });
    expect(ratesFor('claude-sonnet-5-5')).toEqual({ inputPerMillion: 2, outputPerMillion: 10 });
  });
});
