import { describe, expect, it } from 'vitest';
import { sentences as onServer, studied as studiedOnServer } from '../../server/lib/cv/pdf';
import { asWork, inSentence, isAward, plainRole, sentences, studied, withArticle } from './letterWords';

describe('letter words', () => {
  it.each([
    ['Business Lecturer (2 positions)', 'Business Lecturer'], ['Driver x3', 'Driver'], ['Nurse - 4 posts', 'Nurse'], ['ICT Teacher (Ref: PRM018)', 'ICT Teacher'],
    ['Electrical Engineer (Intern)', 'Electrical Engineer (Intern)'], ['Clerk (2)', 'Clerk'], ['(2 positions)', '(2 positions)'], ['Grade 7 Teacher', 'Grade 7 Teacher'],
  ])('%s becomes %s', (role, plain) => expect(plainRole(role)).toBe(plain));

  it.each([
    ['Oversaw the annual budget.', false, { kind: 'did', text: 'oversaw the annual budget' }],
    ['Manage the stores', true, { kind: 'did', text: 'manage the stores' }],
    ['Manage the stores', false, null],
    ['Strategic advice and direction.', true, { kind: 'includes', text: 'strategic advice and direction' }],
    ['Skilled in welding', true, { kind: 'includes', text: 'skilled in welding' }],
    ['I lead a team of six', true, null],
    ['HR support for 40 staff', true, { kind: 'includes', text: 'HR support for 40 staff' }],
  ])('%s (current: %s)', (line, current, work) => expect(asWork(line as string, current as boolean)).toEqual(work));

  it('lowers only skills made of ordinary words', () => {
    expect(['Stock Control', 'Microsoft Excel', 'PLC', 'Sage 300', 'Report writing'].map(inSentence)).toEqual(['stock control', 'Microsoft Excel', 'PLC', 'Sage 300', 'report writing']);
  });
  it('splits sentences and leaves abbreviations and amounts alone', () => {
    expect(sentences('Ran a K2.5 million budget. Trained staff.\nSold cars')).toEqual(['Ran a K2.5 million budget.', 'Trained staff.', 'Sold cars']);
  });
  it.each(['Ran a K2.5 million budget. Trained staff.\nSold cars', 'Worked for Dr. Banda at St. Mary School. Led a team!  Cut waste', 'One line only', 'Used Excel, Sage etc. Kept books', ''])('the screen and the PDF split alike: %s', (text) => {
    expect(onServer(text)).toEqual(sentences(text));
  });
  it('keeps titles and short forms whole', () => {
    expect(sentences('Worked for Dr. Banda at St. Mary School. Led a team.')).toEqual(['Worked for Dr. Banda at St. Mary School.', 'Led a team.']);
  });
  it('names a field of study once', () => {
    for (const say of [studied, studiedOnServer]) expect([say('Bachelor of Business, With Honors', 'Business'), say('Diploma', 'Purchasing'), say('BSc', null)]).toEqual(['Bachelor of Business, With Honors', 'Diploma, Purchasing', 'BSc']);
  });
  it('uses the right article, only for things a person holds one of', () => {
    expect(['Diploma', 'Advanced Diploma', 'MSc in Finance', 'Master of Arts', 'Honours Degree', 'University Certificate', 'LLB', 'BSc'].map(withArticle))
      .toEqual(['a Diploma', 'an Advanced Diploma', 'an MSc in Finance', 'a Master of Arts', 'a Honours Degree', 'a University Certificate', 'an LLB', 'a BSc']);
    expect([isAward('Craft Certificate'), isAward('GCE O Levels'), isAward('School certificates')]).toEqual([true, false, false]);
  });
});
