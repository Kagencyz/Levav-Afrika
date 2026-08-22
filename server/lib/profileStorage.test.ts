import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import {
  PROFILE_IMAGE_BUCKET,
  createProfileImageUrl,
  createProfileImageSources,
  profileImageObjectKey,
  uploadProfileImage,
} from './profileStorage.js';

const PROFILE_ID = '123e4567-e89b-42d3-a456-426614174000';
const OWNER_USER_ID = 'd3818fc0-8a40-488b-a2e3-c3cfbb6836ad';
const SECRET_KEY = 'sb_secret_test-only';
const PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('profile image storage', () => {
  it('creates a short-lived URL without exposing the private object key directly', async () => {
    const key = profileImageObjectKey(PROFILE_ID, 'photo', PNG, 'image/png');
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValue(new Response(JSON.stringify({ signedURL: '/storage/v1/object/sign/profile-images/tokenised-path' }), { status: 200 }));

    const url = await createProfileImageUrl(key, {
      supabaseUrl: 'https://project.supabase.co',
      secretKey: SECRET_KEY,
      fetchImpl,
    }, 900);

    expect(url).toBe('https://project.supabase.co/storage/v1/object/sign/profile-images/tokenised-path');
    expect(fetchImpl).toHaveBeenCalledWith(
      new URL(`https://project.supabase.co/storage/v1/object/sign/${PROFILE_IMAGE_BUCKET}/${key}`),
      expect.objectContaining({
        method: 'POST',
        headers: { apikey: SECRET_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ expiresIn: 900 }),
      }),
    );
  });

  it('rejects an untrusted object key before calling Storage', async () => {
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>();
    await expect(createProfileImageUrl('../private/object', {
      supabaseUrl: 'https://project.supabase.co',
      secretKey: SECRET_KEY,
      fetchImpl,
    })).rejects.toMatchObject({ code: 'BAD_REQUEST' });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('signs distinct responsive photo variants', async () => {
    const key = profileImageObjectKey(PROFILE_ID, 'photo', PNG, 'image/png');
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>()
      .mockImplementation(async (input) => new Response(JSON.stringify({ signedURL: `${new URL(String(input)).pathname}?token=test` }), { status: 200 }));
    const sources = await createProfileImageSources(key, 'photo', {
      supabaseUrl: 'https://project.supabase.co', secretKey: SECRET_KEY, fetchImpl,
    });
    expect(sources.map((source) => source.width)).toEqual([256, 512, 768]);
    expect(new Set(sources.map((source) => source.url)).size).toBe(3);
    expect(sources.every((source) => source.url.includes(PROFILE_ID))).toBe(true);
    expect(sources.every((source) => !source.url.includes(OWNER_USER_ID))).toBe(true);
  });


  it('refuses uploads when the server-side secret is missing', async () => {
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>();

    await expect(uploadProfileImage(
      { profileId: PROFILE_ID, kind: 'photo', bytes: PNG, declaredType: 'image/png' },
      { supabaseUrl: 'https://project.supabase.co', fetchImpl },
    )).rejects.toMatchObject({
      code: 'PRECONDITION_FAILED',
      message: 'Profile image storage is not configured',
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('returns a stable public-profile key for the same sanitized image', () => {
    const first = profileImageObjectKey(PROFILE_ID, 'cover', PNG, 'image/png');
    const second = profileImageObjectKey(PROFILE_ID, 'cover', PNG, 'image/png');

    expect(first).toBe(second);
    expect(first).toMatch(new RegExp(
      `^profiles/${PROFILE_ID}/cover/[0-9a-f]{64}\\.png$`,
    ));
    expect(first).not.toContain(OWNER_USER_ID);
    expect(() => profileImageObjectKey('../other-user', 'cover', PNG, 'image/png'))
      .toThrow(/Invalid profile identifier/);
    expect(() => profileImageObjectKey(
      PROFILE_ID,
      '../other-user' as 'cover',
      PNG,
      'image/png',
    )).toThrow(/Invalid profile image kind/);
  });

  it('uploads sanitized bytes to the private bucket with an opaque secret key', async () => {
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>().mockResolvedValue(
      new Response(JSON.stringify({ Key: 'stored' }), { status: 200 }),
    );

    const stored = await uploadProfileImage(
      { profileId: PROFILE_ID, kind: 'photo', bytes: PNG, declaredType: 'image/png' },
      {
        supabaseUrl: 'https://project.supabase.co',
        secretKey: SECRET_KEY,
        fetchImpl,
      },
    );

    expect(stored).toEqual({
      bucket: PROFILE_IMAGE_BUCKET,
      key: expect.stringMatching(`^profiles/${PROFILE_ID}/photo/[0-9a-f]{64}\\.png$`),
      contentType: 'image/png',
      size: expect.any(Number),
      variants: [
        expect.objectContaining({ width: 256, key: expect.stringMatching(/\.w256\.png$/) }),
        expect.objectContaining({ width: 512, key: expect.stringMatching(/\.w512\.png$/) }),
        expect.objectContaining({ width: 768, key: expect.stringMatching(/\.png$/) }),
      ],
    });
    expect(fetchImpl).toHaveBeenCalledTimes(3);

    const [url, request] = fetchImpl.mock.calls.find(([candidate]) => String(candidate).endsWith(stored.key))!;
    expect(String(url)).toBe(
      `https://project.supabase.co/storage/v1/object/${PROFILE_IMAGE_BUCKET}/${stored.key}`,
    );
    expect(request).toMatchObject({ method: 'POST' });
    expect(request?.headers).toMatchObject({
      apikey: SECRET_KEY,
      'content-type': 'image/png',
      'x-upsert': 'true',
    });
    expect(request?.headers).not.toHaveProperty('authorization');
    await expect(sharp(request?.body as Buffer).metadata()).resolves.toMatchObject({ format: 'png', width: 1, height: 1 });
    expect(request?.signal).toBeInstanceOf(AbortSignal);
  });

  it('strips JPEG APP1 metadata before hashing and uploading', async () => {
    const jpegWithExif = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } })
      .withMetadata({ orientation: 1 })
      .jpeg()
      .toBuffer();
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>().mockResolvedValue(new Response(null, { status: 200 }));

    const stored = await uploadProfileImage(
      { profileId: PROFILE_ID, kind: 'cover', bytes: jpegWithExif, declaredType: 'image/jpeg' },
      {
        supabaseUrl: 'https://project.supabase.co',
        secretKey: SECRET_KEY,
        fetchImpl,
      },
    );

    const [, request] = fetchImpl.mock.calls[0];
    const metadata = await sharp(request?.body as Buffer).metadata();
    expect(metadata).toMatchObject({ format: 'jpeg', width: 2, height: 2 });
    expect(metadata.exif).toBeUndefined();
    expect(stored.size).toBe((request?.body as Buffer).byteLength);
    expect(stored.key).toMatch(/\.jpg$/);
  });

  it('maps a failed Storage response to a safe server error', async () => {
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>().mockResolvedValue(
      new Response(JSON.stringify({ message: `bad key ${SECRET_KEY}` }), { status: 503 }),
    );

    await expect(uploadProfileImage(
      { profileId: PROFILE_ID, kind: 'photo', bytes: PNG, declaredType: 'image/png' },
      {
        supabaseUrl: 'https://project.supabase.co',
        secretKey: SECRET_KEY,
        fetchImpl,
      },
    )).rejects.toMatchObject({
      code: 'INTERNAL_SERVER_ERROR',
      message: 'Profile image storage failed',
    });
  });

  it('maps Storage timeouts without leaking provider details', async () => {
    const fetchImpl = vi.fn<(input: string | URL | Request, init?: RequestInit) => Promise<Response>>().mockRejectedValue(
      Object.assign(new Error('provider details'), { name: 'TimeoutError' }),
    );

    await expect(uploadProfileImage(
      { profileId: PROFILE_ID, kind: 'cover', bytes: PNG, declaredType: 'image/png' },
      {
        supabaseUrl: 'https://project.supabase.co',
        secretKey: SECRET_KEY,
        timeoutMs: 5,
        fetchImpl,
      },
    )).rejects.toMatchObject({
      code: 'TIMEOUT',
      message: 'Profile image storage timed out',
    });
  });
});
