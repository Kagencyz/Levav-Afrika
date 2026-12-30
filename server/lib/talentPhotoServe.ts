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
import { directoryDiscoverable, quickworkCardLive, quickworkEligible } from './talentPhoto.js';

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
  return (await canSeeTalent(talentId, viewer.userId)) ? photo : null;
}

/** Where a person's photo, work and reviews are visible to another member. The id must already be a checked UUID. */
export async function canSeeTalent(talentId: string, viewerId: string): Promise<boolean> {
  // `offered`: this person sent the viewer a QuickOffer on a task that is still open (PDR-0063).
  const [{ live = false, listed = false, offered = false } = {}] = await db.execute<{ live: boolean; listed: boolean; offered: boolean }>(
    sql`select ${quickworkCardLive(talentId, lusakaToday())} as live, ${directoryDiscoverable(talentId)} as listed,
      exists (select 1 from quickwork_offers o join quickwork_tasks k on k.id = o.task_id
        where ${quickworkEligible(talentId)} and o.talent_id = ${talentId}::uuid and o.status = 'sent' and k.status = 'open' and k.client_user_id = ${viewerId}::uuid) as offered`,
  ).then((result) => (Array.isArray(result) ? result : (result as { rows: { live: boolean; listed: boolean; offered: boolean }[] }).rows));
  if (live || offered) return true;
  if (listed) {
    const membership = await employerMembership(viewerId);
    if (membership?.verificationStatus === 'verified') return true;
  }
  return false;
}
