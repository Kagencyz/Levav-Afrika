/** PDR-0054 against a real, fully migrated Postgres as `levav_app`. */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Pool } from 'pg';
import sharp from 'sharp';

const enabled = Boolean(process.env.JOBS_IT_DATABASE_URL && process.env.JOBS_IT_ADMIN_URL);
vi.mock('../../db/connection.js', async () => {
  const { drizzle } = await import('drizzle-orm/node-postgres');
  const pg = await import('pg');
  const schema = await import('../../db/schema.js');
  return { db: drizzle(new pg.Pool({ connectionString: process.env.JOBS_IT_DATABASE_URL ?? 'postgres://unused@localhost/unused' }), { schema }) };
});
import { certificateFor } from '../lib/certificateImage.js';
import { cvFor } from '../lib/cv/cvData.js';
import { certificatesRouter } from './certificates.js';
import { talentRouter } from './talent.js';

const admin = enabled ? new Pool({ connectionString: process.env.JOBS_IT_ADMIN_URL }) : null;
const tag = crypto.randomUUID().slice(0, 6);
type Who = { userId: string; email: string; accessLevel: 'standard' | 'admin' };
async function person(key: string, accessLevel: 'standard' | 'admin' = 'standard') {
  const email = `cert-${key}-${tag}@example.com`;
  const id = (await admin!.query(`insert into auth.users (email, raw_user_meta_data) values ($1, '{}') returning id`, [email])).rows[0].id as string;
  const talentId = (await admin!.query(`insert into public.talents (user_id, name, vetting_status) values ($1, $2, 'vetted') returning id`, [id, `Person ${key}`])).rows[0].id as string;
  const education = (await admin!.query(`insert into public.talent_education (talent_id, institution, qualification, field_of_study, end_year) values ($1, 'UNZA', 'Diploma', 'Accounting', 2015) returning id`, [talentId])).rows[0].id as string;
  return { who: { userId: id, email, accessLevel } as Who, education };
}
const api = (user: Who | null) => certificatesRouter.createCaller({ user, session: {} });
const picture = async (red = 200, size = 900) => ({ mimeType: 'image/jpeg' as const, base64: (await sharp({ create: { width: size, height: Math.round(size * 0.7), channels: 3, background: { r: red, g: 90, b: 40 } } }).jpeg().withExif({ IFD0: { Make: 'TestPhone', Model: 'SecretSerial123' } }).toBuffer()).toString('base64') });
const later = (who: Who) => admin!.query(`update public.education_proofs set updated_at = now() - interval '1 minute' where user_id = $1`, [who.userId]);
const row = async (id: string) => (await admin!.query('select status, image is null as cleared, reviewed_by, claim from public.education_proofs where education_id = $1', [id])).rows[0];

