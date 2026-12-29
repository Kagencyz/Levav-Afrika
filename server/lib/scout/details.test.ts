import { describe, expect, it } from 'vitest';
import { carrierNames, compose, documentIsAbout, detailsSchema, downloadAddress, employerDocument, figuresFrom, isRemark } from './details.js';

const page = 'Customer Success Agent. Salary K5,000. Applicants need a diploma and three (3) years of experience. Help up to 40 customers daily by phone. Contract of 2 years. Apply by 30 December 2026 on GoZambiaJobs.';
const details = (over: object) => detailsSchema.parse({ found: true, overview: 'The agent helps customers in Lusaka and brings new people to the service. It reports to the sales manager.', duties: [], requirements: [], offered: [], howToApply: [], ...over });

describe('full job details (PDR-0065)', () => {
  it('keeps every point the advert supports, under plain headings', () => {
    const full = compose(details({ duties: ['Help up to 40 customers a day', '- Call people back'], requirements: ['A diploma', '3 years of experience', 'A diploma'], offered: ['A 2-year contract'], howToApply: ['Apply by 30 December 2026'] }), page, [])!;
    expect(full.description).toContain('What you will do:\n- Help up to 40 customers a day\n- Call people back');
    expect(full.description).toContain('What is offered:\n- A 2-year contract');
    expect(full.description).toContain('How to apply:\n- Apply by 30 December 2026');
    expect(full.requirements).toBe('- A diploma\n- 3 years of experience');
    expect(full.dropped).toBe(0);
  });
  it('drops invented figures, pay, contact placeholders, links and where the advert was found', () => {
    const full = compose(details({ duties: ['Help 60 customers a day', 'Answer the phone'], requirements: ['5 years of experience'], offered: ['K5,000 a month'], howToApply: ['Write to [email removed]', 'Apply on Go Zambia Jobs', 'See www.example.com'] }), page, ['Go Zambia Jobs', 'gozambiajobs'])!;
    expect(full.description).toMatch(/What you will do:\n- Answer the phone$/);
    expect(full.requirements).toBeNull();
    expect(full.dropped).toBe(6);
  });
  const kept = (section: 'duties' | 'requirements' | 'offered' | 'howToApply', line: string, advert: string, carriers: string[] = []) => {
    const full = compose(details({ [section]: [line] }), advert, carriers)!;
    return `${full.description}\n${full.requirements ?? ''}`.includes(line);
  };
  it('keeps real lines from Zambian adverts', () => {
    for (const line of ['Teach K-12 and K12 classes', 'Teach Form 5 pupils', 'Drive a K2 truck', 'Manage a budget of USD 2 million', 'Look after a loan book of K5 million', 'Bank K50,000 in cash each day', 'Collect school fees and issue receipts', 'Process salaries for 300 staff', 'Drive staff to field sites across Zambia', 'Manage our LinkedIn page', 'Pay suppliers on time', 'Load vehicles of 3,500 kg gross weight', 'Visit building sites'])
      expect(kept('duties', line, line), line).toBe(true);
    for (const line of ['A valid Zambian driving licence, Class C1', 'NQF level 6', 'Zambian nationality', 'Free 08:00-17:00', '2 (two) referees', 'Knowledge of deposit and payment systems', 'Experience in billing medical fees', 'Earned a diploma after 2015'])
      expect(kept('requirements', line, line), line).toBe(true);
    for (const line of ['Medical fees covered by the employer', 'Training fees paid by the company']) expect(kept('offered', line, line), line).toBe(true);
    expect(kept('offered', '30 days of notice', 'Thirty days notice')).toBe(true);
    expect(kept('howToApply', 'Apply before Friday with a CV', 'Apply before Friday')).toBe(true);
  });
  it('drops contact details, requests for money, pay and invented numbers in words', () => {
    for (const line of ['Send your CV to hr (at) evil-jobs.com', 'Register at evil-jobs.com/apply', 'Call 0977/123/456', 'Call 0977 123 456', 'Write to hr@evil.com', 'Send the 200 registration fee by mobile money first', 'Pay a deposit to confirm your place', 'Buy the application form for ZMW 200', 'A fee of 200 is needed before the interview'])
      expect(kept('howToApply', line, line), line).toBe(false);
    for (const line of ['A salary of 5,000 a month', 'Kwacha 5,000 a month', 'K5,000 per month', 'Gross pay ZMW 7,500', '5,000 per month', 'Pays 5000 per month']) expect(kept('offered', line, line), line).toBe(false);
    for (const line of ['Send the 200 registration fee by mobile money first', 'A salary of 5,000 a month']) expect(kept('duties', line, line), line).toBe(false);
    expect(kept('requirements', 'At least seven years of experience', 'Experience is needed')).toBe(false);
    expect(kept('duties', 'Lead sixty-five staff', 'Lead sixty staff')).toBe(false);
  });
  it('hides a job board by its whole name and address, never by an everyday word', () => {
    expect(carrierNames('Go Zambia Jobs', 'https://gozambiajobs.com/jobs/1', 'Acme', true)).toEqual(['gozambiajobscom', 'gozambiajobs']);
    expect(carrierNames('United Nations in Zambia', 'https://zambia.un.org/en/jobs/1', 'UNDP', false)).not.toContain('zambia');
    for (const url of ['https://apply.workable.com/x/j/1', 'https://careers.acme.com/1', 'https://sites.google.com/x', 'https://www.linkedin.com/jobs/1', 'https://recruitment.gov.zm/1'])
      expect(carrierNames('LinkedIn', url, 'Acme', true).some((name) => ['apply', 'careers', 'sites', 'linkedin', 'recruitment'].includes(name)), url).toBe(false);
  });
  it('changes nothing when the advert is about other work, or says too little', () => {
    expect(compose(details({ found: false }), page, [])).toBeNull();
    expect(compose(details({ overview: 'A job.' }), page, [])).toBeNull();
  });
  it('reads figures written as words or with separators', () => {
    const known = figuresFrom('Five posts, 1,200 hectares, 08:00 hours');
    expect(['5 posts', '1200 hectares', '8 hours'].every(known)).toBe(true);
    expect(known('6 posts')).toBe(false);
  });
  it('drops remarks on what the advert leaves out, and keeps real facts that sound like them', () => {
    for (const line of ['The advert gives no further detail about the employer, the purpose of the role, or who it reports to.', 'The advert does not state how long the appointment lasts.', 'No deadline is stated in the advert', 'No deadline or subject line is stated in the advert', 'A salary figure is stated in the advert.', 'Apply as directed in the advert; no documents, subject line or deadline are specified', 'Detailed job descriptions exist but are not included in the advert text.'])
      expect(isRemark(line), line).toBe(true);
    for (const line of ['No accommodation is provided', 'Transport is not provided', 'Level Field Consulting is advertising for a Workshop Manager.', 'Write the title as stated in the advert', 'Two years of experience in advertising', 'Salary increases are stated in the contract', 'This post has been advertised again.', 'Submit a CV through the application link given in the advert'])
      expect(isRemark(line), line).toBe(false);
  });
  it('offers one document from outside the advert’s own site, and never a guess', () => {
    const at = 'https://board.example/jobs/1'; const drive = 'https://drive.google.com/file/d/1f0w-JbgTSPsj1PnUR_XfhSC/view?usp=drive_link';
    expect(employerDocument(new Set([drive, 'https://board.example/terms.pdf', 'https://docs.google.com/forms/d/abc/viewform']), at)).toBe(drive);
    expect(employerDocument([drive, 'https://employer.example/jd.pdf'], at)).toBeNull();
    expect(employerDocument(['http://employer.example/jd.pdf'], at)).toBeNull();
    expect(employerDocument(undefined, at)).toBeNull();
    expect(employerDocument(['https://files.board.example/ad.pdf'], at)).toBeNull();
    expect(employerDocument(['https://storage.example/gozambiajobs/ad.pdf'], at, ['gozambiajobs'])).toBeNull();
    expect(documentIsAbout('KITWE BUILDERS LTD\nVacancy: Site  Clerk', 'Site clerk', 'Kitwe Builders Limited')).toBe(true);
    expect(documentIsAbout('Free CV template', 'Site clerk', 'Kitwe Builders Limited')).toBe(false);
    expect(documentIsAbout('Site clerk wanted', 'Site clerk', 'Zambia Limited')).toBe(false);
    expect(downloadAddress(drive)).toBe('https://drive.google.com/uc?export=download&id=1f0w-JbgTSPsj1PnUR_XfhSC');
  });
});
