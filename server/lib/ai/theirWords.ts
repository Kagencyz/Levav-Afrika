// PDR-0053: AI may tidy a member's words. It may not add to them, and it may not leave any out: "Student Nurse" without
// "Student" and "refused to handle cash" without "refused" are new claims made only by taking a word away.
// So new wording must be the member's own words, all of them, nearly in the same order, tied to the same things. Only small
// joining words may change. It refuses a lot, on purpose: the member then simply keeps their own words.

/** Words that can come or go without changing what is claimed. */
const JOINING = new Set(`a an and the for with from into of in on at to as or this these those their they them then have has had was were are is be been being also both
i my our we also there here it its since now present currently previously
work works worked working job jobs role roles duties duty include includes including carry carries carried out do does did done doing prepare prepares prepared serve serves served serving
every each per using use uses used`.split(/\s+/));
/** In a headline or a summary these introduce a skill or a study. In a job they can be the fact itself. */
const INTRODUCING = new Set('skilled skills skill knowledge know knows able hold holds'.split(' '));
/** Words that say how one thing stands to the next: with a nurse, as a nurse, assistant to the director. What follows them must stay. */
const RELATING = new Set('as by to with for from of'.split(' '));
const NUMBER = 'one two three four five six seven eight nine ten eleven twelve'.split(' ');
/** Forms of one word. Nothing here is a bigger claim than its partner. */
const FORMS: Record<string, string> = { sold: 'sell', taught: 'teach', led: 'lead', built: 'build', kept: 'keep', ran: 'run', made: 'make', drove: 'drive', driv: 'drive', bought: 'buy', wrote: 'write', written: 'write', grew: 'grow', won: 'win', guy: 'person', people: 'person', staff: 'person', kid: 'child', children: 'child' };
/** Plans, wishes, things in the past or the balance, and what others did to the writer ("me"). A tidy sentence could make them sound done, so that text is left as it is. */
const UNSURE = /\b(?:not|never|no|nor|none|without|unable|unfinished|incomplete|pending|fail\w*|cannot|refus\w*|declin\w*|hop(?:e|es|ed|ing)|want\w*|wish\w*|plan(?:s|ned|ning)?|aim\w*|aspir\w*|intend\w*|appl(?:y|ied|ying)|will|would|could|should|may|might|almost|nearly|hardly|rarely|barely|little|target\w*|goal\w*|used to|supposed|expected|except|instead|me|us)\b|n['’]t\b/iu;

/** Endings go the same way for every form, so sell, selling and sold meet. */
export function stem(word: string): string {
  let base = word;
  if (base.length > 4) base = base.replace(/ies$/, 'y');
  if (base.length > 3) base = base.replace(/(?<=[^su])s$/, '');
  if (Object.hasOwn(FORMS, base)) base = FORMS[base]!;
  else {
    base = base.length > 5 ? base.replace(/ing$|ed$/, '') : base.length > 4 ? base.replace(/ed$/, '') : base;
    if (base.length > 4) base = base.replace(/ly$/, '');
    if (Object.hasOwn(FORMS, base)) base = FORMS[base]!;
  }
  base = base.replace(/([bdgklmnprt])\1$/, '$1');
  return (base.length > 3 ? base.replace(/e$/, '') : base).replace(/i$/, 'y');
}
/** For titles and skills only the plural may change: "Nursing" is a skill and "Nurse" is a licence. */
const plural = (word: string): string => (word.length > 3 ? word.replace(/ies$/, 'y').replace(/(?<=[^su])s$/, '') : word);

const tokens = (text: string): string[] => (text.normalize('NFKC').toLowerCase().replace(/\b(bachelor|master)(?:['’]?s)?(?: degree)?\b/g, '$1').replace(/(?<=\d)[,\s](?=\d{3}\b)/g, '').replace(/['’]s\b/g, '').match(/\d+(?:\.\d+)?|%|[\p{L}]+(?:\+\+|#)?/gu) ?? []).map((word) => (NUMBER.includes(word) ? String(NUMBER.indexOf(word) + 1) : word));

const isNumber = (word: string) => /^\d/.test(word);
/** Who or what each relating word points at, and what each number counts. "help with training" may lose its "with". */
function ties(raw: string[]): string {
  return raw.flatMap((word, at) => {
    if (!RELATING.has(word) && !isNumber(word)) return [];
    const next = raw.slice(at + 1).find((other) => !JOINING.has(other));
    return !isNumber(word) && (!next || (word === 'with' && /ing$/.test(next))) ? [] : [`${word} ${next ? stem(next) : ''}`];
  }).sort().join('|');
}
/** The same words, each at most one place from where it stood, tied to the same things, with the numbers in the same order. */
function tidied(now: string[], own: string[]): boolean {
  const words = (raw: string[]) => raw.filter((word) => !JOINING.has(word)).map(stem);
  const [a, b] = [words(now), words(own)];
  if (a.length !== b.length || a.length === 0 || ties(now) !== ties(own)) return false;
  if (now.filter(isNumber).join(' ') !== own.filter(isNumber).join(' ')) return false;
  const free = b.map((word) => ({ word, used: false }));
  return a.every((word, at) => {
    const found = free.findIndex((other, place) => !other.used && other.word === word && Math.abs(place - at) <= 1);
    if (found < 0) return false;
    free[found]!.used = true;
    return true;
  });
}
/** A stretch of `count` meaningful words from `start`, with the joining words that lead into it. */
function stretch(raw: string[], start: number, count: number): string[] {
  let end = start;
  for (let left = count; end < raw.length && left > 0; end += 1) if (!JOINING.has(raw[end]!)) left -= 1;
  return raw.slice(start, end);
}

export const isUnsure = (text: string): boolean => UNSURE.test(text);

/**
 * One statement each. "I ... and I ..." holds two; "the doctor and I" is one, because it names a doctor and not the writer.
 * A line that ends in a colon, a comma or a word that needs another goes on in the next line, as in text copied from a PDF.
 */
const statements = (text: string): string[] => text
  .replace(/([:,]|(?<![\p{L}\p{N}])(?:and|or|as|by|to|with|for|from|of|the|an?|at|in|on))[ \t]*\n\s*/giu, '$1 ')
  .split(/[\n;]|\.(?:\s|$)/u)
  .flatMap((line) => (/^\s*(?:[-•*]\s*)?i\s/iu.test(line) ? line.split(/(?:,|\band\b)\s*(?:then\s+)?(?=i\s)/iu) : [line]))
  .map((part) => part.trim()).filter(Boolean);
/** After one of these, the rest of the statement hangs on it. */
const GOVERNS = /^(?:help\w*|assist\w*|support\w*|learn\w*|train\w*|watch\w*|shadow\w*|observ\w*|saw|see|under|against|like|than|between|among|alongside|met|meet|acting|junior|deputy|vice|part|relief|temporary|casual)$/u;

/** New wording for one job: every line is a tidied stretch of the description, and together they cover all of it. */
export function rewordsJob(lines: string[], description: string): boolean {
  if (isUnsure(description) || lines.some(isUnsure)) return false;
  const own: string[] = [];
  /** A line may start here: at a new statement, or later in one where nothing before it governs the rest. */
  const open: boolean[] = [];
  for (const statement of statements(description)) {
    // "The doctor and I ran the clinic": others come before the writer, so who did what cannot be read safely.
    if (tokens(statement).slice(1).includes('i')) return false;
    let free = true;
    for (const word of tokens(statement)) {
      own.push(word);
      open.push(free);
      if (RELATING.has(word) || GOVERNS.test(word)) free = false;
    }
  }
  const used = own.map((word) => JOINING.has(word));
  for (const line of lines) {
    const now = tokens(line);
    const size = now.filter((word) => !JOINING.has(word)).length;
    // Each try starts just after a meaningful word, so a leading "with" or "to" is never lost from view.
    const starts = own.flatMap((_, at) => (open[at] && (at === 0 || !JOINING.has(own[at - 1]!)) ? [at] : []));
    const at = size === 0 ? undefined : starts.find((start) => {
      const part = stretch(own, start, size);
      return part.every((word, i) => JOINING.has(word) || !used[start + i]) && tidied(now, part);
    });
    if (at === undefined) return false;
    used.fill(true, at, at + stretch(own, at, size).length);
  }
  return !used.includes(false) && own.some((word) => !JOINING.has(word));
}

/** How many words of `raw`, from `start`, this fact takes up. 0 when it is not there whole. */
type Unit = (raw: string[], start: number) => number;
/** A title, skill, headline or employer: every word, small ones too, or "Assistant to the Director" becomes "Assistant Director". */
const phrase = (text: string): Unit => {
  const own = tokens(text).map(plural);
  return (raw, start) => (own.length > 0 && own.every((word, i) => raw[start + i] !== undefined && plural(raw[start + i]!) === word) ? own.length : 0);
};
const role = (title: string): Unit[] => ['', 'as ', 'as a ', 'as an ', 'as the '].map((lead) => phrase(`${lead}${title}`));
/** "Bachelor in Development Studies from UNZA": the parts in order, joined by small words. */
const study = (text: string): Unit => {
  const own = tokens(text).filter((word) => !JOINING.has(word)).map(plural);
  return (raw, start) => {
    const part = stretch(raw, start, own.length);
    return own.length > 0 && !JOINING.has(raw[start]!) && part.filter((word) => !JOINING.has(word)).map(plural).join(' ') === own.join(' ') ? part.length : 0;
  };
};
/** Whether the text is made only of whole facts, one after another, with nothing but small words between them. */
function madeOf(raw: string[], units: Unit[]): boolean {
  const reached = [true, ...raw.map(() => false)];
  raw.forEach((word, start) => {
    if (!reached[start]) return;
    // "Works as a doctor": only a whole title may follow "as", and then the title itself takes it up.
    if (word !== 'as' && (JOINING.has(word) || INTRODUCING.has(word))) reached[start + 1] = true;
    for (const unit of units) { const size = unit(raw, start); if (size > 0) reached[start + size] = true; }
  });
  return reached[raw.length]! && raw.some((word) => !JOINING.has(word) && !INTRODUCING.has(word));
}

/** A headline joins whole titles, skills and studies. */
export function namesTheWork(headline: string, sources: string[]): boolean {
  return !/\d/.test(headline) && !isUnsure(headline) && madeOf(tokens(headline), sources.filter((source) => !isUnsure(source)).map(phrase));
}

/** "Bachelor, Development Studies, UNZA" may be given whole, or without its last parts. */
const studyUnits = (item: string): Unit[] => (isUnsure(item) ? [] : item.split(', ').map((_, i, parts) => study(parts.slice(0, i + 1).join(' '))));

export interface SummaryJob { title: string; organisation: string; /** "2021 to now" */ years: string; }
/**
 * A summary is built from whole titles, employers, years, skills and studies. Free text stays out: cut loose from its sentence,
 * "the doctor and I ran the clinic" could make the writer a doctor. The job lines carry those facts. One employer to a sentence.
 */
export function summarises(summary: string, jobs: SummaryJob[], known: { headline: string | null; skills: string[]; studies: string[] }): boolean {
  if (isUnsure(summary)) return false;
  const general = [...[known.headline ?? '', ...known.skills].filter((text) => !isUnsure(text)).map(phrase), ...known.studies.flatMap(studyUnits)];
  return summary.split(/(?<=[.!?])\s+/).filter((part) => part.trim()).every((sentence) => {
    const said = ` ${tokens(sentence).join(' ')} `;
    const named = jobs.filter((job) => job.organisation.trim() && said.includes(` ${tokens(job.organisation).join(' ')} `));
    if (named.length > 1) return false;
    const job = named[0];
    if (!job) return madeOf(tokens(sentence), [...general, ...jobs.flatMap((one) => role(one.title))]);
    const current = /\bnow\b/.test(job.years);
    const years = (text: string) => tokens(text).filter((word) => /^(?:19|20)\d{2}$/.test(word));
    const [start] = years(job.years);
    // A job that ended is not told as one that goes on, nor the other way round.
    if (!current && /\b(?:since|now|present|currently)\b/iu.test(sentence)) return false;
    if (current && /\bpreviously\b/iu.test(sentence)) return false;
    const given = years(sentence);
    if (given.length > 0 && given.join(' ') !== years(job.years).join(' ') && given.join(' ') !== start) return false;
    if (given.length === 1 && !new RegExp(`\\b(?:since|from) ${start}\\b`, 'iu').test(sentence)) return false;
    const undated = tokens(sentence).filter((word) => !given.includes(word));
    return madeOf(undated, [...role(job.title), phrase(job.organisation), ...general]);
  });
}
