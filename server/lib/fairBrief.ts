// PDR-0072: an employer may describe the work and what it needs. Words about who the person is (age, sex, marriage,
// children, faith, tribe, nationality, looks, health or disability) are taken out before anything is read or matched, and the employer
// is shown which. Each pattern needs the words to describe the person wanted, because "female ward", "girls aged 10 to 19"
// and "Catholic school" are somebody's work.
const r = String.raw;
const PERSON = r`(?:lady|gentleman|woman|man|girl|boy|guy)`;
const WANTED = r`(?:person|candidate|applicant|graduate|receptionist|hostess|waitress|cashier|employee|worker|${PERSON})s?`;
const WORKPLACE = r`(?!\s+(?:[\w-]+\s+){0,2}?(?:wards?|patients?|clients?|customers?|visitors?|prisoners?|inmates?|searches|toilets?|clothing|clothes|wear|shoes|underwear|fashion|dress(?:es)?|salons?|hostels?|dormitor\w+|learners?|pupils?|students?|farmers?|participants?|beneficiaries|circumcision|condoms?|health|reproductive|football|section|perfumes?|products?|grooming|hair|condom|staff room)\b)`;
const FAITH_WORK = r`(?!\s+(?:schools?|education|organi[sz]ations?|church\w*|mission\w*|hospitals?|clinics?|colleges?|universit\w+|ngos?|studies|counsell\w+|media|radio|music|book\w*|charit\w+|relief|development|community|associations?|centres?|centers?|health|values|parish|secretariat|diocese|archdiocese|bishops?|council|aid|bank)\b)`;
const GROUP = r`(?<!\b(?:people|persons|youths?|girls|boys|children|child|learners|pupils|students|women|men|adolescents|teenagers|beneficiaries|patients|clients|adults|those|mothers)\s+(?:who are\s+)?)`;
const NOT_WORK_YEARS = r`(?!\s*(?:['’]\s*)?(?:of\s+)?(?:[\w-]+\s+){0,2}?(?:experience|service|practice|post[- ]qualification|contract|warranty))`;
const TRIBE = r`(?:bemba|tonga|lozi|ngoni|nyanja|chewa|lunda|luvale|kaonde|nsenga|tumbuka|namwanga|lala|lenje|ila|mambwe|bisa|ushi)`;
const OLD = r`\s*(?:years?|yrs?)?\s*(?:old|of age)\b`;
const HIRE = r`(?:want|need|require|prefer|seek|seeking|looking for|hire|hiring|recruit|recruiting|employ)`;
const ADULT = r`(?:1[6-9]|[2-6]\d)`;
const NATION = r`(?:zambian|malawian|zimbabwean|congolese|angolan|namibian|mozambican|tanzanian|kenyan|ugandan|rwandan|somali|ethiopian|ghanaian|nigerian|south african|botswanan|motswana|indian|chinese|lebanese|european|british|american|african|asian)`;
const PAPERS = r`(?!\s+(?:registered|licen[cs]ed|certified|qualified|trained|law|tax|labour|market|languages?|history|accounting|standards?|curriculum|cuisine|food|kwacha|speak\w*|teach\w*|translat\w*|interpret\w*|restaurants?|fashion|hair|arts?|crafts?|music|wear|attire|literature|clients?|customers?|visitors?|tourists?|investors?|compan\w+|suppliers?|business\w*|embass\w+|passport))`;
const COUNTRY = r`(?:the\s+)?(?:zambia|malawi|zimbabwe|congo|drc|angola|namibia|mozambique|tanzania|kenya|uganda|rwanda|somalia|ethiopia|ghana|nigeria|south africa|botswana|india|china|lebanon|europe|africa|asia)`;
// A language can have the same name as a people, and a job can need a language.
const SPOKEN = r`(?<!\b(?:speak\w*|languages?|fluent|fluency|translat\w*|interpret\w*)\b[^.;\n]*)`;
const UNFAIR = [
  // Age
  r`(?<=\b(?:someone|person|candidates?|applicants?|be)\s+)(?:between\s+)?${ADULT}\s*(?:-|–|to|and)\s*${ADULT}\b(?!\s*(?:%|km|hours|minutes|days|people|staff|tonn?e?s?|kg|degrees|°|litres|metres|units|items))(?:\s*(?:years?|yrs?)(?:\s*(?:old|of age))?)?${NOT_WORK_YEARS}`, r`\b${ADULT}\s*(?:-|–|to)\s*${ADULT}\s*(?:years?|yrs?)(?=\s*(?:$|[,.;]))`,
  r`\b${ADULT}\s*(?:years?\s*)?(?:and|or)\s+(?:below|under|younger)\b`, r`\b(?:not|no) older than\s+${ADULT}(?=\s*(?:$|[,.;]))`, r`\b(?:maximum|max)\s+${ADULT}\s*(?:years?|yrs?)?(?=\s*(?:$|[,.;]))`, r`\bno (?:old|elderly) (?:people|persons|men|women)\b`,
  r`${GROUP}\b(?:between\s+)?\d{2}\s*(?:-|–|to|and)\s*\d{2}${OLD}`, r`\bbetween\s+${ADULT}\s*(?:-|–|to|and)\s*${ADULT}\s*(?:years?|yrs?)\b${NOT_WORK_YEARS}`,
  r`${GROUP}\bage[sd]?\b\s*(?:range|limit|group)?\s*:?\s*(?:must be\s+|should be\s+|(?:should|must) not (?:exceed|be over|be above)\s+|is\s+|of\s+)?(?:between|from|below|under|over|above)?\s*\d{2}\b(?!\s*\+?\s*(?:days?|debt\w*|credit\w*|receiv\w*|analysis))\+?(?:\s*(?:-|–|to|and)\s*\d{2})?(?:\s*(?:years?|yrs?)(?:\s*(?:old|of age))?)?`,
  r`${GROUP}\b(?:below|under|over|above|(?:not|no) (?:older|more) than|younger than|older than|maximum|at most|at least)?\s*\b\d{2}${OLD}`, r`\b(?:below|under|younger than|not older than|not above|not over) (?:the age of )?\d{2}\s*(?:years?|yrs?)\b${NOT_WORK_YEARS}`,
  r`(?<=(?:^|[,.;:]|\bbe|\band)\s*)(?:under|below|not over|not above|younger than)\s+\d{2}(?=\s*(?:$|[,.;]))`, r`\bin (?:their|his|her|your) (?:early |mid |late )?(?:[2-5]0s|twenties|thirties|forties)\b`,
  r`\b(?:young|youthful|mature)\b(?=\s*(?:$|[,.;]|(?:and|or)\b|(?:[\w-]+\s+)?${WANTED}\b|talent\b|professionals?\b))`, r`\byouth(?:s|ful)?\s+(?:only|preferred)\b`,
  // Sex
  r`\b(?:lady|gentleman|female|male)\s+(?=${WANTED}\b)`, r`\b(?:only\s+)?(?:ladies|gentlemen|women|men|girls|boys|females|males)\s+(?:should|must|may|can)\s+(?:not\s+)?apply\b`, r`\((?:f|m|female|male)\)`,
  r`\b(?:sex|gender)\s*:?\s*(?:is\s+)?(?:f|m|female|male)\b`, r`\b(?:fe)?males?[- ]only\b`, r`\b(?:fe)?males?\b(?!-)(?!\s+and\s+(?:fe)?male\s+(?:[\w-]+\s+){0,2}?(?:wards?|patients?|clients?|searches|toilets?|visitors?|learners?))${WORKPLACE}`,
  r`\b(?:ladies|gentlemen|women|men|girls|boys)\s+(?:only|preferred|are preferred|wanted|needed)\b`, r`(?<=\b${HIRE}\s+(?:\d+\s+|two\s+|three\s+|some\s+|only\s+|young\s+)?)(?:ladies|gentlemen|women|men|girls|boys)\b(?!['’]|\s+(?:farmers?|groups?|entrepreneurs?|traders?|clubs?|empowerment|leaders?|beneficiaries))`,
  r`(?<=\b(?:an?|the|${HIRE}|for|young|decent|mature|single|married|smart|honest|hardworking|hard-working|energetic|nice|good|presentable)\s+)${PERSON}\b(?!['’-])`,
  // Marriage and children
  r`(?<!\b(?:(?<!looking )for|with|of|to|treat\w*|counsel\w*|support\w*|teach\w*|help\w*|serv\w*)\s+)\b(?:no\s+)?(?:single|unmarried|married|divorced|pregnant)\s+(?:women|ladies|people|persons|mothers?|mums?|men)\b(?!\s+(?:support|group|in|at|with|who|and))`, r`\b(?:single|married|unmarried|divorced|widowed)\b(?=\s*(?:$|[,.;]|or\b|with\b|and\s+(?!double|multi|secondary)|${WANTED}\b|preferred|only))(?!\s+and\s+(?:double|multi))`,
  r`\b(?:without|with no|no|has no|have no|(?:must|should) not have) (?:any )?(?:children|kids)\b(?!\s+(?:under|over|in|at|left))`, r`\b(?:must not be|should not be|not)\s+pregnant\b`,
  r`\bmust be (?:an? )?(?:mother|father|parent)\b`,
  // Faith
  r`\bmust (?:attend|go to|belong to) (?:an? |the )?church\b`,
  r`\b(?:born[- ]again\s+)?(?:christian|muslim|catholic|hindu|jewish|jew|rastafarian|pentecostal|adventist|sda|jehovah['’]?s witness)s?\b${FAITH_WORK}`, r`\bborn[- ]again\b`, r`\bgod[- ]fearing\b`, r`\bchurch[- ]?going\b`, r`\b(?:must be|should be) saved\b`,
  // Tribe
  r`\b(?:must be|should be|preferably|prefer|no|only|from (?:the )?)\s+(?:an?\s+)?${TRIBE}s?\b(?!\s*(?:speak|language|(?:and|or|,)\s*\w+\s+(?:speak|language)|teacher|translat|interpret|and english))(?:\s+(?:tribe|people|by tribe))?`, r`\b${TRIBE}s?\s+(?:tribe|people only|by tribe|only|by birth)\b`, r`\b${TRIBE}\s+(?=(?:[\w-]+\s+)?(?:wanted|needed|preferred)\b)`, r`\b(?:any |same |my )?tribe\b`,
  // Nationality: levav matches on talent and skill, never on where someone is from (owner, 1 Jan 2027)
  r`\b(?:no|not|only)\s+(?:foreign(?:ers?|\s+(?:nationals?|people|applicants?))|expat(?:riate)?s?|immigrants?|refugees?|${NATION}s?)\b${PAPERS}`, r`\b(?:foreigners|expat(?:riate)?s?|non-${NATION}s?)\s+(?:need not|should not|must not|may not|cannot)\s+apply\b`,
  r`\b(?:must be|should be|has to be|preferably|prefer)\s+(?:an?\s+)?(?:local\b(?=\s*(?:$|[,.;]))|${NATION}s?\b${PAPERS})(?:\s+(?:citizens?|nationals?|by birth))?`, r`\b${NATION}s?\s+(?:citizens?(?:hip)?|nationals?|nationality|only|by birth|preferred)\b(?:\s+only)?`, r`\b(?:citizens?|locals?|nationals?)\s+(?:only|preferred)\b`,
  r`\b${NATION}\s+(?=${WANTED}\b)`, r`\b(?:nationality|citizenship)\s*:?\s*(?:must be\s+|is\s+)?${NATION}\b`, r`${SPOKEN}(?<=(?:^|[,;])\s*)${NATION}s?(?=\s*(?:$|[,.;]))`,
  r`(?<=\b${HIRE}\s+(?:(?:an?|only|\d+|two|three|some)\s+){0,2})${NATION}s?\b(?!-)${PAPERS}`, r`\b${NATION}${PAPERS}\s+(?=(?:[\w-]+\s+){1,3}(?:wanted|needed|required|preferred)\b)`,
  r`\bforeign(?:ers?|\s+(?:nationals?|applicants?|people))\s+(?:(?:are\s+)?not\s+(?:allowed|accepted|wanted|considered|eligible)|only|(?:need|should|must|may|can)\s*not\s+apply)\b`,
  r`\b(?:(?:must|should)\s+)?(?:have|hold|holds|holding|with|holder of)\s+(?:an?\s+)?(?:valid\s+)?${NATION}\s+passports?\b(?!\s+(?:appl\w+|renew\w+|forms?|process\w+|matters|services?|requests?))`, r`\b${NATION}\s+passport[- ]holders?\b(?:\s+only)?`, r`\b(?:(?:must|should)\s+(?:have|hold)\s+(?:an?\s+)?)?green\s+nrc\b(?:\s+(?:holders?|only))*`,
  r`\b${NATION}s?\s+(?:are\s+|is\s+)(?:strongly\s+)?(?:preferred|required|wanted|needed)\b`, r`\b(?:(?:must|should)\s+be\s+)?(?:an?\s+)?(?:citizens?|nationals?)\s+of\s+${COUNTRY}\b(?:\s+only)?`, r`\bfrom\s+${COUNTRY}\s+only\b`,
  r`\b${NATION}\s+(?:or|and)\s+${NATION}s?\b${PAPERS}(?=\s+[\w-]+)`, r`(?:\b(?:do|does|will|can)\s*(?:not|n['’]t)|\bnever)\s+(?:hire|employ|accept|consider|take|want)\s+(?:any\s+)?(?:foreign(?:ers?|\s+nationals?)|expat(?:riate)?s?|${NATION}s?)\b${PAPERS}`,
  r`(?<=(?:^|[.,;]\s*|\ban?\s+))${NATION}${PAPERS}\s+(?=(?!farmer|partner|user|consumer|teacher|supplier|customer|investor|dollar|paper|order|border|water|flower|number|weather)[a-z]+(?:er|or|ant|ist)\b)`,
  // Looks, health and disability
  r`\b(?:attractive|beautiful|good[- ]looking|pretty|handsome|slim|light[- ]skinned|fair[- ]skinned)\b(?=\s*(?:$|[,.;]|(?:and|or)\b|(?:[\w-]+\s+)?${WANTED}\b))`, r`\b(?:able[- ]bodied|hiv[- ](?:negative|positive only)|no disabilit(?:y|ies)|without (?:a |any )?disabilit(?:y|ies)|(?:must |should )?not (?:be )?(?:disabled|deaf|blind|albino|epileptic))\b`, r`\bno (?:people|persons|one) with (?:an? |any )?disabilit(?:y|ies)\b`, r`\bno\s+(?:disabled|albinos?|epilep\w+|deaf|blind|hiv|wheelchair\w*)\b(?:\s+(?:people|persons|positive))*`,
].map((one) => new RegExp(one, 'giu'));

