/**
 * Serving a stored talent photo. Signed-in only. Others see an approved photo exactly where the
 * person's card is visible to them: a live QuickWork card (any signed-in member) or the talent
 * directory (verified employers only). The owner and admins also see a pending or rejected photo.
 * Every refusal is the same 404, so the endpoint never says whether a photo exists.
 */
import { and, eq, sql } from 'drizzle-orm';
import { db } from '../../db/connection.js';
import { talentPhotos, talents } from '../../db/schema.js';
import { employerMembership } from './access.js';
import { lusakaToday } from './lusakaDate.js';
import { directoryDiscoverable, quickworkCardLive } from './talentPhoto.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface Viewer {
  userId: string;
  accessLevel?: string;
}

export async function photoForViewer(talentId: string, viewer: Viewer | null): Promise<{ image: Buffer; sha256: string } | null> {
  if (!viewer || !UUID.test(talentId)) return null;
  const [row] = await db
    .select({ image: talentPhotos.image, sha256: talentPhotos.sha256, status: talentPhotos.status, ownerId: talents.userId })
    .from(talentPhotos)
    .innerJoin(talents, eq(talents.id, talentPhotos.talentId))
    .where(and(eq(talentPhotos.talentId, talentId), sql`${talentPhotos.status} <> 'removed'`))
    .limit(1);
  if (!row?.image || !row.sha256) return null;
  const photo = { image: row.image, sha256: row.sha256 };
  if (row.ownerId === viewer.userId || viewer.accessLevel === 'admin') return photo;
  if (row.status !== 'approved') return null;
  const [{ live = false, listed = false } = {}] = await db.execute<{ live: boolean; listed: boolean }>(
    sql`select ${quickworkCardLive(talentId, lusakaToday())} as live, ${directoryDiscoverable(talentId)} as listed`,
  ).then((result) => (Array.isArray(result) ? result : (result as { rows: { live: boolean; listed: boolean }[] }).rows));
  if (live) return photo;
  if (listed) {
    const membership = await employerMembership(viewer.userId);
    if (membership?.verificationStatus === 'verified') return photo;
  }
  return null;
}
