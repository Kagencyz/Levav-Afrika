/**
 * Polishes real drafts for invented people through the same code the site uses (PDR-0046, PDR-0047), to see
 * how often Claude's wording passes Levav's checks and how it reads. No database, no member data.
 * Run where the key already is: LETTER_AI_PROVIDER=anthropic npx tsx scripts/letters-sample.ts
 */
import { chatJson, estimateCostUsd, letterAiConfig, ratesFor, type ProviderCall } from '../server/lib/ai/kimi.js';
import { hideIdentity, polishMessages, polishSchemaFor } from '../server/lib/ai/polishLetter.js';
import { draftCoverLetter, type LetterProfile } from '../src/lib/coverLetter.js';

const base = { location: 'Lusaka', availability: 'now' as const, education: [], experience: [] };
const job = (role: string, employer: string, summary: string, skills: string[]) => ({ role, employer, summary, skills });
const PEOPLE: Array<{ profile: LetterProfile; job: ReturnType<typeof job>; extra?: string }> = [
  { profile: { ...base, name: 'Mutinta Hamoonga', phone: '+260 977 555111', email: 'mutinta.h@example.com', skills: ['Reconciliations', 'Payroll', 'Excel'], experience: [{ id: 'a', title: 'Accounts Assistant', organisationName: 'Kabwata Traders', startYear: 2020, endYear: null, isCurrent: true, description: '- Prepared payroll for 45 staff every month' }], education: [{ id: 'e', institution: 'Evelyn Hone College', qualification: 'Diploma', fieldOfStudy: 'Accountancy', startYear: 2016, endYear: 2019 }] }, job: job('Accountant', 'Yalelo', 'Month-end reporting, reconciliations and payroll for a fish farming business.', ['Reconciliations', 'Payroll']) },
  { profile: { ...base, name: "Ng'andu Phiri", phone: '0966123456', email: 'ngandu@example.com', skills: ['Stock control', 'Forklift', 'Team supervision'], experience: [{ id: 'a', title: 'Storeman', organisationName: 'Matero Hardware', startYear: 2017, endYear: 2023, isCurrent: false, description: '- Ran weekly counts and cut missing stock' }] }, job: job('Stores Manager', 'Lumwana Mining', 'Lead the stores team, manage stock levels and deliveries.', ['Stock control', 'Team supervision']) },
  { profile: { ...base, name: 'Hope Banda', phone: '0955123456', email: 'hope@example.com', skills: ['Lesson planning', 'Classroom management'], experience: [{ id: 'a', title: 'Primary Teacher', organisationName: 'Chilenje Community School', startYear: 2019, endYear: null, isCurrent: true, description: '- Taught Grade 4 classes of 50 pupils' }] }, job: job('Primary School Teacher', 'Sunrise Academy', 'Teach Grades 3 to 5 and work with parents.', ['Lesson planning']) },
  { profile: { ...base, name: 'Joseph Mwansa', phone: '0977000222', email: 'jmwansa@example.com', skills: ['Class C1 driving', 'Vehicle checks'] }, extra: 'I hold a Class C1 licence and have driven for deliveries worth K5,000 a day. I started on 3rd January 2021.', job: job('Driver', 'Kafue Foods', 'Deliver goods around Lusaka and keep the vehicle log.', ['Vehicle checks']) },
  { profile: { ...base, name: 'Thandiwe Sakala', phone: '0977111333', email: 'thandi@example.com', skills: ['Customer service', 'Bemba', 'Nyanja'], education: [{ id: 'e', institution: 'Chongwe Secondary School', qualification: 'Grade 12 Certificate', fieldOfStudy: null, startYear: 2020, endYear: 2024 }] as LetterProfile['education'] }, job: job('Receptionist', 'Kabwata Clinic', 'Welcome visitors, answer calls and book appointments.', ['Customer service']) },
];

const config = letterAiConfig();
console.log(`LET model ${JSON.stringify({ model: config.model, enabled: config.enabled, provider: config.provider })}`);
let passed = 0;
await Promise.all(PEOPLE.flatMap((person) => [1, 2].map(async (turn) => {
  const calls: ProviderCall[] = [];
  const drafted = draftCoverLetter(person.profile, person.job);
  const letter = person.extra ? drafted.replace('\n\nYours', `\n\n${person.extra}\n\nYours`) : drafted;
  const { text, restore } = hideIdentity(letter, { names: [person.profile.name], phone: person.profile.phone, email: person.profile.email });
  let result: { letter?: string; error?: string };
  try {
    const { data } = await chatJson(polishSchemaFor(text, [person.job.role, person.job.employer]), polishMessages(text, person.job), { config, reasoningEffort: 'low', maxTokens: 6000, onCall: (call) => calls.push(call) });
    passed += 1;
    result = { letter: restore(data.letter) };
  } catch (error) { result = { error: `${(error as Error).name}: ${(error as Error).message}` }; }
  const usd = calls.reduce((sum, call) => sum + (call.usage ? estimateCostUsd(call.usage, ratesFor(call.model)) : 0), 0);
  console.log(`LET result ${JSON.stringify({ who: person.profile.name, turn, calls: calls.length, most: Math.max(...calls.map((c) => c.usage?.completionTokens ?? 0)), seconds: calls.reduce((s, c) => s + c.ms, 0) / 1000, usd, ...(turn === 1 ? { before: letter } : {}), ...result })}`);
})));
console.log(`LET done ${passed} of ${PEOPLE.length * 2}`);
