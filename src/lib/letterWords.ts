// Turns what a profile says into sentences that read like a letter. Grammar only: nothing is added to the facts
// (invariant 9, AI-007). When a line does not fit a pattern, the caller falls back to quoting it as it stands.

/** "Business Lecturer (2 positions)" is how an advert says it. A letter applies for the Business Lecturer role. */
export function plainRole(role: string): string {
  const many = '(?:(?:x\\s*)?\\d+|one|two|three|four|five|six|seven|eight|nine|ten)';
  const posts = '(?:positions?|posts?|vacanc(?:y|ies)|openings?)';
  const plain = role
    .replace(new RegExp(`\\s*[([]\\s*(?:(?:${many}\\s*)?${posts}|x?\\s*\\d{1,3}\\s*x?|ref(?:erence)?\\s*(?:no\\.?|number)?\\s*[:.#]?\\s*[^)\\]\\s]*\\d[^)\\]]*)\\s*[)\\]]`, 'gi'), '')
    .replace(new RegExp(`(?:\\s*[-–—,:]\\s*|\\s+)(?:x\\s*\\d{1,3}|${many}\\s*${posts})\\s*$`, 'i'), '')
    .replace(/\s{2,}/g, ' ').trim();
  return plain || role.trim();
}

/** A full stop after one of these does not end a sentence. */
const SHORT = /(?:^|\s|\()(?:dr|mr|mrs|ms|st|no|prof|rev|ltd|co|inc|etc|vs|eng|hon|jr|sr|fr|sgt|approx|dept|[A-Z]|(?:[A-Z]{1,3}\.)+[A-Z]{1,3})\.$/i;
/** One sentence or line per entry. No lookbehind: older iPhones cannot read it. server/lib/cv/pdf.ts does the same. */
export function sentences(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split('\n')) {
    let held = '';
    for (const piece of line.split(/([.!?]\s+)(?=[A-Z])/)) {
      held += piece;
      if (/[.!?]\s+$/.test(piece) && !SHORT.test(held.trim())) { out.push(held.trim()); held = ''; }
    }
    if (held.trim()) out.push(held.trim());
  }
  return out.filter(Boolean);
}

/** "Bachelor of Business, Business" says it twice. Whole words only: "IT" is not in "Hospitality". */
export function studied(qualification: string, field: string | null | undefined): string {
  if (!field?.trim()) return qualification;
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
  return words(qualification).includes(words(field)) ? qualification : `${qualification}, ${field}`;
}

const IRREGULAR = new Set('oversaw led ran built wrote kept made taught sold bought grew won held gave took brought met sent dealt drove rebuilt undertook'.split(' '));
const VERBS = `oversee lead run build write keep make teach sell buy grow hold give take bring meet send drive manage coordinate co-ordinate provide support prepare maintain
handle ensure develop design plan organise organize supervise train coach mentor advise assist analyse analyze monitor review record reconcile process receive issue count check install repair
operate serve clean cook deliver implement create produce conduct perform liaise negotiate promote recruit hire schedule track update help inspect assess facilitate administer audit collect arrange guide
represent resolve answer compile verify treat introduce improve reduce increase establish start launch complete achieve set`.split(/\s+/);
const BASE = new Set(VERBS);
const PAST = new Set([...IRREGULAR, ...VERBS.filter((verb) => !/^(?:oversee|lead|run|build|write|keep|make|teach|sell|buy|grow|hold|give|take|bring|meet|send|drive|set)$/.test(verb))
  .map((verb) => (verb.endsWith('e') ? `${verb}d` : /[^aeiou]y$/.test(verb) ? `${verb.slice(0, -1)}ied` : /^plan$/.test(verb) ? 'planned' : `${verb}ed`))]);
