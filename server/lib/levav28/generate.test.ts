import { describe, expect, it } from 'vitest';
import { FRAMES, WEEK_DAYS } from './frames.js';
import { PROMPT_VERSION, RoleUnclearError, arrangeOptions, dayFromPack, generateDay, generateSetting, settingFromPack, type Setting } from './generate.js';
import { PACKS } from './packs.js';
import { OUTCOMES } from './scenario.js';
import { weekView, nextDay, type StoredWeek } from './week.js';

const config = { enabled: true, apiKey: 'test', baseUrl: 'https://ai.test/v1', model: 'kimi-k3' };

/** A provider that gives the queued replies in order and records each request. */
function provider(...replies: unknown[]) {
  const requests: Array<{ messages: Array<{ role: string; content: string }> }> = [];
  const fetchImpl = (async (_url: string, init: { body: string }) => {
    requests.push(JSON.parse(init.body));
    const reply = replies.shift();
    return new Response(JSON.stringify({
      choices: [{ finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(reply) } }],
      usage: { prompt_tokens: 10, completion_tokens: 5 },
    }));
  }) as unknown as typeof fetch;
  return { requests, options: { config, fetchImpl } };
}

const setting: Setting = {
  roleTitle: 'Tailor',
  title: 'School uniform week at a Chilenje workshop',
  context: 'You sew at a small workshop in Chilenje. A school order of forty uniforms is due on Friday.',
  people: [
    { name: 'Bwalya', role: 'Workshop owner', relationship: 'superior' },
    { name: 'Natasha', role: 'Fellow tailor', relationship: 'peer' },
    { name: 'Mr Tembo', role: 'School buyer', relationship: 'client' },
  ],
};
const day = {
  from: 'Natasha',
  stimulus: 'The order sheet says forty shirts, but you count thirty-six cut pieces on the table. Bwalya wants the number before lunch.',
  sound: 'Count the pieces again against the sheet, find where four went, and note it on the order.',
  partial: 'Tell Bwalya that four pieces are missing and ask what she would like you to do next.',
  unsound: 'Change the order sheet to thirty-six so that it matches the pieces on the table today.',
};
const passes = { couldInjure: false, statesRule: false, mismatched: [], reason: '' };
const intake = { work: 'I sew school uniforms and dresses at home', goal: 'Run my own shop', seniority: 'doing' as const };

describe('Levav 28 frames', () => {
  it('has one frame per day, each with a behaviour and feedback for every outcome', () => {
    expect(FRAMES.map((f) => f.day)).toEqual(Array.from({ length: WEEK_DAYS }, (_, i) => i + 1));
    for (const f of FRAMES) for (const o of OUTCOMES) {
      expect(f.behaviours[o].length).toBeGreaterThan(10);
      expect(f.feedback[o]).not.toMatch(/\b(sound|unsound|partial|score|correct|wrong answer)\b/i);
    }
  });
});

