import { describe, expect, it } from 'vitest';
import { letterBody } from './letterBody';
import { letterBody as onServer } from '../../server/lib/cv/pdf';

const who = { name: 'Mutinta Phiri', headline: null, location: 'Kitwe', phone: '0977 000 111', email: 'm@example.com', checked: false };
describe('the letter on paper', () => {
  it.each([
    ['the drafted head goes', 'Mutinta Phiri\nKitwe\n0977 000 111\nm@example.com\n\n1 January 2027\n\nDear team,', ['1 January 2027', 'Dear team,']],
    ['an address the member added stays', 'Mutinta Phiri\nPlot 4, Kitwe\n\nDear team,', ['Mutinta Phiri\nPlot 4, Kitwe', 'Dear team,']],
    ['a letter with no head is untouched', 'Dear team,\n\nI count stock.', ['Dear team,', 'I count stock.']],
    ['a name alone is never dropped to nothing', 'Mutinta Phiri', ['Mutinta Phiri']],
  ])('%s', (_what, text, parts) => {
    expect(letterBody(text, who)).toEqual(parts);
    expect(onServer(text, who)).toEqual(parts);
  });
});
