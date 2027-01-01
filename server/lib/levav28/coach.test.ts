import { describe, expect, it, vi } from 'vitest';
import type { AiConfig } from '../ai/kimi.js';
import { FRAMES } from './frames.js';
import { PACKS } from './packs.js';
import { askCoach, coachReplySchema, judges, keepable, type CoachMaterial } from './coach.js';

const config: AiConfig = { enabled: true, provider: 'anthropic', apiKey: 'x', baseUrl: 'https://ai.test/v1', model: 'claude-sonnet-5-6' };
const material: CoachMaterial = {
  setting: { roleTitle: 'Tailor', title: 'School uniform week', context: 'You sew at a small workshop in Chilenje.', people: [{ name: 'Bwalya', role: 'Workshop owner', relationship: 'superior' }] },
  position: 'They do this work themselves.', from: { name: 'Bwalya', role: 'Workshop owner' },
  stimulus: 'The sheet says forty shirts but you count thirty-six.', options: ['Count again', 'Tell Bwalya', 'Change the sheet'], chosen: 'Tell Bwalya',
  feedback: 'Raising it early was useful.', earlier: [], said: 'I did not want to waste time.',
};
const good = { kind: 'question', reply: 'Saving time matters, and telling her early helps.', question: 'What will Bwalya need from you before she can act?' };

function provider(...replies: unknown[]) {
  const sent: { system: string; messages: { content: string }[] }[] = [];
  const fetchImpl = (async (_url: string, init: { body: string }) => {
    sent.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(replies.shift()) }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 } }));
  }) as unknown as typeof fetch;
  return { sent, fetchImpl };
}

describe('the Levav 28 coach', () => {
  it('sends the conversation as material and never the rubric', async () => {
    const { sent, fetchImpl } = provider(good);
    expect((await askCoach(1, material, { config, fetchImpl })).reply).toEqual(good);
    expect(sent[0]!.messages[0]!.content).toContain('I did not want to waste time.');
    expect(sent[0]!.system).not.toContain('waste time');
    expect(JSON.stringify(sent)).not.toMatch(/unsound|"outcome"|"kpi"|"dimensions"/);
  });

  it.each([
    ['a score', { ...good, reply: 'That was a solid answer, 7 out of 10 from me.' }],
    ['a hiring prediction', { ...good, reply: 'Employers will hire people who answer this way.' }],
    ['a law', { ...good, reply: 'By law you must tell your supervisor about this.' }],
    ['the wrong kind of reply for this step', { kind: 'close', strong: 'x'.repeat(20), sharpen: 'x'.repeat(20), words: 'x'.repeat(20), next: 'x'.repeat(20) }],
  ])('refuses %s and asks once more', async (_what, bad) => {
    const { sent, fetchImpl } = provider(bad, good);
    expect((await askCoach(1, material, { config, fetchImpl })).reply).toEqual(good);
    expect(sent).toHaveLength(2);
  });

  it.each([
    'That was the correct choice.', 'You picked the best answer of the three.', 'The other two options were wrong.', 'That is an eight out of ten answer.', 'I would give that 80%, a solid B grade.',
    'An employer would be impressed by this answer.', 'Any manager would hire you for that.', 'Employers want people who answer like this.', 'You are not ready for promotion.', 'You were right to tell her at once.', 'You made the right call.', 'You chose well.', 'That was the better option.', 'Option two was a mistake.', 'That would impress an employer.', 'Your answer is strong, a clear A.', 'You would do well in an interview.', 'I would give that 8/10.',
  ])('refuses the verdict: %s', (reply) => { expect(coachReplySchema.safeParse({ ...good, reply }).success).toBe(false); });

  it.each([
    'There were 36 out of 40 shirts in the bag.', 'You counted 12 out of 15 boxes before lunch.', 'About 80% of the stock was there, and you said so.', 'Your employer needs the number by noon.',
    'The promotion ends on Friday, so stock matters.', 'You counted 8 out of 10 bags before lunch.', 'She needs the materials ready for the job tomorrow.', 'What would be the right answer for the customer?', 'The best option for her is an early call.', 'The delivery is due on 5/10 at noon.',
    'That is a fair reason, and it leaves one person waiting.', 'Bwalya made the decision to wait for the supplier.',
  ])('lets ordinary work talk through: %s', (reply) => { expect(coachReplySchema.safeParse({ ...good, reply }).success).toBe(true); });

  it('never trips over Levav’s own situations, which the coach has to be able to repeat', () => {
    const packs = Object.values(PACKS).flatMap((pack) => pack.events.flatMap((event) => [event.stimulus, ...event.options.map((option) => option.text)]));
    expect(packs.length).toBeGreaterThan(50);
    expect([...packs, ...FRAMES.map((frame) => frame.situation)].filter(judges)).toEqual([]);
  });

  it('points to help when the model declines to answer, and does not ask it again', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ content: [{ type: 'text', text: 'I cannot help with that.' }], stop_reason: 'refusal', usage: { input_tokens: 10, output_tokens: 5 } })));
    expect((await askCoach(1, material, { config, fetchImpl: fetchImpl as unknown as typeof fetch })).reply).toEqual({ kind: 'care' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('lets a teacher’s class be called by its grade', () => {
    expect(coachReplySchema.safeParse({ ...good, reply: 'The Grade 7 class would notice the change first.' }).success).toBe(true);
  });

  it('can stop for care at any step', async () => {
    for (const step of [1, 2, 3] as const) {
      const { fetchImpl } = provider({ kind: 'care' });
      expect((await askCoach(step, material, { config, fetchImpl })).reply).toEqual({ kind: 'care' });
    }
  });

  it('keeps no phone number, email or NRC number', () => {
    expect(keepable('Call me on 0977123456 or a@b.com, NRC 123456/78/1')).not.toMatch(/0977|a@b|123456/);
    expect(keepable('a@b.co '.repeat(114)).length).toBeLessThanOrEqual(1600);
  });
});
