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
  /** The page host adverts are filed under, so one advert never has two addresses. */
  host: string;
}
export interface BoardJob {
  url: string;
  title: string;
  place: string;
  zambian: boolean;
  /** Only when the data itself names the employer. */
  employer: string | null;
  /** The last day to apply, only when the data has a field for it. */
  deadline: string | null;
  text: string;
}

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
      const company = slug(first);
      if (!company || company === 'embed') return null;
      const jobId = second === 'jobs' && /^\d{1,20}$/.test(third) ? third : null;
      const base = `https://boards-api.greenhouse.io/v1/boards/${company}/jobs`;
      return { system: 'greenhouse', company, jobId, host: 'job-boards.greenhouse.io', dataUrl: jobId ? `${base}/${jobId}` : base };
    }
    case 'jobs.lever.co':
    case 'jobs.eu.lever.co': {
      const company = slug(first);
      if (!company) return null;
      const jobId = /^[0-9a-f-]{36}$/i.test(second) ? second : null;
      const base = `https://${url.hostname === 'jobs.eu.lever.co' ? 'api.eu.lever.co' : 'api.lever.co'}/v0/postings/${company}`;
      return { system: 'lever', company, jobId, host: url.hostname, dataUrl: jobId ? `${base}/${jobId}` : `${base}?mode=json` };
    }
    case 'jobs.smartrecruiters.com':
    case 'careers.smartrecruiters.com': {
      const company = slug(first);
      if (!company) return null;
      const jobId = second.match(/^(\d{6,24})(?:-|$)/)?.[1] ?? null;
      const base = `https://api.smartrecruiters.com/v1/companies/${company}/postings`;
      return { system: 'smartrecruiters', company, jobId, host: 'jobs.smartrecruiters.com', dataUrl: jobId ? `${base}/${jobId}` : `${base}?country=zm&limit=100` };
    }
    case 'apply.workable.com': {
      const company = slug(first);
      if (!company || company === 'api' || company === 'j') return null;
      const jobId = second === 'j' && /^[A-Z0-9]{6,20}$/i.test(third) ? third.toUpperCase() : null;
      // One address serves the whole board; one advert is picked out of it.
      const base = `https://apply.workable.com/api/v1/widget/accounts/${company}`;
      return { system: 'workable', company, jobId, host: url.hostname, dataUrl: jobId ? `${base}?details=true` : base };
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
  if (value === null || value === undefined || value === '') return null;
  // There is a deadline, but not one that can be read: say so, so that a person looks.
  if (Number.isNaN(at.getTime()) || !/^\d{4}-\d{2}-\d{2}/.test(str(value)) || new Date(`${str(value).slice(0, 10)}T00:00:00Z`).toISOString().slice(0, 10) !== str(value).slice(0, 10)) return 'unclear';
  // A date with no time is already a day.
  if (/^\d{4}-\d{2}-\d{2}$/.test(str(value))) return str(value);
  return new Date(at.getTime() + 2 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

const TOWNS = new Set(('lusaka,kitwe,ndola,kabwe,chingola,mufulira,livingstone,luanshya,kasama,chipata,solwezi,mongu,chililabombwe,choma,mazabuka,kafue,kapiri mposhi,monze,mpika,'
  + 'petauke,kalulushi,mkushi,chongwe,kalumbila,mansa,kaoma,siavonga,chinsali,nakonde,mbala,lundazi,kalomo,sesheke,mumbwa,samfya,mwinilunga,isoka,mungwi,senanga,kabompo,chirundu,chibombo,copperbelt').split(','));
const NEUTRAL = new Set(['', 'remote', 'hybrid', 'on-site', 'onsite', 'central', 'eastern', 'northern', 'southern', 'western', 'north-western', 'northwestern', 'luapula', 'muchinga', 'zm']);
/**
 * A country given as data decides. Otherwise every part of the place must be Zambian, so "Choma, Japan" and
 * "Lusaka Street, Pretoria" are not. A job with no place counts when the employer's own name says Zambia.
 */
function isZambian(place: string, country: string, employer: string | null): boolean {
  if (country) return /^(?:zm|zmb|zambia)$/i.test(country);
  const parts = place.toLowerCase().split(/[,;/|()&]|\s[-–—]\s|\sand\s|\sor\s/).map((part) => part.trim().replace(/^greater\s+/, '').replace(/\s+(?:province|district|city|office|head office|hq)$/, ''));
  if (/\bzambia\b/i.test(place) && !/\b(?:not|except|outside|excluding)\b/i.test(place)) return true;
  if (parts.some((part) => TOWNS.has(part))) return parts.every((part) => TOWNS.has(part) || NEUTRAL.has(part));
  return parts.every((part) => NEUTRAL.has(part) || part === 'africa') && /\bzambia\b/i.test(employer ?? '');
}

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

function readOne(board: Board, job: Json, boardName: string | null): BoardJob | null {
  const { system, company, host } = board;
  let id = '', title = '', place = '', country = '', type = '', body = '', deadline: string | null = null, employer: string | null = null;
  // Addresses are built from the job's number, never taken from the reply.
  let path = (code: string) => `${company}/${code}`;
  if (system === 'greenhouse') {
    id = String(job.id ?? '');
    path = (code) => `${company}/jobs/${code}`;
    title = str(job.title);
    place = str(obj(job.location).name);
    employer = str(job.company_name) || null;
    deadline = zambianDay(job.application_deadline);
    body = plain(decodeEntities(str(job.content))); // Greenhouse sends its HTML escaped.
  } else if (system === 'lever') {
    const categories = obj(job.categories);
    id = str(job.id);
    title = str(job.text);
    country = str(job.country);
    place = joined(categories.location, ...(Array.isArray(categories.allLocations) ? categories.allLocations : []));
    type = joined(categories.commitment, job.workplaceType);
    body = [str(job.descriptionPlain) || plain(job.description), ...list(job.lists).map((l) => `${str(l.text)}\n${plain(l.content)}`), str(job.additionalPlain) || plain(job.additional)].join('\n\n');
  } else if (system === 'smartrecruiters') {
    const location = obj(job.location);
    id = String(job.id ?? '');
    title = str(job.name);
    country = str(location.country);
    place = joined(location.city, location.region, country.toLowerCase() === 'zm' ? 'Zambia' : country);
    type = str(obj(job.typeOfEmployment).label);
    employer = str(obj(job.company).name) || null;
    body = Object.values(obj(obj(job.jobAd).sections)).map(obj).map((s) => `${str(s.title)}\n${plain(s.text)}`).join('\n\n');
  } else {
    const places = list(job.locations);
    id = str(job.shortcode).toUpperCase();
    path = (code) => `${company}/j/${code}/`;
    title = str(job.title);
    // A job open in several countries is kept when one of them is Zambia.
    country = [str(job.country), ...places.map((l) => str(l.country))].find((c) => /^zambia$/i.test(c)) ?? str(job.country);
    place = joined(job.city, job.state, job.country, ...places.flatMap((l) => [l.city, l.region, l.country]));
    type = str(job.employment_type);
    employer = boardName;
    body = [plain(job.description), plain(job.requirements), plain(job.benefits)].join('\n\n');
  }
  const url = `https://${host}/${path(id)}`;
  // The address must be one Levav recognises, so the advert can be read and checked again later.
  if (!title || boardFor(url)?.jobId !== id) return null;
  return {
    url, title: title.slice(0, 300), place, employer, deadline,
    zambian: isZambian(place, country, employer),
    text: document({ title, employer, place, deadline, type }, body.trim()),
  };
}

function parse(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

const rowsOf = (board: Board, data: unknown) => (board.system === 'lever' ? data : board.system === 'smartrecruiters' ? obj(data).content : obj(data).jobs);
const nameOf = (board: Board, data: unknown) => (board.system === 'workable' ? str(obj(data).name) || null : null);

/** Every job on the board that is in Zambia. Null when the reply is not the shape this system documents. */
export function boardJobs(board: Board, json: string): BoardJob[] | null {
  const data = parse(json);
  const rows = rowsOf(board, data);
  if (!Array.isArray(rows)) return null;
  const jobs = list(rows).map((row) => readOne(board, row, nameOf(board, data))).filter((job): job is BoardJob => job !== null && job.zambian);
  return [...new Map(jobs.map((job) => [job.url, job])).values()];
}

/** The advert asked for, and no other. Null when it is not in the reply. */
export function boardJob(board: Board, json: string): BoardJob | null {
  const data = parse(json);
  const row = board.system === 'workable' ? list(obj(data).jobs).find((job) => str(job.shortcode).toUpperCase() === board.jobId) : obj(data);
  const job = row ? readOne(board, row, nameOf(board, data)) : null;
  return job && boardFor(job.url)?.jobId === board.jobId ? job : null;
}

/**
 * Whether an advert is still on a board that is served as one list (Workable). It is gone only when the
 * rest of the list reads normally: a changed format, an error or an empty list is never taken as proof.
 */
export function onSharedList(board: Board, json: string): 'there' | 'gone' | 'unclear' {
  const data = obj(parse(json));
  if (!Array.isArray(data.jobs) || data.error) return 'unclear';
  const codes = list(data.jobs).map((job) => str(job.shortcode).toUpperCase());
  if (codes.includes(board.jobId ?? '')) return 'there';
  return codes.length > 0 && codes.every((code) => /^[A-Z0-9]{6,20}$/.test(code)) ? 'gone' : 'unclear';
}
