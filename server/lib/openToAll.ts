/**
 * PDR-0074: Levav lists no work that chooses people by who they are. An advert that asks for men or
 * women only, sets an upper age, or asks for a marriage status, faith, tribe, looks or HIV status is
 * refused, or held for an admin when Levav found it by itself.
 *
 * It looks for a demand on the person applying, never a mention: "women are encouraged to apply",
 * "male or female", training women farmers, teaching children and "at least 18 years old" all stay.
 * `fairBrief.ts` is stricter on purpose: it cleans an employer's private search and loses nothing by
 * removing too much, while this refuses a whole advert.
 */
type Advert = { title: string; employerName?: string | null; description?: string | null; requirements?: string | null; skills?: string[] | null };

const rx = (source: string) => new RegExp(source, 'i');
const MF = '(?:fe)?males?';
const WHO = `(?:${MF}|lad(?:y|ies)|gentlem[ae]n|wom[ae]n|m[ae]n|girls?|boys?)`;
const ROLE = '(?:candidates?|applicants?|persons?|people|individuals?|staff|workers?|employees?|teachers?|nurses?|drivers?|cashiers?|attendants?|assistants?|receptionists?|cleaners?|cooks?|chefs?|waiters?|guards?|tutors?|secretar(?:y|ies)|agents?|graduates?|interns?|accountants?|matrons?|helpers?|sellers?|officers?|supervisors?|managers?|clerks?|nann(?:y|ies)|caregivers?|hairdressers?|tailors?|representatives?|reps?|shopkeepers?|farm ?hands?|labourers?|hosts?|ushers?|gardeners?|housekeepers?|welders?|bakers?|trainers?|instructors?|lecturers?)';
/** Words that place a sex in the work itself: a ward, a programme, a product, a team. */
const WORK = "(?:schools?|involvement|adolescents?|agyw|barbers?|peer educators?|(?:girls?|women) and young|clients?|patients?|customers?|learners?|pupils?|students?|farmers?|entrepreneurs?|traders?|groups?|clubs?|inmates?|prisoners?|residents?|beneficiar\\w+|participants?|leaders?|wear|clothing|clothes|fashion|shoes|bags?|hair\\w*|salons?|tailors?|wards?|hostels?|dormitor\\w+|toilets?|football|teams?|sports?|hygiene|condoms?|genital|circumcision|reproductive|health(?!\\s+(?:workers?|officers?|assistants?))|clinics?|empowerment|engagement|entrepreneurship|rights|programmes?|projects?|networks?|cooperatives?|associations?|focused|led|owned|headed|at risk|living with|in (?:stem|business|leadership|agriculture))";