const GERUND = new Set(VERBS.map((verb) => (verb === 'oversee' ? 'overseeing' : verb.endsWith('ee') ? `${verb}ing` : verb.endsWith('e') ? `${verb.slice(0, -1)}ing` : /^(?:run|set|plan)$/.test(verb) ? `${verb}${verb.at(-1)}ing` : `${verb}ing`)));
/** What can only follow a verb. "Trained four apprentices" passes; "Trained nurse" and "Stock control" do not. */
const OBJECT = /^(?:the|an?|all|each|every|our|their|his|her|its|this|these|over|up|about|more|new|many|several|both|between|daily|weekly|monthly|yearly|annual|two|three|four|five|six|seven|eight|nine|ten|twelve|twenty|thirty|fifty|hundreds?|k?\d[\d,.]*%?)$/i;

const lowerFirst = (text: string) => (/^[A-Z][a-z]/.test(text) || /^A\s/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text);

/**
 * Turns a CV line into part of a sentence only when its grammar is certain. Null means quote it as it stands, which is
 * always true and never wrong, because this goes to employers.
 */
export function asWork(line: string, current: boolean): { kind: 'did' | 'includes' | 'responsible'; text: string } | null {
  const text = line.trim().replace(/[.;,\s]+$/, '');
  const words = text.split(/\s+/);
  const duty = text.match(/^responsible for\s+(.+)$/i);
  // Already mid-sentence, so its capitals are names.
  if (duty) return { kind: 'responsible', text: duty[1]! };
  // "Successfully managed a team"
  const at = /^[a-z]{4,}ly$/i.test(words[0] ?? '') && words.length > 2 ? 1 : 0;
  const verb = (words[at] ?? '').toLowerCase();
  if (!OBJECT.test((words[at + 1] ?? '').replace(/[,;:]$/, ''))) return null;
  // "Manage the stores" under a job that has ended would say it is still going on.
  if (PAST.has(verb) || (current && BASE.has(verb))) return { kind: 'did', text: lowerFirst(text) };
  if (at === 0 && GERUND.has(verb)) return { kind: 'includes', text: lowerFirst(text) };
  return null;
}

/** Words that are never names, so a skill made only of them can be written in lower case inside a sentence. */
const PLAIN = new Set(`management coordination co-ordination development planning control analysis writing service services installation maintenance supervision communication communications marketing accounting
bookkeeping teaching training leadership finding wiring procurement budgeting reporting sales project projects business country customer stock team fault industrial solar electrical data entry event events
financial finance office administration human resources report lesson classroom quality assurance public relations stakeholder stakeholders strategic operations logistics inventory time problem solving software web
design full stack developer engineering mechanical civil research cash handling food safety health and of social media primary early childhood education lecturing student assessment computer literacy sewing welding
plumbing carpentry driving cleaning cooking farming record keeping records keeping reconciliation reconciliations payroll tax audit auditing risk change conflict resolution negotiation presentation community engagement`.split(/\s+/));
export const inSentence = (skill: string) => (skill.split(/[\s/-]+/).every((word) => PLAIN.has(word.toLowerCase())) ? skill.toLowerCase() : skill);

/** "a Diploma", "an Advanced Diploma", "an MSc", "an Honours Degree". */
export function withArticle(text: string): string {
  const first = text.trim().split(/\s+/)[0] ?? '';
  // Said letter by letter: an MSc, an LLB, a BSc, a BA.
  const spelt = /^(?:[A-Z]\.?){2,}$|^[A-Z]{1,2}(?:Sc|Ed|Com|Phil|Eng)\b/.test(first);
  const an = spelt ? /^[AEFHILMNORSX]/.test(first) : /^(?:[aeio]|u(?!ni|se|k\b)|hon|hour)/i.test(first) && !/^(?:eu|one\b)/i.test(first);
  return `${an ? 'an' : 'a'} ${text}`;
}
/** Something a person can be said to hold one of. */
export const isAward = (text: string) => /\b(?:bachelor|master|doctorate|degree|diploma|certificate|licen[cs]e|b\.?\s?sc|m\.?\s?sc|b\.?\s?a|b\.?\s?ed|b\.?\s?com|m\.?\s?a|mba|ph\.?\s?d|llb|llm)\b/i.test(text) && !/\b(?:certificates|diplomas|degrees|licen[cs]es)\b/i.test(text);
