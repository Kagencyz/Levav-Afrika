/**
 * Kimi (Moonshot AI) provider adapter.
 *
 * One place where Levav talks to an AI model. Kimi's API is OpenAI-compatible
 * (POST {base}/chat/completions), so this adapter is plain fetch with no SDK.
 * Every product feature calls `chatJson` (structured output, validated with
 * zod) or `webSearch` (Kimi's built-in `$web_search` tool). Nothing in the
 * client ever calls a model, and no model output is trusted until validated.
 *
 * Configuration (server environment only, never committed):
 *   AI_PROVIDER    kimi (default). Leave it alone: any other value switches off CV reading and job
 *                  scouting. Claude is chosen per feature, with LEVAV28_AI_PROVIDER and LETTER_AI_PROVIDER.
 *   KIMI_API_KEY   required when AI_PROVIDER is kimi. Unset: every call throws AiUnavailableError.
 *   ANTHROPIC_API_KEY  required for a feature switched to Claude (Messages API).
 *   ANTHROPIC_BASE_URL default https://api.anthropic.com/v1.
 *   ANTHROPIC_MODEL    default claude-haiku-5-5 (lowest list price; change in config, not code).
 *   KIMI_BASE_URL  default https://api.moonshot.ai/v1 (international platform).
 *                  Keys from platform.moonshot.cn need https://api.moonshot.cn/v1.
 *   KIMI_MODEL     default kimi-k3. (The K2 series closed to new accounts on
 *                  31 October 2026 and retires at the end of December 2026.)
 *
 * Privacy: personal contact details must never reach the provider. `redactContact`
 * strips email addresses and phone numbers, and `chatJson`/`webSearch` apply it to
 * every message before sending (Zambia Data Protection Act: minimise cross-border data).
 */
import type { ZodTypeAny, output } from 'zod';

export class AiUnavailableError extends Error {
  constructor(message = 'AI is not configured on this server.') {
    super(message);
    this.name = 'AiUnavailableError';
  }
}

/** Tokens already spent when a call fails, so failed reads are still costed. */
const NO_USAGE = { promptTokens: 0, completionTokens: 0 };

export class AiProviderError extends Error {
  usage: Usage = { ...NO_USAGE };
  constructor(message: string, readonly status?: number) {
    super(message);
    this.name = 'AiProviderError';
  }
}

export class AiInvalidOutputError extends Error {
  usage: Usage = { ...NO_USAGE };
  constructor(message: string) {
    super(message);
    this.name = 'AiInvalidOutputError';
  }
}

/** The model itself declined. Asking again would only be declined again. */
export class AiRefusedError extends AiInvalidOutputError {
  constructor() {
    super('The AI declined to answer.');
    this.name = 'AiRefusedError';
  }
}

export type AiProvider = 'kimi' | 'anthropic';

export interface AiConfig {
  enabled: boolean;
  provider: AiProvider;
  apiKey: string | null;
  baseUrl: string;
  model: string;
  /** Claude only. Thinking counts towards the reply limit, so it is kept light unless turned off. */
  thinking?: 'light' | 'off';
}

const KIMI_DEFAULT_BASE_URL = 'https://api.moonshot.ai/v1';
const ANTHROPIC_DEFAULT_BASE_URL = 'https://api.anthropic.com/v1';
const ANTHROPIC_VERSION = '2026-10-21';
/** The owner's ceiling for one Claude reply (PDR-0048). Callers may ask for less, never more. */
export const CLAUDE_MAX_OUTPUT_TOKENS = 1500;

/**
 * Cover letters are written by Claude when `LETTER_AI_PROVIDER=anthropic`, and by the main provider
 * otherwise. The key alone does not switch it on, so a live letter can be tested first.
 * Everything else (CV reading, job scouting, Levav 28) stays with the main provider (PDR-0047).
 */
