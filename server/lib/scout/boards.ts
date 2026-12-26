// PDR-0040: employers' own hiring systems. Greenhouse, Lever, SmartRecruiters and
// Workable each publish an employer's open jobs as structured data for other sites
// to read, without a key. Reading that is more exact than reading a web page: the
// title, place, deadline and apply link are the employer's own, and choosing the
// adverts needs no AI. Pure functions here; fetching stays in pipeline.ts.
import { decodeEntities, htmlToText } from './html.js';

type System = 'greenhouse' | 'lever' | 'smartrecruiters' | 'workable';
export interface Board {
  system: System;
  company: string;
  /** Set when the address is one advert. */
  jobId: string | null;
  /** Where the structured data is. */
  dataUrl: string;
}
export interface BoardJob { url: string; title: string; place: string; employer: string | null; text: string }

const SLUG = /^[A-Za-z0-9_.-]{1,100}$/;

/** Recognises an address on a supported hiring system. Null means "read it as an ordinary page". */
export function boardFor(raw: string): Board | null {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const [first = '', second = '', third = ''] = parts;
  const slug = (value: string) => (SLUG.test(value) ? value : null);
  switch (url.hostname) {
    case 'job-boards.greenhouse.io':
    case 'boards.greenhouse.io': {
      const company = slug(first === 'embed' ? url.searchParams.get('for') ?? '' : first);
      if (!company) return null;
      const jobId = second === 'jobs' && /^\d{1,20}$/.test(third) ? third : null;
      const base = `https://boards-api.greenhouse.io/v1/boards/${company}/jobs`;
      return { system: 'greenhouse', company, jobId, dataUrl: jobId ? `${base}/${jobId}` : base };
    }
    case 'jobs.lever.co':
    case 'jobs.eu.lever.co': {
      const company = slug(first);
      if (!company) return null;
      const jobId = /^[0-9a-f-]{36}$/i.test(second) ? second : null;
      const base = `https://${url.hostname === 'jobs.eu.lever.co' ? 'api.eu.lever.co' : 'api.lever.co'}/v0/postings/${company}`;
      return { system: 'lever', company, jobId, dataUrl: jobId ? `${base}/${jobId}` : `${base}?mode=json` };
    }
    case 'jobs.smartrecruiters.com':
    case 'careers.smartrecruiters.com': {
      const company = slug(first);
      if (!company) return null;
      const jobId = second.match(/^(\d{6,24})(?:-|$)/)?.[1] ?? null;
      const base = `https://api.smartrecruiters.com/v1/companies/${company}/postings`;
      return { system: 'smartrecruiters', company, jobId, dataUrl: jobId ? `${base}/${jobId}` : `${base}?country=zm&limit=100` };
    }
    case 'apply.workable.com': {
      const company = slug(first);
      if (!company || company === 'api') return null;
      const jobId = second === 'j' && /^[A-Z0-9]{6,20}$/i.test(third) ? third.toUpperCase() : null;
      // One address serves the whole board; one advert is picked out of it.
      const base = `https://apply.workable.com/api/v1/widget/accounts/${company}`;
      return { system: 'workable', company, jobId, dataUrl: jobId ? `${base}?details=true` : base };
    }
    default:
      return null;
  }
}

type Json = Record<string, unknown>;
const obj = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {});
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.map(obj) : []);
const str = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const plain = (html: unknown) => htmlToText(str(html));
const joined = (...values: unknown[]) => [...new Set(values.map(str).filter(Boolean))].join(', ');

