import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  AiInvalidOutputError,
  AiProviderError,
  AiUnavailableError,
  aiConfig,
  chatJson,
  estimateCostUsd,
  redactContact,
  webSearch,
} from './kimi';

const config = { enabled: true, apiKey: 'test-key', baseUrl: 'https://api.example.test/v1', model: 'kimi-k2.6' };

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
    expect(aiConfig({})).toMatchObject({ enabled: false, baseUrl: 'https://api.moonshot.ai/v1', model: 'kimi-k2.6' });
    expect(aiConfig({ KIMI_API_KEY: ' k ', KIMI_BASE_URL: 'https://api.moonshot.cn/v1/' })).toMatchObject({
      enabled: true, apiKey: 'k', baseUrl: 'https://api.moonshot.cn/v1',
    });
  });
});

describe('redactContact', () => {
  it('removes emails and Zambian phone numbers but keeps ordinary numbers', () => {
    const out = redactContact('Call +260 977 123 456 or 0961234567, mail mwila@example.com. 5 years, K9,000.');
    expect(out).not.toMatch(/977|0961234567|mwila@/);
    expect(out).toContain('5 years, K9,000.');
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
  it('prices tokens at the K2.6 rates', () => {
    expect(estimateCostUsd({ promptTokens: 1_000_000, completionTokens: 1_000_000 })).toBeCloseTo(4.95);
  });
});