export function letterAiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  if (env.LETTER_AI_PROVIDER?.trim().toLowerCase() !== 'anthropic') return aiConfig(env);
  return providerConfig({ ...env, AI_PROVIDER: 'anthropic', ANTHROPIC_MODEL: env.ANTHROPIC_LETTER_MODEL?.trim() || 'claude-sonnet-5-6' });
}

/**
 * Who writes Levav 28 weeks: `LEVAV28_AI_PROVIDER`, kimi (the default) or anthropic (PDR-0048). Any
 * other value disables AI, so a typing mistake shows ready-made weeks and never sends work to a
 * service nobody chose. Claude writes with Haiku 5.5 unless `LEVAV28_CLAUDE_MODEL` says otherwise.
 */
export function levav28AiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const config = providerConfig({ ...env, AI_PROVIDER: env.LEVAV28_AI_PROVIDER?.trim() || 'kimi', ANTHROPIC_MODEL: env.LEVAV28_CLAUDE_MODEL?.trim() || 'claude-haiku-5-5' });
  // In the 26 Dec 2026 samples Haiku's thinking alone used up the 1,500 tokens; without it, replies fit.
  return /^claude-haiku/.test(config.model) ? { ...config, thinking: 'off' } : config;
}

/**
 * The main provider, for work outside the shared guard (CV reading, job scouting). Claude is refused here
 * because its daily budget is enforced only by the guard (PDR-0048).
 */
export function aiConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const config = providerConfig(env);
  return config.provider === 'anthropic' ? { ...config, enabled: false, apiKey: null } : config;
}

/** Reads one provider's settings. Features choose through aiConfig, letterAiConfig or levav28AiConfig. */
export function providerConfig(env: Record<string, string | undefined> = process.env): AiConfig {
  const requested = env.AI_PROVIDER?.trim().toLowerCase() || 'kimi';
  if (requested === 'anthropic') {
    const apiKey = env.ANTHROPIC_API_KEY?.trim() || null;
    return {
      enabled: apiKey !== null,
      provider: 'anthropic',
      apiKey,
      baseUrl: (env.ANTHROPIC_BASE_URL?.trim() || ANTHROPIC_DEFAULT_BASE_URL).replace(/\/+$/, ''),
      model: env.ANTHROPIC_MODEL?.trim() || 'claude-haiku-5-5',
    };
  }
  // An unrecognised provider name fails closed: AI stays off rather than falling back silently.
  const apiKey = requested === 'kimi' ? env.KIMI_API_KEY?.trim() || null : null;
  return {
    enabled: apiKey !== null,
    provider: 'kimi',
    apiKey,
    baseUrl: (env.KIMI_BASE_URL?.trim() || KIMI_DEFAULT_BASE_URL).replace(/\/+$/, ''),
    model: env.KIMI_MODEL?.trim() || 'kimi-k3',
  };
}

export interface Usage {
  promptTokens: number;
  completionTokens: number;
}

type Role = 'system' | 'user' | 'assistant' | 'tool';
export interface Message {
  role: Role;
  content: string;
  name?: string;
  tool_call_id?: string;
  tool_calls?: ToolCall[];
}
interface ToolCall {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
}