/** A deadline given as a moment, written as the day it falls on in Zambia (UTC+2, no summer time). */
function zambianDay(value: unknown): string | null {
  const at = new Date(str(value));
  if (!str(value) || Number.isNaN(at.getTime())) return null;
  // A date with no time is already a day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(str(value))) return str(value);
  return new Date(at.getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const TOWNS = 'lusaka|kitwe|ndola|kabwe|chingola|mufulira|livingstone|luanshya|kasama|chipata|solwezi|mongu|chililabombwe|choma|mazabuka|kafue|kapiri mposhi|monze|mpika|petauke|kalulushi|mkushi|chongwe|kalumbila|copperbelt';
const ZAMBIAN = new RegExp(`\\b(?:zambia|${TOWNS})\\b`, 'i');
/** A place in Zambia, or no clear place at an employer whose own name says Zambia ("KoBold Metals Zambia", Remote). */
const inZambia = (job: { place: string; employer: string | null }) =>
  ZAMBIAN.test(job.place) || (/^(?:remote|hybrid|africa|)$/i.test(job.place) && /\bzambia\b/i.test(job.employer ?? ''));

function document(job: { title: string; employer: string | null; place: string; deadline: string | null; type: string }, body: string): string {
  return [
    job.title,
    job.employer ? `Employer: ${job.employer}` : '',
    job.place ? `Location: ${job.place}` : '',
    job.type ? `Type: ${job.type}` : '',
    job.deadline ? `Application deadline: ${job.deadline}` : '',
    '',
    body,
  ].filter((line, index) => line || index === 5).join('\n').slice(0, 40_000);
}

function readOne(system: System, company: string, job: Json, boardName: string | null): BoardJob | null {
  let url = '', title = '', place = '', type = '', body = '', deadline: string | null = null;
  let employer = boardName;
  if (system === 'greenhouse') {
    // Not absolute_url: that can be the employer's own site, where the advert cannot be recognised again.
    url = /^\d+$/.test(String(job.id)) ? `https://job-boards.greenhouse.io/${company}/jobs/${job.id}` : '';
    title = str(job.title);
    place = str(obj(job.location).name);
    employer = str(job.company_name) || boardName;
    deadline = zambianDay(job.application_deadline);
    body = plain(decodeEntities(str(job.content))); // Greenhouse sends its HTML escaped.
  } else if (system === 'lever') {
    const categories = obj(job.categories);
    url = str(job.hostedUrl);
    title = str(job.text);
    place = joined(categories.location, ...(Array.isArray(categories.allLocations) ? categories.allLocations : []), str(job.country).toUpperCase() === 'ZM' ? 'Zambia' : '');
    type = joined(categories.commitment, job.workplaceType);
    body = [str(job.descriptionPlain) || plain(job.description), ...list(job.lists).map((l) => `${str(l.text)}\n${plain(l.content)}`), str(job.additionalPlain) || plain(job.additional)].join('\n\n');
  } else if (system === 'smartrecruiters') {
    const location = obj(job.location);
    const id = str(job.id);
    url = id ? `https://jobs.smartrecruiters.com/${company}/${id}` : '';
    title = str(job.name);
    place = joined(location.city, location.region, str(location.country).toLowerCase() === 'zm' ? 'Zambia' : location.country);
    type = str(obj(job.typeOfEmployment).label);
    employer = str(obj(job.company).name) || boardName;
    body = Object.values(obj(obj(job.jobAd).sections)).map(obj).map((s) => `${str(s.title)}\n${plain(s.text)}`).join('\n\n');
  } else {
    const code = str(job.shortcode);
    const places = list(job.locations);
    url = code ? `https://apply.workable.com/${company}/j/${code}/` : '';
    title = str(job.title);
    place = joined(job.city, job.state, job.country, ...places.flatMap((l) => [l.city, l.region, l.country]));
    type = str(job.employment_type);
    body = [plain(job.description), plain(job.requirements), plain(job.benefits)].join('\n\n');
  }
  // The address must be one Levav recognises, so the advert can be read and checked again later.
  if (!title || !boardFor(url)?.jobId) return null;
  return { url, title: title.slice(0, 300), place, employer: employer || null, text: document({ title, employer: employer || null, place, deadline, type }, body.trim()) };
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

/** Every job on the board that is in Zambia. Null when the reply is not the shape this system documents. */
export function boardJobs(board: Board, json: string, sourceName: string): BoardJob[] | null {
  const data = parse(json);
  const rows = board.system === 'lever' ? data : board.system === 'smartrecruiters' ? obj(data).content : obj(data).jobs;
  if (!Array.isArray(rows)) return null;
  const name = board.system === 'workable' ? str(obj(data).name) || sourceName : sourceName;
  const jobs = list(rows).map((row) => readOne(board.system, board.company, row, name)).filter((job): job is BoardJob => job !== null && inZambia(job));
  return [...new Map(jobs.map((job) => [job.url, job])).values()];
}

/** One advert. Null when it is no longer on the board. */
export function boardJob(board: Board, json: string, sourceName: string | null): BoardJob | null {
  const data = obj(parse(json));
  const row = board.system === 'workable' ? list(data.jobs).find((job) => str(job.shortcode).toUpperCase() === board.jobId) : data;
  return row ? readOne(board.system, board.company, row, (board.system === 'workable' && str(data.name)) || sourceName) : null;
}
