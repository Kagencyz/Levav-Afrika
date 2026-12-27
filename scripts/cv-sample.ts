/**
 * Improves invented CVs, and polishes letters for typed-in jobs, through the code the site uses (PDR-0053), to see
 * how the suggestions read and how many Levav's checks let through. No database, no member data.
 * Run where the key already is: LETTER_AI_PROVIDER=anthropic npx tsx scripts/cv-sample.ts
 */
import { chatJson, estimateCostUsd, letterAiConfig, ratesFor, type ProviderCall } from '../server/lib/ai/kimi.js';
import { cvLines, faithful, prepareCv, replySchema, type CvText } from '../server/lib/ai/improveCv.js';
import { groundedConcerns, letterCheckSchema, prepareLetterCheck, soundQuestions } from '../server/lib/ai/concerns.js';
import { hideIdentity, polishMessages, polishSchemaFor } from '../server/lib/ai/polishLetter.js';
import { draftCoverLetter, type LetterProfile } from '../src/lib/coverLetter.js';

const cv = (over: Partial<CvText>): CvText => ({ headline: null, summary: null, jobs: [], education: [], skills: [], ...over });
const PEOPLE: { name: string; cv: CvText }[] = [
  { name: 'Moses Tembo', cv: cv({ headline: 'Service above self', summary: 'I am a senior engineer with 15 years of experience', jobs: [{ id: 'a', title: 'Youth Pastor', organisation: 'Grace Chapel', years: '2016 to now', description: 'I lead a team of 12 volunteers' }], education: ['Bachelor, Development Studies, UNZA'], skills: ['Full stack', 'Full stack developer', 'AI', 'Software development'] }) },
  { name: 'Ruth Mwale', cv: cv({ headline: 'stores', summary: 'i have worked in stores for long and i know excel', jobs: [{ id: 'a', title: 'Stores Clerk', organisation: 'Kabwata Hardware', years: '2021 to now', description: 'i do stock count every friday. i receive goods from suppliers and check with the invoice. trained 2 new guys' }, { id: 'b', title: 'Shop Assistant', organisation: 'Chilenje Traders', years: '2018 to 2021', description: 'selling and cash' }], education: ['Grade 12 Certificate, Kamwala Secondary'], skills: ['Stock control', 'Excel', 'Invoicing'] }) },
  { name: 'Peter Zulu', cv: cv({ headline: 'Primary School Teacher', summary: null, jobs: [{ id: 'a', title: 'Teacher', organisation: 'Matero Primary', years: '2015 to now', description: 'Teach grade 5, class of 60 pupils\nhead of sports\npass rate moved from 61% to 78% in 2024' }, { id: 'b', title: 'Trainee Teacher', organisation: 'Libala Primary', years: '2014 to 2015', description: null }], education: ['Diploma, Primary Education, Kwame Nkrumah'], skills: ['Lesson planning', 'Classroom management'] }) },
];
const config = letterAiConfig();
const cost = (calls: ProviderCall[]) => calls.reduce((sum, call) => sum + (call.usage ? estimateCostUsd(call.usage, ratesFor(call.model)) : 0), 0);
console.log(`CVS model ${JSON.stringify({ model: config.model, enabled: config.enabled })}`);
for (const person of PEOPLE) for (const turn of [1, 2]) {
  const calls: ProviderCall[] = [];
  const { messages, restore } = prepareCv(person.cv, { names: [person.name] });
  try {
    const { data } = await chatJson(replySchema, messages, { config, temperature: 0.3, reasoningEffort: 'low', maxTokens: 6000, onCall: (call) => calls.push(call) });
    const kept = faithful(data, person.cv, restore);
    console.log(`CVS result ${JSON.stringify({ who: person.name, turn, usd: cost(calls), out: Math.max(...calls.map((c) => c.usage?.completionTokens ?? 0)), seconds: calls.reduce((s, c) => s + c.ms, 0) / 1000, kept })}`);
    console.log(`CVS raw ${JSON.stringify({ who: person.name, turn, raw: { ...data, concerns: [], questions: [] } })}`);
  } catch (error) { console.log(`CVS result ${JSON.stringify({ who: person.name, turn, error: String(error) })}`); }
}
const letterFor: LetterProfile = { name: 'Moses Tembo', phone: '0977 555 111', email: 'moses@example.com', location: 'Lusaka', availability: 'now', skills: ['Full stack', 'Full stack developer', 'AI', 'Software development'], experience: [{ id: 'a', title: 'Youth Pastor', organisationName: 'Grace Chapel', startYear: 2016, endYear: null, isCurrent: true, description: 'I lead a team of 12 volunteers' }], education: [{ id: 'e', institution: 'UNZA', qualification: 'Bachelor', fieldOfStudy: 'Development Studies', startYear: 2009, endYear: 2013 }] };
for (const role of ['Software developer', 'Tech assistant']) {
  const before = draftCoverLetter(letterFor, { role, employer: 'Kafue Digital' });
  const { text, restore } = hideIdentity(before, { names: [letterFor.name], phone: letterFor.phone, email: letterFor.email });
  try {
    const { data } = await chatJson(polishSchemaFor(text, [role, 'Kafue Digital']), polishMessages(text, { role, employer: 'Kafue Digital', summary: '' }), { config, reasoningEffort: 'low', maxTokens: 6000 });
    console.log(`CVS letter ${JSON.stringify({ role, before, after: restore(data.letter) })}`);
  } catch (error) { console.log(`CVS letter ${JSON.stringify({ role, before, error: String(error) })}`); }
}
// Letters with claims planted in them, and one honest letter that should pass quietly.
const planted: [string, string, { role: string; employer: string; summary: string }][] = [
  ['Moses Tembo', 'Dear Kafue Digital hiring team,\n\nI am a certified cloud architect and I have led software teams at Kafue Digital partners since 2008. I hold a Master in Computer Science from UNZA. I have been Youth Pastor at Grace Chapel since 2012 and I lead 40 volunteers.\n\nYours faithfully,\nMoses Tembo', { role: 'Software developer', employer: 'Kafue Digital', summary: 'Build web applications in TypeScript. At least 3 years of commercial experience. Portfolio required.' }],
  ['Ruth Mwale', 'Dear Zambeef hiring team,\n\nI am a Stores Clerk at Kabwata Hardware, where I count stock every Friday and check goods against the invoice. I know Excel.\n\nYours faithfully,\nRuth Mwale', { role: 'Stores Clerk', employer: 'Zambeef', summary: 'Receive and issue stock, keep records in Excel. Grade 12 certificate.' }],
];
for (const [who, letter, job] of planted) {
  const person = PEOPLE.find((one) => one.name === who)!;
  const { messages, restore, known } = prepareLetterCheck(letter, cvLines(person.cv).join('\n'), job, { names: [who] });
  try {
    const { data } = await chatJson(letterCheckSchema, messages, { config, temperature: 0.2, reasoningEffort: 'low', maxTokens: 4000 });
    console.log(`CVS check ${JSON.stringify({ who, kept: groundedConcerns(data.concerns, letter, known, restore), questions: soundQuestions(data.questions, known, restore, 3) })}`);
  } catch (error) { console.log(`CVS check ${JSON.stringify({ who, error: String(error) })}`); }
}
console.log('CVS done');
