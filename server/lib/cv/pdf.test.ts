import { describe, expect, it } from 'vitest';
import { cvFileName, cvPdf, letterFileName, letterPdf } from './pdf.js';
import type { CvDetails } from './cvData.js';

const cv: CvDetails = {
  name: 'Mutinta Ng’andu', headline: 'Stores Clerk', location: 'Kitwe, Copperbelt', phone: '0977 000 111', email: 'm@example.com', summary: 'I keep stock records people can trust.',
  skills: ['Stock control', 'Excel'], languages: ['Bemba', 'English'], checked: true,
  experience: [{ title: 'Stores Clerk', organisationName: 'Kabwata Hardware', startYear: 2021, endYear: null, isCurrent: true, description: '- Counted stock every week\n- Trained two people' }],
  education: [{ institution: 'Evelyn Hone College', qualification: 'Diploma', fieldOfStudy: 'Purchasing', startYear: 2018, endYear: 2020 }],
};
const at = new Date('2026-12-27T08:00:00Z');

describe('the CV', () => {
  it('is a PDF, and the same details give the same bytes', async () => {
    const [one, two] = [await cvPdf(cv, at), await cvPdf(cv, at)];
    expect(one.subarray(0, 5).toString()).toBe('%PDF-');
    expect(one.equals(two)).toBe(true);
    expect(one.byteLength).toBeLessThan(120_000);
  });
  it('copes with an empty profile and a very long one', async () => {
    await cvPdf({ ...cv, headline: null, location: null, phone: null, summary: null, skills: [], languages: [], experience: [], education: [], checked: false }, at);
    const long = await cvPdf({ ...cv, experience: Array.from({ length: 25 }, () => ({ ...cv.experience[0]!, description: 'Did a great deal of careful work. '.repeat(30) })) }, at);
    expect(long.byteLength).toBeGreaterThan(20_000);
  });
  it('sets a letter on the same paper, the same bytes each time, whatever its length', async () => {
    const letter = 'Mutinta Ng’andu\n0977 000 111\n\nDear team,\n\nI count stock 📦 carefully.\n\nYours faithfully,\nMutinta Ng’andu';
    const [one, two] = [await letterPdf(letter, cv, at), await letterPdf(letter, cv, at)];
    expect(one.subarray(0, 5).toString()).toBe('%PDF-');
    expect(one.equals(two)).toBe(true);
    const pages = (pdf: Buffer) => pdf.toString('latin1').match(/\/Type \/Page\b/g)?.length;
    expect(pages(one)).toBe(1);
    expect(pages(await letterPdf('A full and careful sentence about work. '.repeat(100), cv, at))).toBeLessThanOrEqual(2);
    expect(letterFileName('Chanda Bwalya')).toBe('Chanda-Bwalya-Cover-letter.pdf');
  });
  it('names the file safely', () => {
    expect(cvFileName('Chanda "X"\r\nBwalya/é')).toBe('Chanda-X-Bwalya-e-CV.pdf');
    expect(cvFileName('Łukasz Müller')).toBe('Lukasz-Muller-CV.pdf');
    expect(cvFileName('李')).toBe('Levav-CV.pdf');
  });
});
