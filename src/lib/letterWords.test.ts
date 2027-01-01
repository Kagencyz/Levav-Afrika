import { describe, expect, it } from 'vitest';
import { sentences as onServer, studied as studiedOnServer } from '../../server/lib/cv/pdf';
import { asWork, inSentence, isAward, plainRole, sentences, studied, withArticle } from './letterWords';

describe('letter words', () => {
  it.each([
    ['Business Lecturer (2 positions)', 'Business Lecturer'], ['Driver x3', 'Driver'], ['Nurse - 4 posts', 'Nurse'], ['ICT Teacher (Ref: PRM018)', 'ICT Teacher'],
    ['Electrical Engineer (Intern)', 'Electrical Engineer (Intern)'], ['Clerk (2)', 'Clerk'], ['(2 positions)', '(2 positions)'], ['Grade 7 Teacher', 'Grade 7 Teacher'],
    ['Engineer - Linux 7', 'Engineer - Linux 7'], ['Agronomist (Post-Harvest)', 'Agronomist (Post-Harvest)'], ['Nurse (Reference Laboratory)', 'Nurse (Reference Laboratory)'], ['Teachers (two positions)', 'Teachers'],
  ])('%s becomes %s', (role, plain) => expect(plainRole(role)).toBe(plain));

  it.each([
    ['Oversaw the annual budget.', false, { kind: 'did', text: 'oversaw the annual budget' }], ['Manage the stores', true, { kind: 'did', text: 'manage the stores' }],
    ['Successfully managed a team of 12', false, { kind: 'did', text: 'successfully managed a team of 12' }], ['Trained four apprentices', false, { kind: 'did', text: 'trained four apprentices' }],
    ['Coordinate all stakeholders', true, { kind: 'did', text: 'coordinate all stakeholders' }], ['Responsible for stock control', true, { kind: 'responsible', text: 'stock control' }], ['Responsible for Zambia Revenue Authority returns', true, { kind: 'responsible', text: 'Zambia Revenue Authority returns' }],
    ['Managing the front desk', true, { kind: 'includes', text: 'managing the front desk' }], ['Carried out checks', false, null],
  ])('certain: %s', (line, current, work) => expect(asWork(line as string, current as boolean)).toEqual(work));

  it.each(['Stock control and ordering', 'Report writing', 'Market research', 'Registered Nurse in ICU', 'Fixed assets management', 'Oversees daily operations', 'Care of patients', 'Microsoft Office support', 'Trained nurse',
    'Strategic advice and direction.', 'I lead a team of six', 'HR support for 40 staff', 'Support for 40 staff', 'Design work', 'Skilled in welding', 'Advanced the', ''])('quoted as it stands: %s', (line) => {
    expect([asWork(line, true), asWork(line, false)]).toEqual([null, null]);
  });
  it('never turns a duty of a finished job into the present', () => expect(asWork('Manage the stores', false)).toBeNull());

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
    for (const whole of ['Worked at the U.S. Embassy', 'Took a B.Sc. Nursing class', 'Opened at 8 a.m. Monday to Friday']) { expect(sentences(whole)).toEqual([whole]); expect(onServer(whole)).toEqual([whole]); }
  });
  it('names a field of study once', () => {
    for (const say of [studied, studiedOnServer]) expect([say('Bachelor of Business, With Honors', 'Business'), say('Diploma', 'Purchasing'), say('BSc', null), say('Diploma in Hospitality', 'IT')]).toEqual(['Bachelor of Business, With Honors', 'Diploma, Purchasing', 'BSc', 'Diploma in Hospitality, IT']);
  });
  it('uses the right article, only for things a person holds one of', () => {
    expect(['Diploma', 'Advanced Diploma', 'MSc in Finance', 'Master of Arts', 'Honours Degree', 'University Certificate', 'LLB', 'BSc', 'BA', 'MBA', 'Undergraduate Diploma'].map(withArticle))
      .toEqual(['a Diploma', 'an Advanced Diploma', 'an MSc in Finance', 'a Master of Arts', 'an Honours Degree', 'a University Certificate', 'an LLB', 'a BSc', 'a BA', 'an MBA', 'an Undergraduate Diploma']);
    expect([isAward('Craft Certificate'), isAward('GCE O Levels'), isAward('School certificates')]).toEqual([true, false, false]);
  });
});