describe.runIf(enabled)('certificates', () => {
  let me: Awaited<ReturnType<typeof person>>; let other: typeof me; let boss: typeof me;
  beforeAll(async () => { me = await person('me'); other = await person('other'); boss = await person('boss', 'admin'); });
  afterAll(async () => { await admin?.end(); });
  const seen = async () => (await cvFor(me.who.userId))!.education[0]!.certificateSeen;
  const waiting = async (id: string) => (await api(boss.who).adminQueue()).find((one) => one.educationId === id);

  it('takes a certificate only from the person whose entry it is', async () => {
    const image = await picture();
    await expect(api(null).upload({ educationId: me.education, ...image })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    await expect(api(other.who).upload({ educationId: me.education, ...image })).rejects.toMatchObject({ message: 'CERT_ENTRY_GONE' });
    await expect(api(me.who).upload({ educationId: me.education, mimeType: 'image/jpeg', base64: Buffer.from('<svg onload=alert(1)>not a picture</svg>').toString('base64') })).rejects.toMatchObject({ message: 'CERT_NOT_AN_IMAGE' });
    await expect(api(me.who).upload({ educationId: me.education, ...(await picture(1, 200)) })).rejects.toMatchObject({ message: 'CERT_TOO_SMALL' });
    expect(await api(me.who).upload({ educationId: me.education, ...image })).toEqual({ status: 'pending' });
    await expect(api(me.who).upload({ educationId: me.education, ...image })).rejects.toMatchObject({ message: 'CERT_TOO_SOON' });
    expect(await seen()).toBe(false);
  });

  it('shows the picture to its owner and admins only, without phone details', async () => {
    for (const viewer of [null, other.who]) expect(await certificateFor(me.education, viewer)).toBeNull();
    expect(await certificateFor("' or 1=1", boss.who)).toBeNull();
    for (const viewer of [me.who, boss.who]) {
      const image = await certificateFor(me.education, viewer);
      expect(image!.toString('latin1')).not.toContain('SecretSerial123');
    }
  });

  it('lets only another admin mark it, and only the picture they looked at', async () => {
    const { version } = (await waiting(me.education))!;
    const input = { educationId: me.education, version: version!, decision: 'seen' as const };
    for (const who of [me.who, other.who]) await expect(api(who).adminReview(input)).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(api(other.who).adminQueue()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(api(boss.who).adminReview({ ...input, version: crypto.randomUUID() })).rejects.toMatchObject({ message: 'CERT_CHANGED' });
    await expect(api(boss.who).adminReview({ ...input, decision: 'reject' })).rejects.toMatchObject({ message: 'CERT_NOTE_REQUIRED' });
    expect(await api(boss.who).adminReview(input)).toEqual({ status: 'seen' });
    expect(await row(me.education)).toMatchObject({ status: 'seen', cleared: true, reviewed_by: boss.who.userId, claim: { name: 'Person me', institution: 'UNZA', qualification: 'Diploma', fieldOfStudy: 'Accounting', startYear: null, endYear: 2015 } });
    expect(await certificateFor(me.education, boss.who)).toBeNull();
    expect(await seen()).toBe(true);
    await admin!.query(`update public.talents set name = 'Someone Else' where user_id = $1`, [me.who.userId]);
    expect(await seen()).toBe(false);
    await admin!.query(`update public.talents set name = 'Person me' where user_id = $1`, [me.who.userId]);
    expect(await seen()).toBe(true);
    await api(boss.who).upload({ educationId: boss.education, ...(await picture(50)) });
    const own = (await waiting(boss.education))!;
    expect(own.own).toBe(true);
    await expect(api(boss.who).adminReview({ educationId: boss.education, version: own.version!, decision: 'seen' })).rejects.toMatchObject({ message: 'CERT_OWN' });
  });

  it('loses the mark when the entry is changed, and a changed entry cannot be marked', async () => {
    const edit = (qualification: string) => talentRouter.createCaller({ user: me.who, session: {} }).saveEducation({ id: me.education, institution: 'UNZA', qualification, fieldOfStudy: 'Accounting', endYear: 2015 });
    await edit('Masters');
    expect(await seen()).toBe(false);
    expect((await api(me.who).mine())[0]).toMatchObject({ status: 'seen', current: false });
    await later(me.who);
    await api(me.who).upload({ educationId: me.education, ...(await picture(120)) });
    const { version } = (await waiting(me.education))!;
    await edit('Doctorate');
    expect(await waiting(me.education)).toBeUndefined();
    expect(await row(me.education)).toMatchObject({ status: 'removed', cleared: true });
    await expect(api(boss.who).adminReview({ educationId: me.education, version: version!, decision: 'seen' })).rejects.toMatchObject({ message: 'CERT_CHANGED' });
  });

  it('tells the person why it was not accepted, and clears the picture on every way out', async () => {
    await later(me.who);
    await api(me.who).upload({ educationId: me.education, ...(await picture(10)) });
    await api(boss.who).adminReview({ educationId: me.education, version: (await waiting(me.education))!.version!, decision: 'reject', note: 'The name is different.' });
    expect((await api(me.who).mine())[0]).toMatchObject({ status: 'rejected', note: 'The name is different.' });
    expect(await row(me.education)).toMatchObject({ status: 'rejected', cleared: true });
    await later(me.who);
    await api(me.who).upload({ educationId: me.education, ...(await picture(20)) });
    await api(other.who).remove({ educationId: me.education });
    expect(await row(me.education)).toMatchObject({ status: 'pending' });
    await api(me.who).remove({ educationId: me.education });
    expect(await row(me.education)).toMatchObject({ status: 'removed', cleared: true });
    await later(me.who);
    await api(me.who).upload({ educationId: me.education, ...(await picture(30)) });
    await talentRouter.createCaller({ user: me.who, session: {} }).archiveEducation({ id: me.education });
    expect(await row(me.education)).toMatchObject({ status: 'removed', cleared: true });
  });

  it('is closed to the public database roles', async () => {
    for (const role of ['anon', 'authenticated']) expect((await admin!.query(`select has_table_privilege($1, 'public.education_proofs', 'select') as open`, [role])).rows[0].open).toBe(false);
  });

  it('never puts the mark on words the admin did not see, even with the same picture', async () => {
    const sly = await person('sly'); const same = await picture(77);
    const talent = talentRouter.createCaller({ user: sly.who, session: {} });
    await api(sly.who).upload({ educationId: sly.education, ...same });
    const onScreen = (await waiting(sly.education))!.version;
    await talent.saveEducation({ id: sly.education, institution: 'Oxford University', qualification: 'PhD', fieldOfStudy: 'Medicine', endYear: 2020 });
    await later(sly.who);
    await api(sly.who).upload({ educationId: sly.education, ...same });
    await expect(api(boss.who).adminReview({ educationId: sly.education, version: onScreen, decision: 'seen' })).rejects.toMatchObject({ message: 'CERT_CHANGED' });
    expect((await cvFor(sly.who.userId))!.education[0]!.certificateSeen).toBe(false);
  });

  it('keeps no picture on a removed entry, and takes one upload at a time', async () => {
    const busy = await person('busy'); const image = await picture(33);
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => api(busy.who).upload({ educationId: busy.education, ...image })));
    expect(results.filter((one) => one.status === 'fulfilled')).toHaveLength(1);
    for (let round = 0; round < 8; round += 1) {
      const racer = await person(`race${round}`);
      await Promise.allSettled([api(racer.who).upload({ educationId: racer.education, ...image }), talentRouter.createCaller({ user: racer.who, session: {} }).archiveEducation({ id: racer.education })]);
      expect((await admin!.query('select count(*)::int as n from public.education_proofs where education_id = $1 and image is not null', [racer.education])).rows[0].n).toBe(0);
    }
  });
});
