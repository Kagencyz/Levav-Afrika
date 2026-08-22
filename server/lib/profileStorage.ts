import { createHash } from 'node:crypto';
import { TRPCError } from '@trpc/server';
import {
  normalizeProfileImage,
  type ProfileImageType,
} from './profileImage.js';

export const PROFILE_IMAGE_BUCKET = 'profile-images';
export const PROFILE_STORAGE_TIMEOUT_MS = 8_000;
export const PROFILE_IMAGE_WIDTHS = {
  photo: [256, 512, 768],
  cover: [640, 1280, 1600],
} as const;

export type ProfileImageKind = 'photo' | 'cover';

export type ProfileImageUpload = {
  profileId: string;
  kind: ProfileImageKind;
  bytes: Uint8Array;
  declaredType: string;
};

export type ProfileStorageConfig = {
  supabaseUrl: string;
  secretKey?: string;
  bucket?: string;
  timeoutMs?: number;
  fetchImpl?: (input: string | URL | Request, init?: RequestInit) => Promise<Response>;
};

export type StoredProfileImage = {
  bucket: string;
  key: string;
  contentType: ProfileImageType;
  size: number;
  variants: Array<{ key: string; width: number; size: number }>;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const BUCKET_PATTERN = /^[a-z0-9][a-z0-9._-]{0,62}$/;

function validateConfiguration(config: ProfileStorageConfig) {
  if (!config.secretKey) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Profile image storage is not configured',
    });
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(config.supabaseUrl);
  } catch {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Profile image storage is not configured',
    });
  }

  if (baseUrl.protocol !== 'https:' && baseUrl.hostname !== 'localhost') {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Profile image storage requires a secure endpoint',
    });
  }

  const bucket = config.bucket ?? PROFILE_IMAGE_BUCKET;
  if (!BUCKET_PATTERN.test(bucket)) {
    throw new TRPCError({
      code: 'PRECONDITION_FAILED',
      message: 'Profile image storage is not configured',
    });
  }

  return { baseUrl, bucket, secretKey: config.secretKey };
}

function extensionFor(contentType: ProfileImageType) {
  return contentType === 'image/jpeg' ? 'jpg' : 'png';
}

/**
 * Builds a content-addressed key inside the authenticated member's namespace.
 * New image bytes produce a new key, avoiding stale CDN content; retrying the
 * same upload produces the same key and remains idempotent.
 */
export function profileImageObjectKey(
  profileId: string,
  kind: ProfileImageKind,
  bytes: Uint8Array,
  contentType: ProfileImageType,
) {
  if (!UUID_PATTERN.test(profileId)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid profile identifier' });
  }
  if (kind !== 'photo' && kind !== 'cover') {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid profile image kind' });
  }

  const digest = createHash('sha256').update(bytes).digest('hex');
  // Profile IDs are already public route identifiers. Never embed the private
  // owner user ID in a signed URL's object path.
  return `profiles/${profileId.toLowerCase()}/${kind}/${digest}.${extensionFor(contentType)}`;
}

function storageHeaders(secretKey: string, contentType: ProfileImageType) {
  const headers: Record<string, string> = {
    apikey: secretKey,
    'content-type': contentType,
    'cache-control': '3600',
    'x-upsert': 'true',
  };

  // Opaque sb_secret keys belong only in `apikey`. Legacy service-role keys
  // are JWTs and Storage expects them as a bearer credential as well.
  if (!secretKey.startsWith('sb_secret_')) {
    headers.authorization = `Bearer ${secretKey}`;
  }

  return headers;
}

function authorizationHeaders(secretKey: string): Record<string, string> {
  const headers: Record<string, string> = { apikey: secretKey };
  if (!secretKey.startsWith('sb_secret_')) headers.authorization = `Bearer ${secretKey}`;
  return headers;
}

function encodedObjectPath(bucket: string, key: string) {
  return [bucket, ...key.split('/')].map(encodeURIComponent).join('/');
}

function variantKey(canonicalKey: string, width: number) {
  return canonicalKey.replace(/\.(jpg|png)$/i, `.w${width}.$1`);
}

