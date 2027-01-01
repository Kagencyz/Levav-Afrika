import { describe, expect, it } from 'vitest';
import { draftCoverLetter, hasOwnGreetingOrEnding, joinList, mainLetterStart, matchedSkills, type LetterProfile } from './coverLetter';

const profile: LetterProfile = {
  name: 'Mwila Banda',
  phone: '+260 977 555111',
  email: 'mwila@example.com',
  location: 'Solwezi, North-Western',
  skills: ['Industrial wiring', 'PLC', 'Fault finding', 'Solar installation'],
  availability: 'now',
  experience: [
    { id: 'a', title: 'Apprentice', organisationName: 'Copperbelt Electrics', startYear: 2014, endYear: 2017, isCurrent: false, description: null },
    { id: 'b', title: 'Electrician', organisationName: 'Kansanshi contractor', startYear: 2018, endYear: null, isCurrent: true, description: '- Cut unplanned downtime on two crushers\n- Trained four apprentices' },
  ],
  education: [{ id: 'e', institution: 'Northern Technical College', qualification: 'Craft Certificate', fieldOfStudy: 'Electrical Engineering', startYear: 2012, endYear: 2013 }],
};

const job = { role: 'Maintenance Electrician', employer: 'Lumwana Mining', skills: ['plc', 'Fault Finding', 'Welding'] };

