// Turns what a profile says into sentences that read like a letter. Grammar only: nothing is added to the facts
// (invariant 9, AI-007). When a line does not fit a pattern, the caller falls back to quoting it as it stands.

/** "Business Lecturer (2 positions)" is how an advert says it. A letter applies for the Business Lecturer role. */
export function plainRole(role: string): string {
  const plain = role
    .replace(/\s*[([](?:[^)\]]*\b(?:positions?|posts?|vacanc(?:y|ies)|openings?|ref(?:erence)?)\b[^)\]]*|x?\s*\d+\s*x?)[)\]]/gi, '')
    .replace(/\s*[-–—,:]?\s*(?:x\s*\d+|\d+\s*(?:positions?|posts?|vacanc(?:y|ies)))\s*$/i, '')
    .replace(/\s{2,}/g, ' ').trim();
  return plain || role.trim();
}

/** A full stop after one of these does not end a sentence. */
const SHORT = /(?:^|\s|\()(?:dr|mr|mrs|ms|st|no|prof|rev|ltd|co|inc|etc|vs|eng|hon|jr|sr|fr|sgt|approx|dept|e\.g|i\.e|[A-Z])\.$/i;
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

/** "Bachelor of Business, Business" says it twice. */
export const studied = (qualification: string, field: string | null | undefined) => (field && !qualification.toLowerCase().includes(field.trim().toLowerCase()) ? `${qualification}, ${field}` : qualification);

const NOT_VERBS = new Set('skilled experienced dedicated motivated detailed advanced qualified certified talented limited varied united red need based related'.split(' '));
const PAST = new Set('oversaw led ran built wrote kept made taught sold bought grew won drew held gave took brought set cut met spoke sent began did dealt drove found paid put read rebuilt undertook'.split(' '));
const PRESENT = new Set(`oversee lead run build write keep make teach sell buy grow hold give take bring set cut meet send do deal drive find pay manage coordinate co-ordinate provide support prepare maintain
handle ensure develop design plan organise organize supervise train coach mentor advise assist analyse analyze monitor review report record reconcile process receive issue count check test install repair
operate serve sew clean cook deliver implement create produce conduct carry perform liaise negotiate market promote recruit hire schedule track update work help inspect assess facilitate present research
administer audit budget invoice collect arrange guide represent resolve answer respond capture compile verify order stock load pack weld wire paint plaster farm grow plant harvest treat nurse care`.split(/\s+/));

const lowerFirst = (text: string) => (/^[A-Z][a-z]/.test(text) || /^A\s/.test(text) ? text[0]!.toLowerCase() + text.slice(1) : text);

/**
 * "Oversaw the annual budget" can follow "I" as it is; "Strategic advice" cannot, and follows "My work there includes".
 * Null when the line already speaks for itself, such as "I lead a team of six".
 */
export function asWork(line: string, current: boolean): { kind: 'did' | 'includes'; text: string } | null {
  const text = line.trim().replace(/[.;,\s]+$/, '');
  const first = text.split(/[\s,/]+/)[0]!.toLowerCase();
  if (/^(?:i|i'm|i’m|my|we|our)$/.test(first)) return null;
  const past = PAST.has(first) || (/[a-z]{2,}ed$/.test(first) && !NOT_VERBS.has(first));
  // "Manage" under a job that has ended would say it is still going on.
  if (past || (current && PRESENT.has(first))) return { kind: 'did', text: lowerFirst(text) };
  if (PRESENT.has(first) && !/ing$/.test(first)) return null;
  return { kind: 'includes', text: lowerFirst(text) };
}

/** Words that are never names, so a skill made only of them can be written in lower case inside a sentence. */
const PLAIN = new Set(`management coordination co-ordination development planning control analysis writing service services installation maintenance supervision communication communications marketing accounting
bookkeeping teaching training leadership finding wiring procurement budgeting reporting sales project projects business country customer stock team fault industrial solar electrical data entry event events
financial finance office administration human resources report lesson classroom quality assurance public relations stakeholder stakeholders strategic operations logistics inventory time problem solving software web
design full stack developer engineering mechanical civil research cash handling food safety health and of social media primary early childhood education lecturing student assessment computer literacy sewing welding
plumbing carpentry driving cleaning cooking farming record keeping records keeping reconciliation reconciliations payroll tax audit auditing risk change conflict resolution negotiation presentation community engagement`.split(/\s+/));
export const inSentence = (skill: string) => (skill.split(/[\s/-]+/).every((word) => PLAIN.has(word.toLowerCase())) ? skill.toLowerCase() : skill);

/** "a Diploma", "an Advanced Diploma", "an MSc". */
export const withArticle = (text: string) => `${/^(?:[aeio]|u(?!ni)|(?:[FHLMNRSX](?=[A-Z]|Sc\b|Phil\b)))/i.test(text) && !/^(?:uni|eu|one)/i.test(text) && !/^(?:[FHLMNRSX])[a-z]{2,}/.test(text) ? 'an' : 'a'} ${text}`;
/** Something a person can be said to hold one of. */
export const isAward = (text: string) => /\b(?:bachelor|master|doctorate|degree|diploma|certificate|licen[cs]e|b\.?\s?sc|m\.?\s?sc|b\.?\s?a|b\.?\s?ed|b\.?\s?com|m\.?\s?a|mba|ph\.?\s?d|llb|llm)\b/i.test(text) && !/\b(?:certificates|diplomas|degrees|licen[cs]es)\b/i.test(text);