export function fairBrief(text: string): { text: string; leftOut: string[] } {
  const leftOut = new Map<string, string>();
  const note = (found: string) => { const words = found.trim().replace(/^[,.;:]\s*/, ''); if (words) leftOut.set(words.toLowerCase(), words); };
  let out = text.replace(/\bsales[- ]?(?:girl|lady|boy)(s?)\b/giu, (found, many: string) => { note(found); return `salesperson${many}`; });
  for (const one of UNFAIR) out = out.replace(one, (found) => { note(found); return ' '; });
  return { text: out.replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;])/g, '$1').trim(), leftOut: [...leftOut.values()].slice(0, 12) };
}

const WHO = new Set(`mother father mum dad parent wife husband spouse married single divorced widow widowed widower unmarried child children kid kids son sons daughter daughters pregnant pregnancy family
lady ladies woman women man men girl girls boy boys gentleman gentlemen guy female females male males gender sex young old youth youthful elderly age aged mature
hiv aids arv arvs positive negative epilepsy epileptic wheelchair deaf blind disabled disability albino albinism diabetic diabetes asthma asthmatic able bodied healthy health condition
church member christian christians muslim catholic hindu jewish jew adventist pentecostal god fearing born again saved believer religion religious faith prayer tribe tribal zambian zambians foreign foreigner foreigners expatriate local locals nationality citizen citizenship passport attractive beautiful handsome pretty slim`.split(/\s+/));
const FILLER = new Set('a an the of in with for to and or is be am i my has have no not must should living lives only user person people'.split(' '));
/** For one item in the list: false when it is unfair, or when nothing but words about who a person is would be left to match. */
export const isFair = (term: string) => fairBrief(term).leftOut.length === 0 && term.toLowerCase().split(/[^\p{L}\p{N}+#]+/u).some((word) => word && !WHO.has(word) && !FILLER.has(word));
