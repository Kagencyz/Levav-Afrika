import { expect, it } from 'vitest';
import { enZM } from '../../../src/copy/locales/en-ZM';
import { WORDS } from './words.js';

it('uses the approved copy', () => {
  for (const [key, text] of Object.entries(WORDS)) expect(enZM[key as keyof typeof enZM], key).toBe(text);
});
