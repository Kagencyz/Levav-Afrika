/**
 * PDR-0035 against a real, fully migrated Postgres as `levav_app`: a talent uploads their own
 * photo; it is re-encoded (no metadata), waits for an admin, and is then shown only where the
 * person's card is visible — QuickWork to any signed-in member, the directory to verified
 * employers. Removing it clears the bytes. Every refusal from the photo address is a 404.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import sharp from 'sharp';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);

vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  const pool = new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' });
  return { db: drizzle(pool, { schema }), __pool: pool };
});

import { photoRouter } from './photo.js';
import { quickworkRouter } from './quickwork.js';
import { talentRouter } from './talent.js';
import { photoForViewer } from '../lib/talentPhotoServe.js';
import { PLEDGE_VERSION } from '../lib/pledgeVersion.js';

type Person = { userId: string; email: string; accessLevel: 'standard' | 'admin' };
const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);

async function person(key: string, opts: { talent?: 'vetted' | 'pending'; pledged?: boolean; open?: boolean; accessLevel?: 'admin' } = {}): Promise<Person & { talentId?: string }> {
  const email = `ph-${key}-${tag}@example.com`;
  const { rows } = await admin!.query<{ id: string }>(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email]);
  const id = rows[0]!.id;
  let talentId: string | undefined;
  if (opts.talent) {
    const t = await admin!.query<{ id: string }>(
      `insert into public.talents (user_id, name, phone, vetting_status, open_to_employers) values ($1, $2, '+260 977 000111', $3, $4) returning id`,
      [id, `Talent ${key}`, opts.talent, opts.open ?? false],
    );
    talentId = t.rows[0]!.id;
  }
  if (opts.pledged ?? !opts.talent) await admin!.query(`insert into public.pledge_signatures (user_id, version, signed_name) values ($1, $2, 'Test Person')`, [id, PLEDGE_VERSION]);
  return { userId: id, email, accessLevel: opts.accessLevel ?? 'standard', talentId };
}

async function verifiedEmployer(key: string) {
  const who = await person(key);
  const { rows } = await admin!.query<{ id: string }>(
    `insert into public.organizations (name, organization_type, verification_status) values ($1, 'company', 'verified') returning id`, [`${key} Ltd`],
  );
  await admin!.query(
    `insert into public.organization_members (organization_id, user_id, org_role, status, joined_at) values ($1, $2, 'owner', 'active', now())`, [rows[0]!.id, who.userId],
  );
  return who;
}

const photos = (who: Person | null) => photoRouter.createCaller({ user: who, session: {} });
const qw = (who: Person | null) => quickworkRouter.createCaller({ user: who, session: {} });
const directory = (who: Person | null) => talentRouter.createCaller({ user: who, session: {} });

/** A real JPEG with GPS metadata, as a phone would send. */
async function phoneJpeg(seed = 0) {
  const buffer = await sharp({ create: { width: 800, height: 600, channels: 3, background: { r: 120 + seed, g: 80, b: 40 } } })
    .jpeg()
    .withExif({ IFD0: { Make: 'TestPhone', Model: 'SecretSerial123' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '15/1 25/1 0/1' } })
    .toBuffer();
  return { mimeType: 'image/jpeg' as const, base64: buffer.toString('base64') };
}

const listing = {
  offer: `Plumbing repairs ${tag}`,
  category: 'skilled-trades' as const,
  skills: [],
  windows: [{ day: 'sat' as const, from: '09:00', to: '13:00' }],
  rate: 100,
  rateUnit: 'hour' as const,
  province: 'Lusaka' as const,
  onSite: true,
  remote: false,
};

/** Moves the last upload back in time instead of waiting out the rate limit. */
const pastRateLimit = (talentId: string) => admin!.query(`update public.talent_photos set updated_at = now() - interval '1 minute' where talent_id = $1`, [talentId]);

