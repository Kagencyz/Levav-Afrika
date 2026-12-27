/** A certificate photo (PDR-0054), always re-made here: readable, small, and without the location and camera details a phone adds. */
import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { educationProofs, talentEducation, talents } from '../../db/schema.js';

const MAX_SIDE = 1800;
const MIN_SIDE = 500;
const MAX_INPUT_PIXELS = 40_000_000;
/** Also a check on the table. */
const MAX_STORED_BYTES = 1_500_000;

export class CertificateError extends Error {
  constructor(public readonly code: 'CERT_NOT_AN_IMAGE' | 'CERT_TOO_SMALL' | 'CERT_TOO_LARGE') { super(code); this.name = 'CertificateError'; }
}

export async function processCertificate(input: Uint8Array): Promise<{ image: Buffer; sha256: string }> {
  // Loaded on first use, as in talentPhoto.ts: a fault in the image library must not stop the rest of the API.
  const { default: sharp } = await import('sharp');
  const options = { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error', animated: false } as const;
  let image: Buffer;
  try {
    const meta = await sharp(input, options).metadata();
    if (!meta.format || !['jpeg', 'png', 'webp'].includes(meta.format)) throw new CertificateError('CERT_NOT_AN_IMAGE');
    // Too few pixels to read the name and the school.
    if (Math.max(meta.width ?? 0, meta.height ?? 0) < MIN_SIDE) throw new CertificateError('CERT_TOO_SMALL');
    image = await sharp(input, options).rotate().resize(MAX_SIDE, MAX_SIDE, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 74, effort: 4 }).toBuffer();
  } catch (error) {
    throw error instanceof CertificateError ? error : new CertificateError('CERT_NOT_AN_IMAGE');
  }
  if (image.byteLength > MAX_STORED_BYTES) throw new CertificateError('CERT_TOO_LARGE');
  return { image, sha256: createHash('sha256').update(image).digest('hex') };
}

/** The member's name and the words on the entry are still the ones that were compared with the certificate. */
export const sameClaim = sql<boolean>`(${educationProofs.claim} = jsonb_build_object('name', (select ${talents.name} from ${talents} where ${talents.id} = ${talentEducation.talentId}), 'institution', ${talentEducation.institution}, 'qualification', ${talentEducation.qualification}, 'fieldOfStudy', ${talentEducation.fieldOfStudy}, 'startYear', ${talentEducation.startYear}, 'endYear', ${talentEducation.endYear}))`;
/** When an admin saw the certificate for this entry, or null. An edit to the entry or the name makes it null again. */
export const certificateSeenAt = sql<string | null>`case when ${educationProofs.status} = 'seen' and ${sameClaim} then ${educationProofs.reviewedAt} end`;

type Runner = Pick<typeof db, 'execute'>;
/** One change at a time to a member's certificates and the entries they belong to. Take it before reading either. */
export const lockCertificates = (tx: Runner, userId: string) => tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`certificate:${userId}`}))`);
/** After an edit to an entry or the name, a waiting picture no longer has anything to be compared with, so it is deleted. */
export const clearLapsedCertificates = (tx: Runner, userId: string) => tx.execute(sql`
  update ${educationProofs} set image = null, sha256 = null, status = 'removed', updated_at = now()
  from ${talentEducation}
  where ${talentEducation.id} = ${educationProofs.educationId} and ${educationProofs.userId} = ${userId}::uuid and ${educationProofs.status} = 'pending'
    and (${talentEducation.archivedAt} is not null or not ${sameClaim})`);

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** The waiting picture, for the member who sent it and for admins. Never for employers or other members. */
export async function certificateFor(educationId: string, viewer: { userId: string; accessLevel?: string } | null): Promise<Buffer | null> {
  if (!viewer || !UUID.test(educationId)) return null;
  const [row] = await db.select({ image: educationProofs.image, owner: educationProofs.userId }).from(educationProofs).where(and(eq(educationProofs.educationId, educationId), eq(educationProofs.status, 'pending'))).limit(1);
  return row?.image && (row.owner === viewer.userId || viewer.accessLevel === 'admin') ? row.image : null;
}