export function profileImageVariantKeys(key: string, kind: ProfileImageKind) {
  const widths = PROFILE_IMAGE_WIDTHS[kind];
  return widths.map((width, index) => ({
    width,
    key: index === widths.length - 1 ? key : variantKey(key, width),
  }));
}

export async function createProfileImageUrl(key: string, config: ProfileStorageConfig, expiresIn = 3600) {
  const { baseUrl, bucket, secretKey } = validateConfiguration(config);
  if (!/^profiles\/[0-9a-f-]{36}\/(photo|cover)\/[0-9a-f]{64}(?:\.w\d{2,4})?\.(jpg|png)$/i.test(key)) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid profile image key' });
  }
  const response = await (config.fetchImpl ?? fetch)(new URL(`/storage/v1/object/sign/${encodedObjectPath(bucket, key)}`, baseUrl), {
    method: 'POST',
    headers: { ...authorizationHeaders(secretKey), 'content-type': 'application/json' },
    body: JSON.stringify({ expiresIn }),
    signal: AbortSignal.timeout(config.timeoutMs ?? PROFILE_STORAGE_TIMEOUT_MS),
  }).catch(() => { throw storageFailure('INTERNAL_SERVER_ERROR'); });
  if (!response.ok) throw storageFailure('INTERNAL_SERVER_ERROR');
  const payload = await response.json() as { signedURL?: string; signedUrl?: string };
  const signedPath = payload.signedURL ?? payload.signedUrl;
  if (!signedPath) throw storageFailure('INTERNAL_SERVER_ERROR');
  return new URL(signedPath, baseUrl).toString();
}

export async function createProfileImageSources(key: string, kind: ProfileImageKind, config: ProfileStorageConfig) {
  return Promise.all(profileImageVariantKeys(key, kind).map(async (variant) => ({
    width: variant.width,
    url: await createProfileImageUrl(variant.key, config),
  })));
}

function storageFailure(code: 'TIMEOUT' | 'INTERNAL_SERVER_ERROR') {
  return new TRPCError({
    code,
    message: code === 'TIMEOUT'
      ? 'Profile image storage timed out'
      : 'Profile image storage failed',
  });
}

/**
 * Sanitizes and stores one profile image in the private profile image bucket.
 * The secret credential must only be supplied by server-side configuration.
 */
export async function uploadProfileImage(
  upload: ProfileImageUpload,
  config: ProfileStorageConfig,
): Promise<StoredProfileImage> {
  const { baseUrl, bucket, secretKey } = validateConfiguration(config);
  const widths = PROFILE_IMAGE_WIDTHS[upload.kind];
  const processed = await Promise.all(widths.map((width) =>
    normalizeProfileImage(upload.bytes, upload.declaredType, upload.kind, width)));
  const sanitized = processed.at(-1)!;
  const key = profileImageObjectKey(
    upload.profileId,
    upload.kind,
    sanitized.bytes,
    sanitized.contentType,
  );
  const variants = profileImageVariantKeys(key, upload.kind).map((variant, index) => ({
    ...variant,
    bytes: processed[index].bytes,
  }));

  try {
    await Promise.all(variants.map(async (variant) => {
      const response = await (config.fetchImpl ?? fetch)(new URL(
        `/storage/v1/object/${encodedObjectPath(bucket, variant.key)}`,
        baseUrl,
      ), {
        method: 'POST',
        headers: storageHeaders(secretKey, sanitized.contentType),
        body: Buffer.from(variant.bytes),
        signal: AbortSignal.timeout(config.timeoutMs ?? PROFILE_STORAGE_TIMEOUT_MS),
      });
      if (!response.ok) throw storageFailure('INTERNAL_SERVER_ERROR');
    }));
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    if (
      error instanceof Error
      && (error.name === 'TimeoutError' || error.name === 'AbortError')
    ) {
      throw storageFailure('TIMEOUT');
    }
    throw storageFailure('INTERNAL_SERVER_ERROR');
  }

  return {
    bucket,
    key,
    contentType: sanitized.contentType,
    size: sanitized.bytes.byteLength,
    variants: variants.map((variant) => ({ key: variant.key, width: variant.width, size: variant.bytes.byteLength })),
  };
}