/** The line says what the worker will do for other people. What follows describes them, not the worker. */
const SERVING = /^(?:(?:you|candidates?|applicants?|staff|workers?|the (?:job ?holder|successful candidate|officer|teacher|nurse|trainer)|he\/she)\s+(?:will|shall)\s+|to\s+|(?:able|ability) to\s+|experience (?:in|of|with)?\s*)?(?:help(?:ing)?\s+(?:to\s+)?)?(?:supervis|support|train|mentor|interview|counsel|treat|teach|coach|mobilis|mobiliz|reach|empower|ensur|advis|assist|manag|car(?:e|ing) (?:for|of)|look(?:ing)? after|work(?:ing)? (?:with|toward)|serv|guid|link|refer|enrol|register|organis|organiz|facilitat|conduct|carry|carrying|deliver|provid|promot|lead|protect|test|screen|visit|educat|sensitis|sensitiz|recruit only \w+ benef|engag|target|identif|follow|monitor|implement|sell|collect|gather|analy|disaggregat|survey|sampl|record|report)\w*\b/i;
const SERVED = /\b(?:children|child|pupils?|learners?|patients?|clients?|beneficiar\w+|participants?|athletes?|adolescents?|babies|infants?|toddlers?|minors?|households?|survivors?|orphans?)\b/i;
/** An age or a number that belongs to a thing. */
const THING = /\b(?:vehicles?|cars?|trucks?|lorr(?:y|ies)|machines?|equipment|licen[cs]es?|compan(?:y|ies)|business(?:es)?|firms?|debt\w*|credit\w*|invoices?|days?|temperatures?|retire\w*|pension\w*|degrees|percent|tonnes?|litres?|metres?|km|kg|hours?|minutes?|marks?|points?|speed|words|minded|taught|covered|napsa|report to|%)\b|%/i;
const WELCOME = /\b(?:regardless|irrespective|without (?:discriminat\w+|distinction|regard)|equal[- ]opportunit\w+|encouraged?|welcome|any (?:age|gender|sex))\b/i;
/** Both sexes named together: the work is for either. */
const BOTH = rx(`\\b(?:males?|m[ae]n|gentlem[ae]n|boys?|sales(?:m[ae]n|boys?)|waiters?)\\s*(?:and|or|and/or|&|/|,)\\s*(?:an?\\s+)?(?:females?|wom[ae]n|lad(?:y|ies)|girls?|sales(?:wom[ae]n|lad(?:y|ies)|girls?)|waitress(?:es)?)\\b|\\b(?:females?|wom[ae]n|lad(?:y|ies)|girls?|sales(?:wom[ae]n|lad(?:y|ies)|girls?)|waitress(?:es)?)\\s*(?:and|or|and/or|&|/|,)\\s*(?:an?\\s+)?(?:males?|m[ae]n|gentlem[ae]n|boys?|sales(?:m[ae]n|boys?)|waiters?|bartenders?)\\b`);

const SEXED_JOB = '(?:house ?maids?|maids?|barmaids?|waitress(?:es)?|hostess(?:es)?|(?:sales|office|shop|tea|garden|farm|house|cleaning|front desk|reception|kitchen|promo(?:tions?)?|counter|delivery|lorry|messenger)[ -]?(?:lad(?:y|ies)|girls?|boys?|m[ae]n|wom[ae]n))';
const SEX_TITLE = [
  rx(`\\((?:[^)]*[\\s,])?(?:${MF}|lad(?:y|ies)|m[ae]n|wom[ae]n)\\b[^)]*\\)|\\([fm]\\)|^(?:lad(?:y|ies)|wom[ae]n|m[ae]n)\\s+(?:for|needed|wanted|required)\\b`),
  rx(`\\b(?:${MF}|young (?:lad(?:y|ies)|m[ae]n|wom[ae]n))\\b|\\b(?:lad(?:y|ies)|wom[ae]n|m[ae]n|gentlem[ae]n)\\s+(?:only|${ROLE})\\b|[-–—:,]\\s*(?:lad(?:y|ies)|wom[ae]n|m[ae]n|gentlem[ae]n)(?: only)?$`),
];
const SEXED_TITLE = rx(`\\b${SEXED_JOB}(?=\\s*(?:$|\\(|x\\s*\\d|\\d|[-–—,:/]|wanted|needed|required|at\\b|for\\b))`);
const TITLE_WORK = rx(`\\b${WORK}\\b|\\bgender\\b`);