describe('cover letter draft', () => {
  it('matches skills exactly, case-insensitively, in the profile spelling', () => {
    expect(matchedSkills(profile.skills, job.skills)).toEqual(['PLC', 'Fault finding']);
    expect(matchedSkills(profile.skills, [])).toEqual([]);
  });

  it('joins lists in plain English', () => {
    expect(joinList(['A'])).toBe('A');
    expect(joinList(['A', 'B'])).toBe('A and B');
    expect(joinList(['A', 'B', 'C'])).toBe('A, B and C');
  });

  it('never calls a job current unless the profile does', () => {
    const letter = draftCoverLetter({ ...profile, experience: [{ ...profile.experience[1]!, isCurrent: false, endYear: null }] }, job);
    expect(letter).not.toContain('currently');
    expect(letter).toContain('I have worked as Electrician at Kansanshi contractor, starting in 2018.');
    expect(letter).toContain('My skills include PLC and fault finding, which your advert asks for.');
  });

  it('uses the current job, its first achievement, matched skills and availability', () => {
    const letter = draftCoverLetter(profile, job, new Date('2026-12-09T10:00:00Z'));
    expect(letter).toContain('Dear Lumwana Mining hiring team,');
    expect(letter).toContain('I am writing to apply for the Maintenance Electrician role at Lumwana Mining.');
    expect(letter).toContain('I currently work as Electrician at Kansanshi contractor, where I have been since 2018.');
    expect(letter).toContain('One example of my work there: Cut unplanned downtime on two crushers.');
    expect(letter).toContain('My skills include PLC and fault finding, which your advert asks for.');
    expect(letter).toContain('I hold a Craft Certificate, Electrical Engineering from Northern Technical College.');
    expect(letter).toContain('I am available to start immediately.');
    expect(letter).toContain('+260 977 555111');
    expect(letter.trim().endsWith('Yours faithfully,\nMwila Banda')).toBe(true);
  });

  it('never claims a skill the person does not list', () => {
    const letter = draftCoverLetter(profile, job);
    expect(letter).not.toContain('Welding');
  });

  it('leaves out what the profile does not have, instead of inventing it', () => {
    const bare: LetterProfile = { name: 'Chanda', skills: [], experience: [], education: [] };
    const letter = draftCoverLetter(bare, { role: 'Clerk', employer: 'Zambeef' });
    expect(letter).not.toMatch(/currently work|qualifications|I hold|skills include|reach me|available/i);
    expect(letter).toContain('I am writing to apply for the Clerk role at Zambeef.');
  });

  it('falls back to the profile skills when the job lists none that match', () => {
    const letter = draftCoverLetter(profile, { role: 'Technician', employer: 'ZESCO', skills: ['Accounting'] });
    expect(letter).toContain('My skills include industrial wiring, PLC, fault finding and solar installation.');
  });

  describe('what comes first', () => {
    const pastor = { id: 'p', title: 'Lead Pastor', organisationName: 'Grace Church', startYear: 2015, endYear: null, isCurrent: true, description: 'I lead a team of 20 prayer warriors' };
    const builder = { id: 'b', title: 'Software Developer', organisationName: 'Kabwata Systems', startYear: 2016, endYear: 2020, isCurrent: false, description: 'Kept the office tidy\nBuilt a payments app for two shops' };
    const person = { ...profile, skills: ['Full stack', 'Full stack Developer', 'AI', 'Software development'] };
    const dev = { role: 'Software developer', employer: 'Lusaka Tech' };

    it('leads with the skills when no past work fits, and leaves out an unrelated example', () => {
      const letter = draftCoverLetter({ ...person, experience: [pastor] }, dev);
      expect(letter.indexOf('My skills include full stack developer, AI and software development.')).toBeGreaterThan(0);
      expect(letter.indexOf('My skills include')).toBeLessThan(letter.indexOf('Lead Pastor'));
      expect(letter).not.toContain('prayer warriors');
    });
    it('chooses the job and the example that fit, even when they are not the latest', () => {
      const letter = draftCoverLetter({ ...person, experience: [pastor, builder] }, { ...dev, skills: ['Payments'] });
      expect(letter).toContain('I worked as Software Developer at Kabwata Systems from 2016 to 2020. There I built a payments app for two shops.');
      expect(letter).not.toContain('Most recently');
      expect(letter).not.toContain('Pastor');
    });
  });

  it('fits a main letter to a job and adds only skills it does not mention', () => {
    const main = 'I keep mines running, and PLC work is what I do best.\n\nI train apprentices as I go.';
    const text = draftCoverLetter({ ...profile, mainLetter: main }, job);
    expect(text).toContain('apply for the Maintenance Electrician role at Lumwana Mining');
    expect(text).toContain(main);
    expect(text).toContain('My skills include fault finding, which your advert asks for.');
    expect(text).not.toContain('Kansanshi contractor');
    expect(text.match(/Dear /g)).toHaveLength(1);
  });

  it('sends every word of the main letter, whatever it looks like', () => {
    for (const mainLetter of ['Dear Sir I have wired mines for ten years,\nand I lead a crew of six.', 'I build houses.\nThank you\nI also train six apprentices every year', 'I build.\nRegards,\nMwila\n\nI hold a valid heavy vehicle licence']) {
      expect(draftCoverLetter({ ...profile, mainLetter }, job)).toContain(mainLetter);
    }
  });

  it('notices a greeting or an ending, so the page can say that Levav adds them', () => {
    for (const text of ['Dear Sir,\nI build houses.', 'To whom it may concern\nI build.', 'I build houses.\n\nYours faithfully,\nMwila', 'I build.\nKind regards']) expect(hasOwnGreetingOrEnding(text)).toBe(true);
    expect(hasOwnGreetingOrEnding(profile.experience[1]!.description!)).toBe(false);
    expect(hasOwnGreetingOrEnding('I build houses and I regard safety highly.')).toBe(false);
    expect(hasOwnGreetingOrEnding('')).toBe(false);
  });

  it('gives up its added sentence before going over the limit', () => {
    const skills = Array.from({ length: 5 }, (_, i) => `${'skill '.repeat(28)}${i}`);
    const text = draftCoverLetter({ ...profile, skills, mainLetter: 'a'.repeat(3000) }, { ...job, skills });
    expect(text.length).toBeLessThanOrEqual(4000);
    expect(text).toContain('a'.repeat(3000));
    expect(text).not.toContain('which your advert asks for');
  });

  it('starts from the profile and names no employer applied to', () => {
    const start = mainLetterStart(profile);
    expect(start).toContain('Kansanshi contractor');
    expect(start).not.toContain('Dear');
    expect(start).not.toContain('apply for');
  });

  describe('reads like a person wrote it', () => {
    const owner: LetterProfile = {
      name: 'Chileshe Mumba', email: 'c@example.com', skills: ['Project management', 'Country Coordination', 'Microsoft Excel'],
      experience: [
        { id: '1', title: 'Country Coordinator', organisationName: 'Health Partners', startYear: 2023, endYear: null, isCurrent: true, description: 'Provide support within the country. Coordinate all stakeholders countrywide and oversee all training programs. Send monthly reports.' },
        { id: '2', title: 'Director Administration', organisationName: 'Life Church', startYear: 2020, endYear: 2020, isCurrent: false, description: 'Oversaw the annual budget. Managed church business dealings and communications. Oversaw facilities.' },
      ],
      education: [{ id: 'e', institution: 'Greenwich University', qualification: 'Bachelor of Business, With Honours', fieldOfStudy: 'Business', startYear: 2005, endYear: 2017 }],
    };
    const lecturer = { role: 'Business Lecturer (2 positions)', employer: 'Jasper College', skills: ['Lecturing', 'Business studies', 'Communication'] };
    const at = new Date('2027-01-01T10:00:00Z');

    it('drops what belongs to the advert, chooses recent work that fits, and never says "from 2020 to 2020"', () => {
      const letter = draftCoverLetter(owner, lecturer, at);
      expect(letter).toContain('I am writing to apply for the Business Lecturer role at Jasper College.');
      expect(letter).toContain('There I coordinate all stakeholders countrywide and oversee all training programs.');
      expect(letter).toContain('I have also worked as Director Administration at Life Church.');
      expect(letter).toContain('My skills include project management, country coordination and Microsoft Excel. I hold a Bachelor of Business, With Honours from Greenwich University.');
      expect(letter).not.toMatch(/2 positions|2020 to 2020|One example/);
      expect(draftCoverLetter({ ...owner, experience: [owner.experience[1]!] }, lecturer, at)).toContain('I worked as Director Administration at Life Church in 2020. One example of my work there: Managed church business dealings and communications.');
    });
    it('does not say someone holds what they are still studying for', () => {
      const letter = draftCoverLetter({ ...owner, education: [{ ...owner.education[0]!, endYear: 2028 }] }, lecturer, at);
      expect(letter).toContain('I am studying for a Bachelor of Business, With Honours at Greenwich University.');
      expect(letter).not.toContain('I hold');
      expect(draftCoverLetter({ ...owner, education: [{ ...owner.education[0]!, endYear: 2027 }] }, lecturer, at)).toContain('My qualifications include Bachelor of Business');
    });
  });
});