interface CompletionResponse {
  choices: { finish_reason: string; message: { role: 'assistant'; content: string | null; tool_calls?: ToolCall[] } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Zambian mobile numbers in any common layout: 0977 123 456, 097 712 3456,
// (097) 712-3456, 977 123 456, +260 977 123 456, (+260) 977-123-456.
const ZM_MOBILE = /(?<!\d)(?:\(?\+?260\)?[\s.-]*)?\(?0?[79]\d{1,2}\)?(?:[\s.-]*\d){6,7}(?!\d)/g;
// Fixed lines: 0211 123456, +260 211 123 456 (area codes 21x).
const ZM_FIXED = /(?<!\d)(?:\(?\+?260\)?[\s.-]*)?\(?0?21\d\)?(?:[\s.-]*\d){6}(?!\d)/g;
// Any other international number written with a leading +.
const INTERNATIONAL = /\+\d(?:[\s().-]*\d){8,14}(?!\d)/g;
// Zambian NRC numbers: 123456/78/1, also typed with spaces or dashes.
const NRC = /\b\d{6}\s?[\/ -]\s?\d{2}\s?[\/ -]\s?\d\b/g;

const digitsOf = (match: string) => match.replace(/\D/g, '');
const nationalPart = (digits: string) => digits.replace(/^260/, '').replace(/^0/, '');
/** Words that introduce a phone number on a CV. */
const PHONE_CUE = /(?:phone|tel|cell|mobile|mob|whats\s?app|contact|call|reach|my number)\b[^\n\d]{0,20}$/i;

/**
 * A match is a phone number when its digits form a valid Zambian number. A
 * bare nine digits with no 0, 260 or + in front (977 123 456) is also how
 * amounts and account numbers look, so it counts only after a phone cue.
 */
function isPhone(match: string, national: RegExp, whole: string, offset: number) {
  const digits = digitsOf(match);
  if (!national.test(nationalPart(digits))) return false;
  const marked = /^\(?\+|^\(?0|^\(?260/.test(match.trim()) || digits.length !== 9;
  return marked || PHONE_CUE.test(whole.slice(Math.max(0, offset - 40), offset));
}

/**
 * Remove email addresses, phone numbers and NRC numbers before text leaves
 * Levav. Ordinary numbers (years, amounts, staff numbers) are kept: a match
 * counts as a phone number only if its digits form a valid Zambian number
 * or it is written in international form.
 */
export function redactContact(text: string): string {
  return text
    .replace(EMAIL, '[email removed]')
    .replace(NRC, '[ID removed]')
    .replace(ZM_MOBILE, (m, offset: number, whole: string) => (isPhone(m, /^[79]\d{8}$/, whole, offset) ? '[phone removed]' : m))
    .replace(ZM_FIXED, (m, offset: number, whole: string) => (isPhone(m, /^21\d{7}$/, whole, offset) ? '[phone removed]' : m))
    .replace(INTERNATIONAL, (m) => (digitsOf(m).length >= 10 ? '[phone removed]' : m));
}

export interface CallOptions {
  /** Abort one provider call after this many milliseconds. Default 40 s. */
  timeoutMs?: number;
  /** Total time budget for chatJson, so the work always ends inside the 60 s function limit. Default 50 s. */
  budgetMs?: number;
  /** Ignored by K3-series models, whose sampling is fixed. */
  temperature?: number;
  /** Upper bound on generated tokens, reasoning included on K3. */
  maxTokens?: number;
  /** K3 thinking depth: low, high or max (provider default max). */
  reasoningEffort?: 'low' | 'high' | 'max';
  /** Injected in tests. */
  fetchImpl?: typeof fetch;
  config?: AiConfig;
  /** Told about every request to the provider, successful or not, so each one can be logged and costed. */
  onCall?: (call: ProviderCall) => void;
}

export interface ProviderCall {
  provider: AiProvider;
  model: string;
  /** What the provider said it used. Null when it failed or did not answer in time, and may still bill. */
  usage: Usage | null;
  /** The provider answered with an error, so nothing was written or billed. */
  refused: boolean;
  ms: number;
}

interface AnthropicResponse {
  content?: { type: string; text?: string }[];
  stop_reason?: string | null;
  usage?: { input_tokens?: number; output_tokens?: number };
}

/**
 * Sampling settings such as temperature are left at the provider's defaults.
 * Map the internal chat body onto Anthropic's Messages API. The system prompt
 * is a top-level field, `max_tokens` is required, and there is no
 * `response_format`: JSON is requested in the prompt and checked by `chatJson`.
 */
function toAnthropicBody({ model, thinking }: AiConfig, body: Record<string, unknown>) {
  const messages = (body.messages as Message[]) ?? [];
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n\n');
  const turns = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({ role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const), content: m.content }));
  const maxTokens = Math.min((body.max_tokens ?? body.max_completion_tokens ?? CLAUDE_MAX_OUTPUT_TOKENS) as number, CLAUDE_MAX_OUTPUT_TOKENS);
  return {
    model,
    max_tokens: maxTokens,
    ...(system ? { system } : {}),
    ...(thinking === 'off' ? { thinking: { type: 'disabled' } } : { output_config: { effort: 'low' } }),
    messages: turns,
  };
}

/** Reshape a Messages API reply into the chat-completions shape the rest of this module reads. */
function fromAnthropicResponse(payload: unknown): CompletionResponse {
  const reply = payload as AnthropicResponse;
  if (!Array.isArray(reply?.content)) throw new AiProviderError('AI provider returned an unexpected response.');
  const text = reply.content.filter((block) => block.type === 'text').map((block) => block.text ?? '').join('');
  return {
    choices: [{ finish_reason: reply.stop_reason === 'end_turn' ? 'stop' : (reply.stop_reason ?? 'stop'), message: { role: 'assistant', content: text } }],
    usage: { prompt_tokens: reply.usage?.input_tokens ?? 0, completion_tokens: reply.usage?.output_tokens ?? 0 },
  };
}

async function complete(body: Record<string, unknown>, options: CallOptions): Promise<CompletionResponse> {
  const { provider, model, enabled } = options.config ?? aiConfig();
  const started = Date.now();
  let usage: Usage | null = null;
  let refused = false;
  try {
    const response = await request(body, options);
    usage = { promptTokens: response.usage?.prompt_tokens ?? 0, completionTokens: response.usage?.completion_tokens ?? 0 };
    return response;
  } catch (error) {
    refused = error instanceof AiProviderError && error.status !== undefined;
    throw error;
  } finally {
    if (enabled) options.onCall?.({ provider, model, usage, refused, ms: Date.now() - started });
  }
}

async function request(
  body: Record<string, unknown>,
  options: CallOptions,
): Promise<CompletionResponse> {
  const config = options.config ?? aiConfig();
  if (!config.enabled || !config.apiKey) throw new AiUnavailableError();
  if (config.provider === 'anthropic') {
    const payload = await post(`${config.baseUrl}/messages`, {
      'content-type': 'application/json',
      authorization: `Bearer ${config.apiKey}`,
      'anthropic-version': ANTHROPIC_VERSION,
    }, toAnthropicBody(config, body), options);
    return fromAnthropicResponse(payload);
  }
  const payload = await post(`${config.baseUrl}/chat/completions`, {
    'content-type': 'application/json',
    authorization: `Bearer ${config.apiKey}`,
  }, { model: config.model, ...body }, options);
  const choices = (payload as { choices?: unknown })?.choices;
  if (!Array.isArray(choices) || choices.length === 0 || typeof (choices[0] as { message?: unknown })?.message !== 'object') {
    throw new AiProviderError('AI provider returned an unexpected response.');
  }
  return payload as CompletionResponse;
}

/** One POST with a timeout. Provider errors never echo the provider's body, which can contain the prompt. */
async function post(url: string, headers: Record<string, string>, body: unknown, options: CallOptions): Promise<unknown> {
  const fetchImpl = options.fetchImpl ?? fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? 40_000);
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new AiProviderError(`AI provider returned ${response.status}.`, response.status);
    }
    try {
      return await response.json();
    } catch {
      throw new AiProviderError('AI provider returned an unreadable response.');
    }
  } catch (error) {
    if (error instanceof AiProviderError) throw error;
    if ((error as Error).name === 'AbortError') throw new AiProviderError('AI provider timed out.');
    throw new AiProviderError('AI provider could not be reached.');
  } finally {
    clearTimeout(timer);
  }
}

