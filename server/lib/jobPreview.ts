import { and, eq } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { jobs } from '../../db/schema.js';
import { WORDS } from './cv/words.js';
import { publiclyVisible } from './jobsQuery.js';
import { SITE } from './publicPages.js';

/** The same list as in vercel.json: apps that show a card for a shared link. Search engines run the page itself. */
const PREVIEWERS = /WhatsApp|facebookexternalhit|Facebot|Twitterbot|LinkedInBot|Slackbot|TelegramBot|Discordbot|SkypeUriPreview/;
export const wantsPreview = (userAgent: string | undefined) => PREVIEWERS.test(userAgent ?? '');

const safe = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (text: string, words: Record<string, string>) => text.replace(/\{(\w+)\}/g, (_all, name: string) => words[name] ?? '');

/** A small page with only what the card needs. Nothing for a job the public cannot see. */
export async function jobPreview(id: string): Promise<string | null> {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
  const [job] = await db.select({ id: jobs.id, title: jobs.title, employer: jobs.employerName, city: jobs.city, province: jobs.province, country: jobs.country }).from(jobs).where(and(eq(jobs.id, id), publiclyVisible(new Date()))).limit(1);
  if (!job) return null;
  const words = { title: job.title, employer: job.employer, place: job.city ?? job.province ?? job.country };
  const title = safe(fill(WORDS['seo.job.title'], words));
  const description = safe(fill(WORDS['seo.job.description'], words));
  const url = `${SITE}/jobs/${job.id}`;
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${title}</title><meta name="description" content="${description}"><meta property="og:site_name" content="Levav"><meta property="og:type" content="website"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:url" content="${url}"><meta property="og:image" content="${SITE}/icon-512.png"><meta name="twitter:card" content="summary"><link rel="canonical" href="${url}"></head><body><h1>${title}</h1><p>${description}</p></body></html>`;
}
