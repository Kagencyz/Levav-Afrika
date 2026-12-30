/** What a client can see before hiring on QuickWork: pictures of work, and reviews of paid bookings (PDR-0067). */
import { createHash } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { quickworkWorkSamples, talents } from '../../db/schema.js';
import { canSeeTalent, type Viewer } from './talentPhotoServe.js';

export const MAX_SAMPLES = 6;
const MAX_INPUT_PIXELS = 40_000_000;
const SIDE = 1280;
const THUMB = 320;
const MIN_SIDE = 300;
/** The table refuses anything larger. */
const MAX_STORED_BYTES = 700_000;
const MAX_THUMB_BYTES = 80_000;

export class SampleError extends Error {
  constructor(public readonly code: 'WORK_NOT_AN_IMAGE' | 'WORK_TOO_SMALL' | 'WORK_TOO_LARGE') { super(code); this.name = 'SampleError'; }
}

/** Always a picture we made ourselves: anything that is not an image is refused, and location and camera details are dropped. */
export async function processSample(input: Uint8Array): Promise<{ image: Buffer; thumb: Buffer; sha256: string }> {
  // Loaded on first use, as in talentPhoto.ts: a fault in the image library must not stop the rest of the API.
  const { default: sharp } = await import('sharp');
  const options = { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error', animated: false } as const;
  try {
    const meta = await sharp(input, options).metadata();
    if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) throw new SampleError('WORK_NOT_AN_IMAGE');
    if (Math.min(meta.width ?? 0, meta.height ?? 0) < MIN_SIDE) throw new SampleError('WORK_TOO_SMALL');
    const full = (quality: number) => sharp(input, options).rotate().resize(SIDE, SIDE, { fit: 'inside', withoutEnlargement: true }).webp({ quality, effort: 4 }).toBuffer();
    let image = await full(76);
    if (image.byteLength > MAX_STORED_BYTES) image = await full(50);
    const square = (quality: number) => sharp(input, options).rotate().resize(THUMB, THUMB, { fit: 'cover', position: 'centre' }).webp({ quality, effort: 4 }).toBuffer();
    let thumb = await square(72);
    if (thumb.byteLength > MAX_THUMB_BYTES) thumb = await square(40);
    if (image.byteLength > MAX_STORED_BYTES || thumb.byteLength > MAX_THUMB_BYTES) throw new SampleError('WORK_TOO_LARGE');
    return { image, thumb, sha256: createHash('sha256').update(image).digest('hex') };
  } catch (error) {
    throw error instanceof SampleError ? error : new SampleError('WORK_NOT_AN_IMAGE');
  }
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The owner and admins see any picture that is still there. Others see an approved one, wherever they can see that person's photo. */
export async function sampleForViewer(id: string, size: 'thumb' | 'full', viewer: Viewer | null): Promise<{ image: Buffer; sha256: string } | null> {
  if (!viewer || !UUID.test(id)) return null;
  const [row] = await db
    .select({ talentId: quickworkWorkSamples.talentId, ownerId: talents.userId, status: quickworkWorkSamples.status, sha256: quickworkWorkSamples.sha256, image: size === 'thumb' ? quickworkWorkSamples.thumb : quickworkWorkSamples.image })
    .from(quickworkWorkSamples)
    .innerJoin(talents, eq(talents.id, quickworkWorkSamples.talentId))
    .where(eq(quickworkWorkSamples.id, id))
    .limit(1);
  if (!row?.image || row.status === 'removed') return null;
  const picture = { image: row.image, sha256: row.sha256 };
  if (row.ownerId === viewer.userId || viewer.accessLevel === 'admin') return picture;
  return row.status === 'approved' && (await canSeeTalent(row.talentId, viewer.userId)) ? picture : null;
}

export const sampleUrls = (id: string, sha256: string) => {
  const url = `/api/work-sample/${id}?v=${sha256.slice(0, 16)}`;
  return { url, thumbUrl: `${url}&size=thumb` };
};

export interface Standing { jobs: number; reviews: number; rating: number | null }

/**
 * Paid bookings, reviews and the rating, worked out from the rows each time and never stored. The rating is the
 * average of the three 1–5 answers, and each client counts once however many bookings they made (PDR-0033 §8).
 * In a query on one table alone, pass the id itself: a column would be written without its table's name.
 */
export const standingOf = (talentId: unknown) => sql<Standing>`(select jsonb_build_object(
  'jobs', (select count(*) from quickwork_bookings past where past.talent_id = ${talentId} and past.status = 'paid'),
  'reviews', coalesce(sum(byclient.n), 0),
  'rating', round(avg(byclient.points), 1))
  from (select count(*) as n, avg((r.quality + r.communication + r.initiative) / 3.0) as points
    from quickwork_reviews r where r.talent_id = ${talentId} and r.status = 'shown' group by r.client_user_id) byclient)`;

/** The newest approved pictures, for a card. */
export const cardSamples = (talentId: unknown) => sql<{ id: string; title: string; sha: string }[]>`(select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'sha', s.sha256)), '[]'::jsonb)
  from (select id, title, sha256 from quickwork_work_samples w where w.talent_id = ${talentId} and w.status = 'approved' order by w.created_at desc, w.id limit 3) s)`;
export const withUrls = (samples: { id: string; title: string; sha: string }[]) => samples.map(({ sha, ...sample }) => ({ ...sample, ...sampleUrls(sample.id, sha) }));
