import { describe, expect, it } from 'vitest';
import { compose, detailsSchema, downloadAddress, employerDocument, figuresFrom } from './details.js';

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
  it('changes nothing when the advert is about other work, or says too little', () => {
    expect(compose(details({ found: false }), page, [])).toBeNull();
    expect(compose(details({ overview: 'A job.' }), page, [])).toBeNull();
  });
  it('reads figures written as words or with separators', () => {
    const known = figuresFrom('Five posts, 1,200 hectares, 08:00 hours');
    expect(['5 posts', '1200 hectares', '8 hours'].every(known)).toBe(true);
    expect(known('6 posts')).toBe(false);
  });
  it('offers one document from outside the advert’s own site, and never a guess', () => {
    const at = 'https://board.example/jobs/1'; const drive = 'https://drive.google.com/file/d/1f0w-JbgTSPsj1PnUR_XfhSC/view?usp=drive_link';
    expect(employerDocument(new Set([drive, 'https://board.example/terms.pdf', 'https://docs.google.com/forms/d/abc/viewform']), at)).toBe(drive);
    expect(employerDocument([drive, 'https://employer.example/jd.pdf'], at)).toBeNull();
    expect(employerDocument(['http://employer.example/jd.pdf'], at)).toBeNull();
    expect(employerDocument(undefined, at)).toBeNull();
    expect(downloadAddress(drive)).toBe('https://drive.google.com/uc?export=download&id=1f0w-JbgTSPsj1PnUR_XfhSC');
  });
});