const ASK = "(?:must be|should be|needs? to be|has to be|have to be|(?:i|we) (?:need|want|require|prefer)|in need of|^need|strictly(?: for)?|needed|wanted|looking for|seeking|searching for|hiring|require[sd]?|recruiting|employing|ideal (?:candidate|person|applicant) (?:is|will be|should be)|preferabl[ye]|preferred|preference(?: (?:will be|is))?(?: given)?(?: (?:to|for))?|ideally|only|reserved for|suitable for|(?:job|post|position|role|vacancy|opportunity) is (?:only )?for)";
/** Up to six describing words between the demand and the person: "a hardworking and honest lady". */
const GAP = '(?:[\\s,]+(?!(?:who|to|with|that|for|in|of|from|at|on|by|work|support|train)\\b)[\\w()-]{1,16}){0,6}?';
const NOT_WORK = `(?!['’-])(?!\\s+${WORK}\\b)(?!\\s+(?:of|needed|required)\\s+(?:to attend|for (?:circumcision|the (?:study|programme|survey))))(?!\\s+(?:is|are) (?:a|our) (?:priority|focus))(?!\\s+(?:to (?:stay|finish|thrive|succeed|learn|lead|grow|go to|access|know)|in (?:science|school|technology))\\b)`;
const SEX = [
  rx(`\\b${ASK}(?:\\s+(?:an?|the|for|to|by|only|\\d+))?${GAP}[\\s,]+${WHO}\\b${NOT_WORK}`),
  rx(`\\b(?:must|should) be (?:an? )?${MF}\\b`),
  rx(`\\b${WHO}\\s+(?:only|(?:(?:is|are|will be) )?(?:strongly |highly )?prefer(?:red|ably)|wanted|needed|required)\\b(?!\\s+(?:to attend|for (?:circumcision|the (?:study|programme|survey))))`),
  rx(`\\b${WHO}\\)?\\s+(?:candidates?\\s+|applicants?\\s+)?(?:(?:will )?have|has|at) an? (?:added |distinct )?advantage\\b|\\(${MF}\\)`),
  rx(`\\b${ASK}(?:\\s+(?:an?|the|for|\\d+|two|three|experienced|young|honest|mature)){0,4}\\s+${SEXED_JOB}\\b(?!\\s+(?:service|supervisor|manager|trainer|agency))`),
  rx(`\\b${WHO}\\s+(?:candidates?|applicants?|persons?)\\s+(?:only|(?:(?:is|are|will be) )?preferred|needed|wanted|required|should|must)\\b`),
  rx(`^(?:\\d+|two|three|four|five|young|mature)?\\s*${MF}\\s+${ROLE}(?:\\s+(?:only|needed|wanted|required|preferred))?$`),
  rx(`\\b${MF}\\s+(?:\\w+\\s+)?${ROLE}\\s+(?:is |are |urgently )?(?:needed|wanted|required)\\b`),
  rx(`\\b${WHO}\\s+(?:candidates?\\s+|applicants?\\s+)?(?:should|must|may|can|need)\\s+(?:not\\s+)?apply\\b`),
  rx(`\\bbeing (?:an? )?${WHO} (?:is|will be)\\b`),
  rx(`^no ${WHO}$`),
  rx(`\\b(?:sex|gender)(?: required| preferred| preference)?\\s*(?:[:–-]|is|must be)?\\s*(?:${MF}|[fm])(?:\\b(?!\\s+${WORK}))(?: only)?$`),
  rx(`^(?:requirements?\\s*:\\s*)?(?:an?\\s+)?(?:${MF}|lad(?:y|ies)|wom[ae]n|gentlem[ae]n|young (?:lad(?:y|ies)|m[ae]n|wom[ae]n))$`),
  rx(`^(?:${MF}|lad(?:y|ies)|wom[ae]n)\\s*(?:with\\b|aged?\\b|between\\b|\\d)`),
  rx(`\\b${SEXED_JOB}\\s+(?:wanted|needed|required)\\b`),
];

