/**
 * PDR-0074: Levav lists no work that chooses people by who they are. An advert that asks for men or
 * women only, sets an upper age, or asks for a marriage status, faith, tribe, looks or HIV status is
 * refused wherever it comes in.
 *
 * It looks for a demand, never a mention: "women are encouraged to apply", "male or female", a women's
 * health project, a children's teacher and "at least 18 years old" all stay.
 */
type Advert = { title: string; employerName?: string | null; description?: string | null; requirements?: string | null };

const PERSON = '(?:candidates?|applicants?|persons?|people|individuals?|staff|workers?|employees?|teachers?|nurses?|drivers?|cashiers?|attendants?|assistants?|receptionists?|cleaners?|cooks?|waiters?|guards?|tutors?|secretary|secretaries|agents?|graduates?|interns?)';
const SEX = '(?:fe)?males?';
const WHO = `(?:${SEX}|lad(?:y|ies)|gentlem[ae]n|wom[ae]n|m[ae]n|girls?|boys?)`;
const ASK = "(?:must be|should be|needs? to be|has to be|have to be|we need|needed|we want|wanted|looking for|seeking|hiring|require[sd]?|recruiting|prefer(?:abl[ye]|red|ence)?(?: (?:for|is|given to))*|ideally|only)";
/** Small words between the demand and the person: "must be a mature young female". */
const GAP = "(?:\\s+(?:an?|the|for|to|by|two|three|four|\\d+|\\(\\d+\\)|young|mature|smart|energetic|honest|experienced|qualified|hard ?working|reliable|single|married|confident|presentable|trained)){0,5}";
const rx = (source: string) => new RegExp(source, 'i');

/** One post written for both sexes, or words that welcome people rather than shut them out. */
const BOTH = rx(`\\b(?:males?|m[ae]n|gentlem[ae]n|boys?|ladies|lady|females?|wom[ae]n|girls?|waiters?|salesm[ae]n)\\s*(?:and|or|and/or|&|/|,)\\s*(?:males?|m[ae]n|gentlem[ae]n|boys?|ladies|lady|females?|wom[ae]n|girls?|waitress(?:es)?|saleslad(?:y|ies)|saleswom[ae]n)\\b`);
const WELCOME = /\b(?:regardless|irrespective|without (?:discriminat\w+|distinction|regard)|equal[- ]opportunit\w+|encouraged?|welcome to apply|any (?:age|gender|sex))\b/i;

const SEX_TITLE = rx(`\\((?:${SEX}|lad(?:y|ies)|m[ae]n|wom[ae]n)(?: only)?\\)|(?:^|[-–—:,]\\s*)(?:${SEX})\\s+(?!ward|genital|circumcision|condom|engagement|health|hostel|wear|clinic|reproductive)[a-z]|\\b${SEX}(?: only)?$|\\b(?:sales|office|shop|tea|garden|farm|house|cleaning|front desk|reception|kitchen|promo(?:tions?)?|counter)\\s*-?(?:lad(?:y|ies)|girls?|boys?|m[ae]n|wom[ae]n)\\b|\\b(?:house ?)?maids?\\b|\\bwaitress(?:es)?\\b`);
const SEX_BODY = [
  rx(`\\b${ASK}${GAP}\\s+${WHO}\\b(?!['’]s?\\b)(?!\\s+(?:clients?|patients?|customers?|learners?|pupils?|students?|farmers?|entrepreneurs?|groups?|inmates?|residents?|wear|clothing|health|ward|hostels?|engagement|empowerment|focused|led)\\b)`),
  rx(`\\b${SEX}\\s+(?:${PERSON}|only|preferred|preferably|required|needed|wanted)\\b(?!\\s+(?:ward|hostel|engagement))`),
  rx(`\\b(?:lad(?:y|ies)|gentlem[ae]n|wom[ae]n|m[ae]n)\\s+(?:only|preferred|required|needed|wanted)\\b`),
  rx(`^(?:sex|gender)\\s*[:–-]\\s*${SEX}\\b`),
  rx(`^${SEX}$`),
  rx(`^${SEX}\\s*,?\\s*(?:aged?\\b|between\\b|\\d)`),
];

