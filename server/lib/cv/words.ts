/** The few words the server writes on a CV or in an application email. words.test.ts holds them to the copy dictionary. */
export const WORDS = {
  'cv.section.summary': 'Profile',
  'cv.section.experience': 'Experience',
  'cv.section.education': 'Education and training',
  'cv.section.skills': 'Skills',
  'cv.section.languages': 'Languages',
  'cert.seen.cv': 'Certificate seen by Levav, not confirmed with the school',
  'cv.present': 'Present',
  'cv.references': 'References available on request',
  'cv.levavId': 'Levav ID',
  'id.card.checked': 'Checked by Levav',
  'id.card.checked.help': 'Levav has checked that this profile belongs to a real person. Skills, past jobs and qualifications are self-declared, except a certificate marked as seen.',
  'send.test.role': 'Test',
  'send.test.first': 'This is a test from the Levav admin desk. No employer received it.',
  'send.test.second': 'If you can read this and open the CV attached, sending works. Reply to this email to check that replies reach you.',
  'send.email.subject': 'Application for {role}: {name}',
  'send.email.from': '{name} via Levav',
  'send.email.attached': 'My CV is attached.',
  'send.email.footer': 'Levav sent this email for {name}, who chose this job and pressed send. Reply to this email to reach them directly.',
  'send.email.stop': 'If you do not want applications sent through Levav, tell us at {link} and we will stop.',
  'contact.office.owner': 'Levav Talent is a product of Créer Afrika.',
  'contact.office.address': 'First Floor, Sunshare Tower, Plot No. 15584/1, Katima Mulilo Road, Olympia, Lusaka, Zambia',
} as const;
export const word = (key: keyof typeof WORDS, values: Record<string, string> = {}): string =>
  WORDS[key].replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
