import { describe, expect, it } from 'vitest';
import { employerForbidsAi, hideIdentity, inventedDetails, lostTokens } from './polishLetter.js';

const letter = 'Mwila Banda\n+260 977 555111\nmwila@example.com\n\nDear Yalelo hiring team,\n\nI have worked as Electrician at Kansanshi since 2018.\n\nYours faithfully,\nMwila Banda';

describe('letter polish', () => {
  it('sends no name, phone or email, and puts them back exactly', () => {
    const { text, restore } = hideIdentity(letter, { name: 'Mwila Banda', phone: '+260 977 555111', email: 'mwila@example.com' });
    expect(text).not.toMatch(/Mwila|555111|example\.com/);
    expect(restore(text)).toBe(letter);
  });
  it('catches a number or a name the member never gave', () => {
    expect(inventedDetails('I have worked at Kansanshi since 2018.', letter)).toEqual([]);
    expect(inventedDetails('At Kansanshi I led 12 people and trained with Siemens.', letter)).toEqual(['12', 'Siemens']);
  });
  it('notices a lost signature', () => {
    expect(lostTokens('Dear team', 'Dear team [NAME]')).toBe(true);
    expect(lostTokens('Dear team [NAME]', 'Dear team [NAME]')).toBe(false);
  });
  it('knows when an employer forbids AI, and does not refuse because a job is about AI', () => {
    expect(employerForbidsAi('KoBold does not allow generative AI to be used for any part of it')).toBe(true);
    expect(employerForbidsAi('The use of generative AI to draft your responses is strictly prohibited.')).toBe(true);
    expect(employerForbidsAi('You will build AI models for mineral exploration. Smoking is not permitted on site.')).toBe(false);
  });
});