const YEARS = '(?:years?|yrs?)';
const AGE = [
  rx(`^(?:the )?(?:applicants?|candidates?|you)?\\s*(?:(?:must|should) be\\s+|be\\s+)?(?:aged?|age (?:range|limit|group|bracket)|maximum age)\\s*(?:of|is|:|–|-|must be|should be)?\\s*(?:between|from|not (?:more|older|above)|no (?:more|older)|below|under|up to|maximum|max)?\\s*(?:than|of)?\\s*\\d{2}\\b(?!\\s*${YEARS}?\\s*(?:\\+|and (?:above|over)|or (?:above|over|older)))`),
  rx(`\\b(?:applicants?|candidates?|you|${PERSON}|must|should)\\b[^.;]{0,40}\\baged?\\s+(?:between\\s+|from\\s+)?\\d{2}\\s*(?:-|–|to|and)\\s*\\d{2}\\b`),
  rx(`\\b(?:(?:must|should) be\\s+(?:aged?\\s+)?(?:between|under|below|not (?:more|older|above)|no (?:more|older))|(?:must|should) not be\\s+(?:aged?\\s+)?(?:more|older|above|over))\\s*(?:than)?\\s*(?:the age of\\s*)?\\d{2}\\s*(?:(?:-|–|to|and)\\s*\\d{2})?\\s*(?:${YEARS}(?! (?:of )?(?:experience|work))|$)`),
  rx(`\\b(?:not|no) (?:more|older|above) than\\s+\\d{2}\\s*${YEARS}\\s*(?:old|of age)\\b`),
  rx(`\\bage\\b[^.;]{0,25}\\b(?:not (?:more|above|older|exceed\\w*)|no (?:more|older)|below|under|maximum|up to|between)\\b[^.;]{0,15}\\d{2}\\b`),
  rx(`^(?:be )?\\d{2}\\s*(?:${YEARS}\\s*(?:old\\s*)?)?(?:or|and) (?:younger|below|under)\\b`),
  rx(`^(?:be )?(?:between\\s+)?\\d{2}\\s*(?:-|–|to|and)\\s*\\d{2}\\s*${YEARS}\\s*(?:old|of age)\\b`),
];
/** Ages of the people a job serves, not of the person doing it. */
const SERVES = /\b(?:children|child|pupils?|learners?|patients?|clients?|beneficiar\w+|adolescents?|babies|infants?|toddlers?|minors?|households?)\b/i;

const MARRIAGE = [rx(`\\b${ASK}${GAP}\\s+(?:un)?married\\b`), /\b(?:must|should) be single\b/i, /\bsingle (?:lad(?:y|ies)|m[ae]n|wom[ae]n|females?|males?)\b/i, /^marital status\s*[:–-]\s*\w+/i, /\b(?:un)?married (?:people |applicants |candidates )?(?:only|preferred)\b/i];
const FAITH = [/\b(?:must|should|needs? to) be an?\s+(?:\w+[- ]){0,3}(?:christian|muslim|hindu|catholic|believer|pentecostal|adventist)\b/i, /\b(?:christians?|muslims?|hindus?|catholics?)\s+(?:only|preferred)\b/i];
/** A church or mosque may ask for its own faith: that is the work. */
const FAITH_BODY = /\b(?:church|minist(?:ry|ries)|mosque|islamic|diocese|parish|cathedral|chapel|chaplain|pastor|imam|priest|bible|evangel\w*|mission)\b/i;
const OTHER = [/\bby tribe\b/i, /\btribe\s*[:–-]\s*\w+/i, /\b(?:must|should) (?:be|belong)[^.;]{0,20}\btrib(?:e|al)\b/i, /\bgood[- ]looking\b/i, /\b(?:beautiful|attractive|pretty|slim) (?:lad(?:y|ies)|girls?|wom[ae]n|females?|face|figure)\b/i, /\bhiv[- ](?:negative|test(?:ed)? negative|free)\b/i, /\bno (?:pregnant|disabled) (?:wom[ae]n|people|persons?|applicants?|candidates?)\b/i, /\bnot (?:be )?pregnant\b/i];

/** The words that shut people out, or null when the work is open to everyone who can do it. */
export function shutsPeopleOut(job: Advert): string | null {
  const title = job.title.replace(/\s+/g, ' ').trim();
  if (!BOTH.test(title)) {
    const found = SEX_TITLE.exec(title);
    if (found) return title;
  }
  const faithBody = FAITH_BODY.test(`${job.employerName ?? ''} ${title}`);
  const lines = `${job.description ?? ''}\n${job.requirements ?? ''}`.split(/\n|(?<=[.;!?])\s+|\s*•\s*/u);
  for (const raw of lines) {
    const line = raw.replace(/^[\s\-–—*•\d.)(]+(?=[a-z])/iu, '').replace(/\s+/g, ' ').replace(/[.;,]+$/u, '').trim() || raw.trim();
    // "20 to 35 years old" keeps its number: only list marks are taken off.
    const whole = raw.replace(/^[\s\-–—*•]+/u, '').replace(/\s+/g, ' ').replace(/[.;,]+$/u, '').trim();
    if (!line || (WELCOME.test(line) && !/\bonly\b/i.test(line))) continue;
    const any = (list: RegExp[], text = line) => list.some((pattern) => pattern.test(text));
    if ((!BOTH.test(line) && any(SEX_BODY)) || (!SERVES.test(line) && any(AGE, whole)) || any(MARRIAGE) || (!faithBody && any(FAITH)) || any(OTHER)) return whole.slice(0, 120);
  }
  return null;
}