function addUsage(total: Usage, response: CompletionResponse) {
  total.promptTokens += response.usage?.prompt_tokens ?? 0;
  total.completionTokens += response.usage?.completion_tokens ?? 0;
}

const redactAll = (messages: Message[]) => messages.map((m) => ({ ...m, content: redactContact(m.content) }));

/**
 * Ask for a JSON object and validate it. One repair attempt: if the reply is
 * not valid JSON for the schema, the model is shown the error once. A second
 * failure throws AiInvalidOutputError; nothing unvalidated is ever returned.
 */
/** Attach the tokens spent so far to any provider error, so failures are costed. */
async function withUsage<T>(usage: Usage, call: Promise<T>): Promise<T> {
  try {
    return await call;
  } catch (error) {
    if (error instanceof AiProviderError || error instanceof AiInvalidOutputError) error.usage = { ...usage };
    throw error;
  }
}

/** True for models with fixed sampling and always-on reasoning (Kimi K3 series). */
export function isReasoningModel(model: string) {
  return /^kimi-k3/.test(model);
}

/** Request fields the chosen model accepts. K3 rejects sampling overrides and uses max_completion_tokens. */
function generationFields(options: CallOptions, json: boolean): Record<string, unknown> {
  const model = (options.config ?? aiConfig()).model;
  if (isReasoningModel(model)) {
    return {
      reasoning_effort: options.reasoningEffort ?? 'low',
      ...(options.maxTokens ? { max_completion_tokens: options.maxTokens } : {}),
    };
  }
  return {
    ...(json ? { response_format: { type: 'json_object' } } : {}),
    temperature: options.temperature ?? 0.3,
    ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
  };
}