const A = '(?:1[6-9]|[2-6]\\d)';
const YRS = '(?:\\s*(?:years?|yrs?)(?:[’\']?\\s*(?:old|of age))?)';
const OLD = '\\s*(?:years?|yrs?)?\\s*(?:old|of age)';
const TO = '\\s*(?:-|–|—|to|and)\\s*';
const NOT_TIME = "(?!\\s*(?:years?|yrs?)?[’']?\\s*(?:of\\s+)?(?:\\w+\\s+){0,2}?(?:experience|service|practice|contract))(?!\\d)";
const UPTO = '(?:under|below|younger than|less than|not (?:be )?(?:above|over|older than|more than|exceed(?:ing)?)|no (?:older|more) than|up to|max(?:imum)?(?: of)?|at most)';
const FROM = '^(?:(?:and|but|the|all|applicants?|candidates?|you|persons?|people|youths?|graduates?|m[ae]n|wom[ae]n|who|are|is|be|aged?|(?:must|should)(?: not)?(?: be)?|preferably|ideally|only|strictly)\\s+){0,6}';
const AGE = [
  // "under 35", "must not exceed 35 years", "not more than 35 years old": the whole clause is an upper age.
  rx(`${FROM}(?:aged?\\s+)?(?:${UPTO}|(?<=not (?:be )?)(?:above|over|older than|more than|exceed))\\s+(?:the age of\\s+)?${A}${NOT_TIME}${YRS}?(?:\\s+on\\b.*|\\s+(?:only|should apply|may apply|can apply))?$`),
  // "20 to 35 years", "between the ages of 20 and 35".
  rx(`${FROM}(?:between\\s+|from\\s+)?(?:the\\s+)?(?:ages?\\s+(?:of\\s+)?)?${A}${TO}${A}${NOT_TIME}${YRS}(?:\\s+(?:only|should apply|may apply|can apply))?$`),
  rx(`${FROM}(?:of\\s+)?(?:aged?|ages|(?:between|of|from)\\s+(?:the\\s+)?ages?(?:\\s+of)?)\\s*[:–-]?\\s*(?:between\\s+|from\\s+|of\\s+)?${A}${TO}${A}\\b`),
  rx(`\\b(?:must|should) be\\s+(?:aged?\\s+)?between\\s+(?:the ages? of\\s+)?${A}${TO}${A}${NOT_TIME}(?:${YRS}|\\s*$)`),
  rx(`${FROM}${A}${YRS}?\\s*(?:and|or)\\s+(?:below|under|younger|less)\\b`),
  rx(`^(?:the\\s+)?(?:(?:upper|maximum|max)\\s+)?age(?:\\s+(?:range|limit|group|bracket|requirement))?\\b(?! of (?:debt|the))[^;]{0,25}?(?:${A}${TO}${A}\\b|${UPTO}[^;\\d]{0,12}${A}\\b)`),
  rx(`^(?:the\\s+)?(?:(?:upper|maximum|max)\\s+age(?:\\s+limit)?|age\\s+limit)\\b[^;\\d]{0,15}${A}\\b`),
  rx(`\\b(?:applicants?|candidates?|you|${ROLE})\\b[^;]{0,40}\\baged?\\s+(?:between\\s+|from\\s+)?${A}${TO}${A}\\b`),
  rx(`\\b(?:applicants?|candidates?|you|who)\\s+(?:must|should|are)\\b[^;]{0,20}\\b${UPTO}\\s+${A}${OLD}`),
  rx(`\\bnot (?:more|older) than\\s+${A}${OLD}`),
  rx(`\\band\\s+not (?:more|older|above|over)(?: than)?\\s+${A}${NOT_TIME}${YRS}?$`),
];
const YOUNG = [
  /^(?:(?:must|should) be\s+)?(?:an?\s+)?(?:young|youthful|youths?)(?: (?:people|persons?|candidates?|applicants?|wom[ae]n|m[ae]n))?(?: only)?$/i,
  /\byouths? only\b/i,
];

