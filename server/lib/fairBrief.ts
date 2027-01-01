// PDR-0072: an employer may describe the work and what it needs. Words about who the person is (age, sex, marriage,
// children, faith, tribe, looks or disability) are taken out before anything is read or matched, and the employer is shown which.
// Each pattern needs the words to describe the person wanted, because "female ward" and "Catholic school" are workplaces.
const WORK_AFTER = String.raw`(?!\s+(?:and\s+(?:fe)?male\s+)?(?:wards?|patients?|clients?|prisoners?|inmates?|toilets?|clothing|clothes|wear|fashion|hostels?|dormitor\w+|learners?|students?|health|reproductive|football|team|section)\b)`;
const FAITH_AFTER = String.raw`(?!\s+(?:schools?|education|organi[sz]ations?|church|mission|hospitals?|colleges?|ngos?|studies|counsell\w+|media|radio|charit\w+|values)\b)`;
const YEARS_OLD = String.raw`\s*(?:years?|yrs?)?\s*(?:old|of age)\b`;
const PERSON = String.raw`(?:lady|gentleman|woman|man|girl|boy|guy)`;
const UNFAIR = [
  String.raw`\b(?:between\s+)?\d{2}\s*(?:-|–|to|and)\s*\d{2}${YEARS_OLD}`, String.raw`\bage[sd]?\b\s*(?:range|limit|group)?\s*:?\s*(?:is\s+|of\s+)?(?:between|from|below|under|over|above)?\s*\d{2}(?:\s*(?:-|–|to|and)\s*\d{2})?(?:\s*(?:years?|yrs?)(?:\s*(?:old|of age))?)?`,
  String.raw`\b(?:below|under|over|above|(?:not|no) (?:older|more) than|younger than|older than|maximum|at most|at least)?\s*\d{2}${YEARS_OLD}`, String.raw`\b(?:below|under|younger than|not older than) (?:the age of )?\d{2}\s*(?:years?|yrs?)\b(?!\s*(?:of\s+)?(?:\w+\s+)?(?:experience|service))`,
  String.raw`\b(?:young|youthful|elderly|mature)(?=\s+(?:and\s+\w+\s+)?(?:${PERSON}|person|candidate|applicant|graduate|talent|professional|energetic|vibrant|dynamic)s?\b)`, String.raw`\byouth(?:s|ful)?\s+(?:only|preferred)\b`,
  String.raw`\b(?:fe)?males?\b(?!-)${WORK_AFTER}`, String.raw`\b(?:ladies|gentlemen|women|men|girls|boys)\s+(?:only|preferred|are preferred)\b`, String.raw`(?<=\b(?:an?|the|need|want|for|young|decent|mature|single|married|smart|honest|hardworking|hard-working|energetic|nice|good|presentable)\s+)${PERSON}\b(?!['’-])`,
  String.raw`\b(?:single|married|unmarried|divorced|widowed)\b(?=\s*(?:$|[,.;]|or\b|and\b|with\b|(?:person|candidate|applicant|${PERSON})s?\b|preferred|only))(?!\s+and\s+(?:double|multi))`, String.raw`\b(?:without|with no|no|has no|have no) (?:children|kids)\b(?!\s+(?:under|over|in|at|left))`, String.raw`\b(?:not\s+)?pregnant\b(?!\s+(?:women|mothers|patients|clients))`,
  String.raw`\b(?:born[- ]again\s+)?(?:christian|muslim|catholic|hindu|pentecostal|adventist|sda|jehovah['’]?s witness)s?\b${FAITH_AFTER}`, String.raw`\bborn[- ]again\b`,
  String.raw`\b(?:from (?:the )?)?(?:bemba|tonga|lozi|ngoni|nyanja|chewa|lunda|luvale|kaonde|nsenga|tumbuka|namwanga|lala|lenje|ila|mambwe)s?\s+(?:tribe|people only|by tribe|only|by birth)\b`, String.raw`\b(?:any |same |my )?tribe\b`,
  String.raw`\b(?:attractive|beautiful|good[- ]looking|pretty|handsome|slim|light[- ]skinned|fair[- ]skinned)\b(?!\s+(?:\w+\s+)?(?:designs?|displays?|websites?|salary|package|content|graphics|layouts?|food|flowers|gardens?|homes?))`, String.raw`\b(?:able[- ]bodied|not disabled|no disabilit(?:y|ies)|without (?:a |any )?disabilit(?:y|ies)|hiv[- ]negative)\b`,
].map((one) => new RegExp(one, 'giu'));

export function fairBrief(text: string): { text: string; leftOut: string[] } {
  const leftOut = new Map<string, string>();
  let out = text;
  for (const one of UNFAIR) out = out.replace(one, (found) => { const words = found.trim(); if (words) leftOut.set(words.toLowerCase(), words); return ' '; });
  return { text: out.replace(/[ \t]{2,}/g, ' ').replace(/ +([,.;])/g, '$1').trim(), leftOut: [...leftOut.values()].slice(0, 12) };
}
export const isFair = (text: string) => fairBrief(text).leftOut.length === 0;