/** Pull the JSON object out of a reply that may wrap it in a code fence or a sentence. */
export function jsonFromReply(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = (fenced ? fenced[1] : text).trim();
  try {
    return JSON.parse(body);
  } catch {
    const start = body.indexOf('{');
    const end = body.lastIndexOf('}');
    if (start >= 0 && end > start) return JSON.parse(body.slice(start, end + 1));
    throw new SyntaxError('no JSON object');
  }
}

export async function chatJson<S extends ZodTypeAny>(
  schema: S,
  messages: Message[],
  options: CallOptions = {},
): Promise<{ data: output<S>; usage: Usage }> {
  const usage: Usage = { promptTokens: 0, completionTokens: 0 };
  const conversation = redactAll(messages);
  const started = Date.now();
  const budget = options.budgetMs ?? 50_000;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const remaining = budget - (Date.now() - started);
    // A repair turn only runs if it can still finish inside the function's limit.
    if (attempt > 0 && remaining < 15_000) break;
    const response = await withUsage(usage, complete(
      { messages: conversation, ...generationFields(options, true) },
      { ...options, timeoutMs: Math.min(options.timeoutMs ?? 40_000, Math.max(remaining, 5_000)) },
    ));
    addUsage(usage, response);
    if (response.choices[0]?.finish_reason === 'refusal') throw Object.assign(new AiRefusedError(), { usage: { ...usage } });
    const text = response.choices[0]?.message.content ?? '';
    let problem: string;
    try {
      const parsed = schema.safeParse(jsonFromReply(text));
      if (parsed.success) return { data: parsed.data as output<S>, usage };
      problem = parsed.error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`).join('; ');
    } catch {
      problem = 'The reply was not valid JSON.';
    }
    // Claude refuses an empty message in the conversation.
    conversation.push({ role: 'assistant', content: text.trim() || '(no reply)' });
    conversation.push({ role: 'user', content: `That reply did not match the required JSON format (${problem}). Reply again with only the corrected JSON object.` });
  }
  const error = new AiInvalidOutputError('The AI reply did not match the expected format.');
  error.usage = usage;
  throw error;
}

const WEB_SEARCH_TOOL = { type: 'builtin_function', function: { name: '$web_search' } } as const;

/**
 * Answer a question using Kimi's built-in web search. Kimi runs the search
 * itself; the client's only job is to hand each `$web_search` tool call's
 * arguments back unchanged, which is how Moonshot's builtin function works.
 */
export async function webSearch(
  messages: Message[],
  options: CallOptions & { maxRounds?: number } = {},
): Promise<{ text: string; usage: Usage; searches: number }> {
  // Kimi's $web_search is a Moonshot builtin; the Claude provider has no equivalent wired here.
  if ((options.config ?? aiConfig()).provider === 'anthropic') {
    throw new AiUnavailableError('Web search is not available with the Claude provider.');
  }
  const usage: Usage = { promptTokens: 0, completionTokens: 0 };
  const conversation: Message[] = redactAll(messages);
  let searches = 0;
  for (let round = 0; round < (options.maxRounds ?? 4); round += 1) {
    const response = await withUsage(usage, complete(
      { messages: conversation, tools: [WEB_SEARCH_TOOL], ...generationFields(options, false) },
      options,
    ));
    addUsage(usage, response);
    const choice = response.choices[0];
    if (!choice) throw new AiInvalidOutputError('The AI returned no answer.');
    if (choice.finish_reason !== 'tool_calls' || !choice.message.tool_calls?.length) {
      return { text: choice.message.content ?? '', usage, searches };
    }
    conversation.push({ role: 'assistant', content: choice.message.content ?? '', tool_calls: choice.message.tool_calls });
    for (const call of choice.message.tool_calls) {
      if (call.function.name !== '$web_search') {
        throw new AiInvalidOutputError(`Unexpected tool call: ${call.function.name}`);
      }
      searches += 1;
      conversation.push({ role: 'tool', tool_call_id: call.id, name: call.function.name, content: call.function.arguments });
    }
  }
  throw new AiInvalidOutputError('Web search did not finish within the allowed rounds.');
}

/** Rough USD cost for logs and budgets. Rates are per million tokens; keep in step with the provider's price list. */
export const KIMI_K2_6_RATES = { inputPerMillion: 0.95, outputPerMillion: 4.0 } as const;
/** Kimi K3 list price (cache miss), checked 12 Dec 2026. Reasoning tokens bill as output. */
export const KIMI_K3_RATES = { inputPerMillion: 3.0, outputPerMillion: 15.0 } as const;
/**
 * Claude list prices, standard cache-miss non-batch, from the Anthropic pricing page (checked 21 Dec 2026).
 * Haiku 5.5 costs more above 100,000 prompt tokens ($0.50 / $2.50); CV and vacancy prompts stay well below that.
 */
export const CLAUDE_HAIKU_5_5_RATES = { inputPerMillion: 0.1, outputPerMillion: 0.5 } as const;
export const CLAUDE_SONNET_5_5_RATES = { inputPerMillion: 2.0, outputPerMillion: 10.0 } as const;
export const CLAUDE_OPUS_5_5_RATES = { inputPerMillion: 4.0, outputPerMillion: 20.0 } as const;
export function ratesFor(model: string) {
  if (/^claude-haiku-5-5/.test(model)) return CLAUDE_HAIKU_5_5_RATES;
  if (/^claude-sonnet-5-[56]/.test(model)) return CLAUDE_SONNET_5_5_RATES;
  if (/^claude-opus-5-5/.test(model)) return CLAUDE_OPUS_5_5_RATES;
  // An unknown Claude model is costed at the highest rate here, so a budget is never overshot by a guess.
  if (/^claude-/.test(model)) return CLAUDE_OPUS_5_5_RATES;
  return isReasoningModel(model) ? KIMI_K3_RATES : KIMI_K2_6_RATES;
}
export function estimateCostUsd(usage: Usage, rates: { inputPerMillion: number; outputPerMillion: number } = ratesFor(aiConfig().model)) {
  return (usage.promptTokens * rates.inputPerMillion + usage.completionTokens * rates.outputPerMillion) / 1_000_000;
}