const MARRIED = '(?:un)?married|single|divorced|widowed';
const MARRIAGE = [
  rx(`\\b(?:must|should) (?:not )?be\\s+(?:an?\\s+)?(?:(?:${MARRIED}))\\b(?![- ]+(?:minded|handed)|\\s+(?:point|source|contact|handed|project))`),
  rx(`^(?:preferably|ideally|be|an?)?\\s*(?:${MARRIED})(?:\\s+(?:only|preferred|people|persons?|applicants?|candidates?|lad(?:y|ies)|m[ae]n|wom[ae]n))*$`),
  rx(`\\bsingle (?:lad(?:y|ies)|m[ae]n|wom[ae]n|females?|males?)\\b`),
  rx(`^marital status\\s*(?:[:–-]|is|must be)\\s*(?:${MARRIED})\\b(?!\\s*(?:or|/|and))`),
  /\b(?:must|should) (?:have no|not have)(?: any)? (?:children|kids)\b/i,
];
const CREED = '(?:christians?|muslims?|hindus?|catholics?|believers?(?! in\\b)|pentecostals?|adventists?|born[- ]again)';
const FAITH = [
  rx(`^(?:(?:must|should|needs? to) be|be|preferably|ideally|only)?\\s*(?:an?\\s+)?(?:(?!in\\b)[\\w-]+\\s+){0,3}?${CREED}(?:\\s+(?:christians?|only|preferred|believers?))?$`),
  rx(`\\b(?:must|should|needs? to) be\\s+(?:an?\\s+)?(?:(?!in\\b)[\\w-]+\\s+){0,3}?${CREED}\\b(?!\\s+(?:school|education|values|owned))`),
  rx(`\\b${CREED}\\s+(?:only|preferred)\\b`), rx(`^religion\\s*[:–-]\\s*${CREED}`), /^(?:(?:must|should) be\s+|be\s+)?(?:an?\s+)?god[- ]fearing(?:\s+(?:person|individual|candidate|lady|man|woman))?$/i,
];
/** A church or mosque may ask for its own faith: that is the work. A government ministry or a mission hospital is an employer like any other. */
const FAITH_BODY = /\b(?:church(?:es)?|ministries|mosque|islamic|christian|gospel|diocese|cathedral|chapel|chaplain\w*|pastor|imam|priest|bible|evangel\w*|worship)\b/i;
const TRIBE = '(?:bemba|tonga|lozi|ngoni|nyanja|chewa|lunda|luvale|kaonde|nsenga|tumbuka|namwanga|lala|lenje|ila|mambwe|bisa|ushi)s?';
const OTHER = [
  /\bby tribe\b/i, /\btribe\s*[:–-]\s*\w+/i, /\b(?:must|should) (?:be|belong)[^;]{0,20}\btrib(?:e|al)\b/i, rx(`^(?:(?:must|should) be\\s+(?:an?\\s+)?|be\\s+|preferably\\s+|no\\s+|only\\s+)${TRIBE}(?:\\s+only)?$`), rx(`^${TRIBE}(?:\\s+people)?\\s+only$`),
  /^(?:(?:must|should) be\s+|be\s+)?(?:an?\s+)?(?:good[- ]looking|beautiful|attractive|pretty|handsome|slim|(?:light|fair)[- ]skinned)(?:\s+(?:lad(?:y|ies)|girls?|wom[ae]n|females?|m[ae]n|person|candidate)\b.*|\s+and(?!.*\b(?:salary|pay|package|benefits|rates?|design\w*)\b).*)?$/i, /\b(?:must|should) be (?:good[- ]looking|beautiful|attractive|slim|(?:light|fair)[- ]skinned)\b/i,
  /\b(?:must|should) (?:be|test|not be)\s+hiv[- ](?:negative|positive|free|tested)\b/i, /^(?:be\s+)?hiv[- ]negative$/i, /\bhiv status\s*[:–-]\s*negative/i, /\b(?:must|should|required to) (?:undergo|take|have|bring|submit)\s+(?:an?\s+)?(?:negative\s+)?hiv test\b(?! kit)/i, /\bnegative hiv test\b/i,
  /\bno (?:pregnant|disabled) (?:wom[ae]n|people|persons?|applicants?|candidates?)\b/i, /\b(?:must|should) not be pregnant\b/i, /^not pregnant$/i,
];