describe.runIf(enabled)('talent photos against Postgres as levav_app', () => {
  let qwTalent: Awaited<ReturnType<typeof person>>;
  let dirTalent: Awaited<ReturnType<typeof person>>;
  let hiddenTalent: Awaited<ReturnType<typeof person>>;
  let member: Person;
  let employer: Person;
  let reviewer: Person;

  beforeAll(async () => {
    qwTalent = await person('qw', { talent: 'vetted', pledged: true });
    dirTalent = await person('dir', { talent: 'vetted', open: true });
    hiddenTalent = await person('hidden', { talent: 'pending' });
    member = await person('member');
    employer = await verifiedEmployer('employer');
    reviewer = await person('reviewer', { accessLevel: 'admin' });
    await qw(qwTalent).saveListing(listing);
  });
  afterAll(async () => {
    await admin?.end();
  });

  it('needs a signed-in member with a talent profile', async () => {
    await expect(photos(null).upload(await phoneJpeg())).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(photos(member).upload(await phoneJpeg())).rejects.toMatchObject({ code: 'FORBIDDEN', message: 'PHOTO_NEEDS_PROFILE' });
    expect(await photos(member).mine()).toEqual({ hasProfile: false, photo: null });
    expect(await photos(hiddenTalent).mine()).toMatchObject({ hasProfile: true, cardShown: false });
    expect(await photos(qwTalent).mine()).toMatchObject({ hasProfile: true, cardShown: true });
  });

  it('stores a small square WebP with no metadata, waiting for review', async () => {
    const saved = await photos(qwTalent).upload(await phoneJpeg());
    expect(saved.status).toBe('pending');
    const { rows } = await admin!.query<{ image: Buffer; bytes: number }>(`select image, bytes from public.talent_photos where talent_id = $1`, [qwTalent.talentId]);
    const meta = await sharp(rows[0]!.image).metadata();
    expect(meta).toMatchObject({ format: 'webp', width: 320, height: 320 });
    expect(meta.exif).toBeUndefined();
    expect(rows[0]!.image.includes(Buffer.from('SecretSerial123'))).toBe(false);
    expect(rows[0]!.bytes).toBeLessThan(200_000);
  });

  it('refuses things that are not photos, and too-small images', async () => {
    const text = { mimeType: 'image/jpeg' as const, base64: Buffer.from('<svg onload=alert(1)>this is not a jpeg at all').toString('base64') };
    await expect(photos(dirTalent).upload(text)).rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'PHOTO_NOT_AN_IMAGE' });
    const tiny = (await sharp({ create: { width: 40, height: 40, channels: 3, background: '#888' } }).png().toBuffer()).toString('base64');
    await expect(photos(dirTalent).upload({ mimeType: 'image/png', base64: tiny })).rejects.toMatchObject({ code: 'BAD_REQUEST', message: 'PHOTO_TOO_SMALL' });
  });

  it('shows a pending photo only to its owner and admins, and never on cards', async () => {
    expect(await photoForViewer(qwTalent.talentId!, qwTalent)).not.toBeNull();
    expect(await photoForViewer(qwTalent.talentId!, reviewer)).not.toBeNull();
    expect(await photoForViewer(qwTalent.talentId!, member)).toBeNull();
    expect(await photoForViewer(qwTalent.talentId!, null)).toBeNull();
    const card = (await qw(member).browseTalent({})).items.find((item) => item.offer === listing.offer);
    expect(card?.photoUrl).toBeNull();
  });

  it('lets only admins review, and only the version they saw', async () => {
    const [queued] = (await photos(reviewer).adminQueue()).filter((row) => row.talentId === qwTalent.talentId);
    expect(queued).toBeDefined();
    await expect(photos(member).adminQueue()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(photos(qwTalent).adminReview({ talentId: qwTalent.talentId!, version: queued!.version, decision: 'approve' })).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(photos(reviewer).adminReview({ talentId: qwTalent.talentId!, version: 'a'.repeat(64), decision: 'approve' })).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(photos(reviewer).adminReview({ talentId: qwTalent.talentId!, version: queued!.version, decision: 'reject' })).rejects.toMatchObject({ message: 'PHOTO_NOTE_REQUIRED' });
    expect(await photos(reviewer).adminReview({ talentId: qwTalent.talentId!, version: queued!.version, decision: 'approve' })).toEqual({ status: 'approved' });
  });

  it('shows an approved QuickWork photo to any signed-in member, never to visitors', async () => {
    expect(await photoForViewer(qwTalent.talentId!, member)).not.toBeNull();
    expect(await photoForViewer(qwTalent.talentId!, null)).toBeNull();
    const card = (await qw(member).browseTalent({})).items.find((item) => item.offer === listing.offer);
    expect(card?.photoUrl).toMatch(new RegExp(`^/api/talent-photo/${qwTalent.talentId}\\?v=[0-9a-f]{16}$`));
    // Pausing the card hides the photo from others again.
    await qw(qwTalent).setListingStatus({ status: 'paused' });
    expect(await photoForViewer(qwTalent.talentId!, member)).toBeNull();
    await qw(qwTalent).setListingStatus({ status: 'active' });
  });

  it('shows an approved directory photo to verified employers only', async () => {
    await photos(dirTalent).upload(await phoneJpeg(5));
    const [queued] = (await photos(reviewer).adminQueue()).filter((row) => row.talentId === dirTalent.talentId);
    await photos(reviewer).adminReview({ talentId: dirTalent.talentId!, version: queued!.version, decision: 'approve' });
    expect(await photoForViewer(dirTalent.talentId!, employer)).not.toBeNull();
    expect(await photoForViewer(dirTalent.talentId!, member)).toBeNull();
    const found = (await directory(employer).search({ q: `Talent dir` })).items.find((item) => item.id === dirTalent.talentId);
    expect(found?.photoUrl).toMatch(/^\/api\/talent-photo\//);
  });

  it('sends a new upload back for review, and a rejection carries the note', async () => {
    await pastRateLimit(qwTalent.talentId!);
    await photos(qwTalent).upload(await phoneJpeg(9));
    expect(await photoForViewer(qwTalent.talentId!, member)).toBeNull();
    const [queued] = (await photos(reviewer).adminQueue()).filter((row) => row.talentId === qwTalent.talentId);
    await photos(reviewer).adminReview({ talentId: qwTalent.talentId!, version: queued!.version, decision: 'reject', note: 'Please use a clear photo of your face.' });
    expect((await photos(qwTalent).mine()).photo).toMatchObject({ status: 'rejected', reviewNote: 'Please use a clear photo of your face.' });
  });

  it('refuses uploads in quick succession, including a burst before the first photo exists', async () => {
    await pastRateLimit(qwTalent.talentId!);
    await photos(qwTalent).upload(await phoneJpeg(1));
    await expect(photos(qwTalent).upload(await phoneJpeg(2))).rejects.toMatchObject({ code: 'TOO_MANY_REQUESTS', message: 'PHOTO_TOO_SOON' });
    const fresh = await person('burst', { talent: 'vetted' });
    const image = await phoneJpeg(4);
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => photos(fresh).upload(image)));
    expect(results.filter((outcome) => outcome.status === 'fulfilled')).toHaveLength(1);
  });

  it('removing clears the bytes and hides it from everyone, owner included', async () => {
    await photos(qwTalent).remove();
    const { rows } = await admin!.query(`select image, sha256, status from public.talent_photos where talent_id = $1`, [qwTalent.talentId]);
    expect(rows[0]).toMatchObject({ image: null, sha256: null, status: 'removed' });
    expect(await photoForViewer(qwTalent.talentId!, qwTalent)).toBeNull();
    expect((await photos(qwTalent).mine()).photo).toBeNull();
  });

  it('never serves a talent who is not visible anywhere', async () => {
    await photos(hiddenTalent).upload(await phoneJpeg(3));
    const [queued] = (await photos(reviewer).adminQueue()).filter((row) => row.talentId === hiddenTalent.talentId);
    await photos(reviewer).adminReview({ talentId: hiddenTalent.talentId!, version: queued!.version, decision: 'approve' });
    expect(await photoForViewer(hiddenTalent.talentId!, member)).toBeNull();
    expect(await photoForViewer(hiddenTalent.talentId!, employer)).toBeNull();
    expect(await photoForViewer('not-a-uuid', member)).toBeNull();
  });

  it('withholds an approved photo while its owner has not confirmed their age, and restores it afterwards', async () => {
    await admin!.query(`delete from public.age_confirmations where user_id = $1`, [dirTalent.userId]);
    expect(await photoForViewer(dirTalent.talentId!, employer)).toBeNull();
    expect((await directory(employer).search({ q: `Talent dir` })).items.map((item) => item.id)).not.toContain(dirTalent.talentId);
    await expect(directory(employer).getForEmployer({ id: dirTalent.talentId! })).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // The owner still sees their own photo while unconfirmed.
    expect(await photoForViewer(dirTalent.talentId!, dirTalent)).not.toBeNull();

    await admin!.query(`insert into public.age_confirmations (user_id) values ($1) on conflict do nothing`, [dirTalent.userId]);
    expect(await photoForViewer(dirTalent.talentId!, employer)).not.toBeNull();
  });
});