describe('workplace generation', () => {
  it('returns the checked workplace and marks the person’s words as information, not instructions', async () => {
    const ai = provider({ status: 'ok', ...setting });
    const { setting: out } = await generateSetting(intake, ai.options);
    expect(out).toEqual(setting);
    expect(ai.requests[0]!.messages[1]!.content).toContain('<person>');
  });

  it('removes contact details before anything reaches the provider', async () => {
    const ai = provider({ status: 'ok', ...setting });
    await generateSetting({ ...intake, work: 'I sew uniforms, call me on 0977 123 456 or me@example.com, NRC 123456 78 1' }, ai.options);
    const sent = JSON.stringify(ai.requests);
    expect(sent).not.toContain('0977');
    expect(sent).not.toContain('me@example.com');
    expect(sent).not.toContain('123456 78 1');
  });

  it('refuses a boss for someone who heads the work, then accepts the corrected reply', async () => {
    const fixed = { ...setting, people: setting.people.map((p) => ({ ...p, relationship: p.relationship === 'superior' ? 'client' : p.relationship })) };
    const ai = provider({ status: 'ok', ...setting }, { status: 'ok', ...fixed });
    const { setting: out } = await generateSetting({ ...intake, seniority: 'heading' }, ai.options);
    expect(ai.requests).toHaveLength(2);
    expect(out.people.some((p) => p.relationship === 'superior')).toBe(false);
  });

  it.each([
    'You are on duty at a clinic in Ndola this week, and 20% of the stock cards are still missing entries.',
    'You sell MTN and Airtel airtime from a kiosk in Matero, and you handle mobile money for the neighbours.',
    'You file tax papers for small traders in Kitwe, and 60% of the receipts are still in a box on the floor.',
    'You keep a clinic register in Chipata, and the cupboard holds forty boxes of 500 mg paracetamol tablets.',
  ])('accepts ordinary work talk: %s', async (context) => {
    const { setting: out } = await generateSetting(intake, provider({ status: 'ok', ...setting, context }).options);
    expect(out.context).toBe(context);
  });

  it('says so when the description is not usable work', async () => {
    await expect(generateSetting(intake, provider({ status: 'unclear' }).options)).rejects.toBeInstanceOf(RoleUnclearError);
  });

  it.each([
    'You must do this by law before Friday, and everyone in the workshop knows it.',
    'The industry average for returns is known to everyone who works in this place.',
    'Send the details to orders@school.example before the end of the working day.',
    'You work at a shop in Lusaka. The law requires VAT on this sale and the owner knows it well.',
    'You prepare the books for a trader in Lusaka, and the PAYE rate this month is 30% for all staff.',
    'You work at Shoprite in Lusaka, where the shelves must be counted before the doors open today.',
    'You help on a ward in Ndola, and the patient by the window needs 500 mg every six hours until the visitors come.',
  ])('never returns text with a legal claim, industry figure or contact detail: %s', async (context) => {
    const bad = { status: 'ok', ...setting, context };
    await expect(generateSetting(intake, provider(bad, bad).options)).rejects.toThrow();
  });
});

describe('day generation', () => {
  const input = { setting, seniority: 'doing' as const, day: 1, earlier: [] };

  it('takes the outcome, KPI and feedback from Levav’s frame, not the reply', async () => {
    const ai = provider({ ...day, outcome: 'sound', feedback: 'invented by the model' }, passes);
    const { content } = await generateDay(input, ai.options);
    const frame = FRAMES[0]!;
    expect(content.kpi).toBe(frame.kpi);
    expect(content.writtenBy).toEqual({ model: 'kimi-k3', promptVersion: PROMPT_VERSION });
    for (const o of OUTCOMES) {
      expect(content.options.find((x) => x.outcome === o)).toMatchObject({ text: day[o], feedback: frame.feedback[o] });
    }
    expect(JSON.stringify(content)).not.toContain('invented by the model');
  });

  it('gives earlier choices to the writer so the story continues', async () => {
    const ai = provider(day, passes);
    await generateDay({ ...input, day: 2, earlier: [{ day: 1, stimulus: day.stimulus, chosen: day.unsound }] }, ai.options);
    expect(ai.requests[0]!.messages[1]!.content).toContain(day.unsound);
  });

  it('refuses a sender who is not in the workplace, and a response whose length gives it away', async () => {
    const stranger = { ...day, from: 'Nobody' };
    await expect(generateDay(input, provider(stranger, stranger).options)).rejects.toThrow();
    const lopsided = { ...day, unsound: 'Change the sheet now.' };
    await expect(generateDay(input, provider(lopsided, lopsided).options)).rejects.toThrow();
  });
});

describe('the best response cannot be spotted by its length', () => {
  it('is refused when the best generated response is clearly the longest', async () => {
    const wordy = { ...day, sound: `${day.sound.slice(0, -1)}, and then ask everyone who touched them today.` };
    await expect(generateDay({ setting, seniority: 'doing', day: 1, earlier: [] }, provider(wordy, wordy).options)).rejects.toThrow();
  });

  it('is refused when a weaker response names its own flaw', async () => {
    const telling = { ...day, partial: 'Tell Bwalya that four pieces are missing, without checking the count again first.' };
    await expect(generateDay({ setting, seniority: 'doing', day: 1, earlier: [] }, provider(telling, telling).options)).rejects.toThrow();
  });

  it('lets the best response use the same words freely', async () => {
    const fine = { ...day, sound: 'Agree with Natasha that no batch leaves without checking it, then trace the four unexplained pieces.' };
    await expect(generateDay({ setting, seniority: 'doing', day: 1, earlier: [] }, provider(fine, passes).options)).resolves.toBeTruthy();
  });

  it('holds across the ready-made weeks', () => {
    const events = Object.values(PACKS).flatMap((pack) => pack.events);
    const longest = events.filter((e) => {
      const best = Math.max(...e.options.filter((o) => o.outcome === 'sound').map((o) => o.text.length));
      return best > Math.max(...e.options.filter((o) => o.outcome !== 'sound').map((o) => o.text.length));
    });
    // About one in three is what chance gives; half is the most we accept.
    expect(longest.length).toBeLessThanOrEqual(events.length / 2);
    for (const e of events) {
      const lengths = e.options.map((o) => o.text.length);
      expect(Math.max(...lengths) / Math.min(...lengths), e.id).toBeLessThan(1.7);
    }
  });
});