const MARK = /^(?:[\s\-–—*•·●▪◦➢➤►✓✔✅→#>_~]+|\(?[a-z0-9]{1,2}[).]\s+)+/iu;
const tidy = (text: string) => text.replace(/[*_`]{1,3}/g, '').replace(MARK, '').replace(/\s+/g, ' ').replace(/[\s.;,!]+$/u, '').trim();
const any = (list: RegExp[], text: string) => list.some((pattern) => pattern.test(text));

const PERSONAL = rx(`\\b(?:${WHO}|age[ds]?|under|below|candidates?|applicants?)\\b`);
const TITLE_AGE = rx(`\\b(?:below|under)\\s+${A}(?:\\s*(?:years|yrs))?\\)?$|\\baged?\\s+${A}${TO}${A}\\b|\\b${A}${TO}${A}\\s*(?:years|yrs)\\b(?!\\s*(?:of\\s+)?(?:old )?(?:children|experience|program))`);

function demand(line: string, faithBody: boolean): boolean {
  // "must" aimed at the applicant wins over a line that starts by describing the work.
  if (SERVING.test(line) && !/\b(?:applicants?|candidates?|you) (?:must|should) be\b/i.test(line)) return false;
  const both = BOTH.test(line);
  const clauses = [...new Set([line, ...line.split(/\s*[,:]\s+|\s+[-–—]\s+|\s+and\s+(?=(?:(?:must|should)\s+)?be\b)/u)].map((part) => part.trim().replace(/^be (?=\w)/i, 'must be ')))].filter(Boolean);
  const personal = PERSONAL.test(line);
  // "Women, youth and people with disabilities are encouraged to apply" welcomes; only a firm demand beside it counts.
  const welcoming = WELCOME.test(line) && !/\bonly\b/i.test(line);
  return clauses.some((clause) => {
    const part = clause !== line;
    if (welcoming && (WELCOME.test(clause) || !part)) return false;
    const firm = !welcoming || /\b(?:must|should) be\b/i.test(clause);
    if (!both && firm && any(SEX, clause)) return true;
    // "Must not be below 21" is a lowest age, and "a Zambian citizen aged" is still about age.
    const aged = clause.replace(BOTH, 'people').replace(/\bnot (?:be )?(?:aged? )?(?:below|under|younger than|less than)\b/gi, 'at least').replace(/\b(?:an? )?zambians?(?: citizens?| nationals?)?\b/gi, '').replace(/\s+/g, ' ').trim();
    if (!THING.test(part ? line : clause) && !SERVED.test(line) && (any(AGE, aged) || (firm && any(YOUNG, aged)))) return true;
    // One word on its own, "single" or "married", inside a list means the person only when the list is about the person.
    if (any(MARRIAGE, clause) && !(part && !personal && /^\w+$/.test(clause))) return true;
    if (!faithBody && any(FAITH, clause)) return true;
    return any(OTHER, clause);
  });
}

/** How a job Levav found by itself is held for an admin; the words that raised the doubt follow. */
export const HELD = 'HELD_OPEN_TO_ALL: ';

/** The words that shut people out, or null when the work is open to everyone who can do it. */
export function shutsPeopleOut(job: Advert): string | null {
  const title = tidy(job.title.replace(/[*_`]/g, ''));
  if (!BOTH.test(title) && ((!TITLE_WORK.test(title) && any(SEX_TITLE, title)) || SEXED_TITLE.test(title))) return title;
  if (TITLE_AGE.test(title) && !SERVED.test(title)) return title;
  const faithBody = FAITH_BODY.test(`${job.employerName ?? ''} ${title}`);
  const text = [job.description, job.requirements, ...(job.skills ?? [])].filter(Boolean).join('\n');
  for (const raw of text.split(/\n|(?<=[.;!?])\s+|\s*[•●▪➢✓✔]\s*/u)) {
    const line = tidy(raw.slice(0, 600));
    if (line && demand(line, faithBody)) return line.slice(0, 120);
  }
  return null;
}

/** The same question of a whole web page, where menus and neighbouring jobs are mixed in: a short bare line there is not the advert speaking. */
export function pageShutsPeopleOut(page: { title: string; employerName?: string | null; text: string }): string | null {
  const spoken = page.text.split('\n').filter((line) => line.trim().split(/\s+/).length > 4 || /\b(?:must|should|only|strictly|sex|gender|aged?)\b|\d/i.test(line));
  const found = shutsPeopleOut({ title: '', employerName: `${page.employerName ?? ''} ${page.title}`, description: spoken.join('\n') });
  return found;
}
