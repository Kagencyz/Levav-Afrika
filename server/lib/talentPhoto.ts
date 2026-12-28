/**
 * Talent photos (PDR-0035). Every upload is decoded and re-encoded here, so what we store is
 * always a small square WebP we made ourselves: hidden metadata (GPS location, camera serials)
 * is dropped, and anything that is not a real image is refused.
 */
import { createHash } from 'node:crypto';
import { sql, type SQL } from 'drizzle-orm';
import { PLEDGE_VERSION } from './pledgeVersion.js';

/** Largest upload we accept, before our own re-encoding. Phones resize first, so this is generous. */
// Kept under Vercel's ~4.5 MB request limit once base64-encoded (3 MB → 4 MB).
export const PHOTO_MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
export const PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
/** Output: 320 px square, enough for a 2x-density 160 px avatar. */
export const PHOTO_SIZE = 320;
/** Refuse decompression bombs: 40 megapixels covers any phone camera. */
const MAX_INPUT_PIXELS = 40_000_000;

export class PhotoError extends Error {
  constructor(public readonly code: 'PHOTO_TOO_LARGE' | 'PHOTO_NOT_AN_IMAGE' | 'PHOTO_TOO_SMALL') {
    super(code);
    this.name = 'PhotoError';
  }
}

export interface ProcessedPhoto {
  image: Buffer;
  sha256: string;
  bytes: number;
}

export async function processPhoto(input: Uint8Array): Promise<ProcessedPhoto> {
  if (input.byteLength > PHOTO_MAX_UPLOAD_BYTES) throw new PhotoError('PHOTO_TOO_LARGE');
  // Loaded on first use, so a problem with the native image library can only affect photo uploads,
  // never the rest of the API that imports this file.
  const { default: sharp } = await import('sharp');
  let meta: import('sharp').Metadata;
  try {
    meta = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' }).metadata();
  } catch {
    throw new PhotoError('PHOTO_NOT_AN_IMAGE');
  }
  if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) throw new PhotoError('PHOTO_NOT_AN_IMAGE');
  if ((meta.width ?? 0) < 96 || (meta.height ?? 0) < 96) throw new PhotoError('PHOTO_TOO_SMALL');
  let image: Buffer;
  try {
    image = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error', animated: false })
      .rotate() // apply the camera's orientation, then the tag is dropped with the rest of the metadata
      .resize(PHOTO_SIZE, PHOTO_SIZE, { fit: 'cover', position: 'centre' })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();
  } catch {
    throw new PhotoError('PHOTO_NOT_AN_IMAGE');
  }
  return { image, sha256: createHash('sha256').update(image).digest('hex'), bytes: image.byteLength };
}

/** Checked by Levav, pledged and an adult: may take QuickWork, with or without a card. */
export function quickworkEligible(talentId: string): SQL {
  return sql`exists (
    select 1 from talents t where t.id = ${talentId}::uuid and t.vetting_status = 'vetted'
      and exists (select 1 from pledge_signatures p where p.user_id = t.user_id and p.version = ${PLEDGE_VERSION})
      and exists (select 1 from age_confirmations c where c.user_id = t.user_id)
  )`;
}

/** The talent has a live QuickWork card, which any signed-in member can see (PDR-0033). */
export function quickworkCardLive(talentId: string, today: string): SQL {
  return sql`exists (
    select 1 from talents t
    join quickwork_availability a on a.talent_id = t.id
    where t.id = ${talentId}::uuid and t.vetting_status = 'vetted' and a.status = 'active'
      and (a.available_until is null or a.available_until >= ${today}::date)
      and exists (select 1 from pledge_signatures p where p.user_id = t.user_id and p.version = ${PLEDGE_VERSION})
      and exists (select 1 from age_confirmations c where c.user_id = t.user_id)
  )`;
}

/** The talent is in the directory, which only verified employers can browse (PDR-0021). */
export function directoryDiscoverable(talentId: string): SQL {
  return sql`exists (select 1 from talents t where t.id = ${talentId}::uuid and t.vetting_status = 'vetted' and t.open_to_employers and exists (select 1 from age_confirmations c where c.user_id = t.user_id))`;
}

/** The approved photo's version for a talents.id column, or null. For card queries. */
export const approvedPhotoSha = (talentIdColumn: unknown) =>
  sql<string | null>`(select p.sha256 from talent_photos p where p.talent_id = ${talentIdColumn} and p.status = 'approved')`;

/** The cache-busting address of a stored photo. */
export const photoUrlOrNull = (talentId: string, sha256: string | null) => (sha256 ? photoUrl(talentId, sha256) : null);
export const photoUrl = (talentId: string, sha256: string) => `/api/talent-photo/${talentId}?v=${sha256.slice(0, 16)}`;