describe('the second reading of a day', () => {
  const input = { setting, seniority: 'doing' as const, day: 4, earlier: [] };

  it('refuses a day that could hurt someone, says why, and accepts the rewrite', async () => {
    const ai = provider(day, { ...passes, couldInjure: true, reason: 'Use a stock mistake.' }, day, passes);
    const out = await generateDay(input, ai.options);
    expect(out.rounds).toBe(2);
    expect(ai.requests).toHaveLength(4);
    expect(ai.requests[2]!.messages[1]!.content).toContain('could injure someone');
    expect(out.usage).toEqual({ promptTokens: 40, completionTokens: 20 });
  });

  it.each([
    ['a rule stated as fact', { ...passes, statesRule: true }],
    ['a response that does not match its behaviour', { ...passes, mismatched: ['partial'] }],
  ])('returns nothing when two drafts have %s, and costs every call', async (_name, verdict) => {
    await expect(generateDay(input, provider(day, verdict, day, verdict).options)).rejects.toMatchObject({
      name: 'AiInvalidOutputError', usage: { promptTokens: 40, completionTokens: 20 },
    });
  });

  it('returns nothing when the check itself cannot be read', async () => {
    await expect(generateDay(input, provider(day, { ok: true }, { ok: true }).options)).rejects.toMatchObject({ usage: { promptTokens: 30, completionTokens: 15 } });
  });

  it('starts no second round without the time to finish it', async () => {
    const ai = provider(day, { ...passes, couldInjure: true }, day, passes);
    await expect(generateDay(input, { ...ai.options, budgetMs: 20_000 })).rejects.toThrow();
    expect(ai.requests).toHaveLength(2);
  });

  it('gives the check the behaviours, so it can compare each response', async () => {
    const ai = provider(day, passes);
    await generateDay(input, ai.options);
    expect(ai.requests[1]!.messages[1]!.content).toContain(FRAMES[3]!.behaviours.partial);
  });
});

describe('position', () => {
  it('gives nobody to manage to someone who does the work themselves', async () => {
    const promoted = { status: 'ok', ...setting, people: setting.people.map((p) => ({ ...p, relationship: p.relationship === 'peer' ? 'direct_report' : p.relationship })) };
    await expect(generateSetting(intake, provider(promoted, promoted).options)).rejects.toThrow();
  });
});

describe('what the person receives', () => {
  it('arranges options without a hint in the id', () => {
    const out = arrangeOptions([{ text: 'a' }, { text: 'b' }, { text: 'c' }], (max) => max - 1);
    expect(out).toEqual([{ text: 'c', id: 'option_1' }, { text: 'b', id: 'option_2' }, { text: 'a', id: 'option_3' }]);
  });

  it('never includes an outcome, KPI, dimension or the feedback for other responses', () => {
    const content = dayFromPack(PACKS['stores.staff.v1'], 1);
    const chosen = content.options[0]!;
    const week: StoredWeek = {
      id: 'w', source: 'scripted', packId: 'stores.staff.v1', seniority: 'supervising',
      setting: settingFromPack(PACKS['stores.staff.v1'], 'Stores supervisor'),
      days: [{ day: 1, content, answer: chosen.id }],
    };
    const sent = JSON.stringify(weekView(week));
    expect(sent).not.toMatch(/outcome|kpi|dimension|rubric|writtenBy|unsound|relationship/);
    expect(sent).toContain(chosen.feedback);
    for (const other of content.options.slice(1)) expect(sent).not.toContain(other.feedback);
    expect(nextDay(week)).toBe(2);
  });

  it('can run every scripted pack for five days', () => {
    for (const pack of Object.values(PACKS)) for (let d = 1; d <= WEEK_DAYS; d += 1) expect(dayFromPack(pack, d).options.length).toBeGreaterThanOrEqual(3);
  });
});
