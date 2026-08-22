import { TRPCError } from '@trpc/server';
import sharp from 'sharp';

// Keep the encoded JSON request below Vercel's 4.5 MB function body limit.
// The browser resizes/compresses before encoding; Storage keeps its separate
// 5 MB defence-in-depth cap.
export const MAX_PROFILE_IMAGE_BYTES = 3 * 1024 * 1024;
export const MAX_PROFILE_IMAGE_PIXELS = 25_000_000;
export type ProfileImageType = 'image/jpeg' | 'image/png';

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const JPEG_START_OF_FRAME = new Set([
  0xc0, 0xc1, 0xc2, 0xc3,
  0xc5, 0xc6, 0xc7,
  0xc9, 0xca, 0xcb,
  0xcd, 0xce, 0xcf,
]);

function isPng(bytes: Uint8Array) {
  return bytes.length >= 33 && PNG_SIGNATURE.every((value, index) => bytes[index] === value);
}

function isJpeg(bytes: Uint8Array) {
  return bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9;
}

/** Removes JPEG APP1 metadata (including EXIF/GPS) without decoding image pixels. */
function stripJpegApp1(bytes: Uint8Array) {
  const output: number[] = [0xff, 0xd8];
  let offset = 2;
  let hasScan = false;
  let hasFrame = false;
  while (offset < bytes.length - 1) {
    if (bytes[offset] !== 0xff) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid JPEG data' });
    const marker = bytes[offset + 1];
    if (marker === 0xd9) { output.push(0xff, 0xd9); break; }
    if (marker === 0xda) { hasScan = true; output.push(...bytes.slice(offset)); break; }
    if (offset + 4 > bytes.length) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid JPEG data' });
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid JPEG data' });
    if (JPEG_START_OF_FRAME.has(marker)) {
      hasFrame = true;
      if (length < 7) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid JPEG data' });
      const height = (bytes[offset + 5] << 8) | bytes[offset + 6];
      const width = (bytes[offset + 7] << 8) | bytes[offset + 8];
      if (!width || !height || width > 8192 || height > 8192 || width * height > MAX_PROFILE_IMAGE_PIXELS) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Image dimensions are not allowed' });
      }
    }
    if (marker !== 0xe1) output.push(...bytes.slice(offset, offset + 2 + length));
    offset += 2 + length;
  }
  if (!hasScan || !hasFrame) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid JPEG data' });
  return Uint8Array.from(output);
}

function readU32(bytes: Uint8Array, offset: number) {
  return ((bytes[offset] * 0x1000000) + (bytes[offset + 1] << 16) + (bytes[offset + 2] << 8) + bytes[offset + 3]) >>> 0;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  return value >>> 0;
});

function crc32(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Parses the full PNG chunk stream, removes eXIf and rejects trailing payloads. */
function sanitizePng(bytes: Uint8Array) {
  const output: number[] = [...PNG_SIGNATURE];
  let offset = 8;
  let first = true;
  let finished = false;
  let hasImageData = false;
  while (offset + 12 <= bytes.length) {
    const length = readU32(bytes, offset);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid PNG data' });
    const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
    if (crc32(bytes.slice(offset + 4, offset + 8 + length)) !== readU32(bytes, offset + 8 + length)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid PNG data' });
    if (first && (type !== 'IHDR' || length !== 13)) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid PNG data' });
    if (type === 'IHDR') {
      const width = readU32(bytes, offset + 8);
      const height = readU32(bytes, offset + 12);
      if (!width || !height || width > 8192 || height > 8192 || width * height > MAX_PROFILE_IMAGE_PIXELS) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Image dimensions are not allowed' });
    }
    if (type !== 'eXIf') output.push(...bytes.slice(offset, end));
    if (type === 'IDAT') {
      hasImageData = true;
    }
    offset = end;
    first = false;
    if (type === 'IEND') { finished = true; break; }
  }
  if (!finished || !hasImageData || offset !== bytes.length) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid PNG data' });
  return Uint8Array.from(output);
}

export function sanitizeProfileImage(bytes: Uint8Array, declaredType: string) {
  if (!bytes.length || bytes.length > MAX_PROFILE_IMAGE_BYTES) throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Profile image exceeds 3 MB' });
  const detected: ProfileImageType | null = isPng(bytes) ? 'image/png' : isJpeg(bytes) ? 'image/jpeg' : null;
  if (!detected || detected !== declaredType) throw new TRPCError({ code: 'BAD_REQUEST', message: 'File content does not match an allowed image type' });
  return { contentType: detected, bytes: detected === 'image/jpeg' ? stripJpegApp1(bytes) : sanitizePng(bytes) };
}

/**
 * Decode and re-encode pixels server-side. This is the load-bearing upload
 * validation: malformed/polyglot payloads cannot survive a real decoder, and
 * Sharp's default output strips EXIF and other source metadata.
 */
export async function normalizeProfileImage(
  bytes: Uint8Array,
  declaredType: string,
  kind: 'photo' | 'cover',
  targetWidth?: number,
) {
  const structural = sanitizeProfileImage(bytes, declaredType);
  const maxWidth = targetWidth ?? (kind === 'photo' ? 768 : 1600);
  const maxHeight = kind === 'photo' ? maxWidth : Math.round(maxWidth * 9 / 16);
  try {
    const decoded = sharp(Buffer.from(structural.bytes), {
      failOn: 'error',
      limitInputPixels: MAX_PROFILE_IMAGE_PIXELS,
      sequentialRead: true,
    }).rotate().resize({ width: maxWidth, height: maxHeight, fit: 'inside', withoutEnlargement: true });
    const output = structural.contentType === 'image/png'
      ? await decoded.png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer()
      : await decoded.jpeg({ quality: 82, mozjpeg: true }).toBuffer();
    if (!output.length || output.length > MAX_PROFILE_IMAGE_BYTES) {
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Profile image exceeds 3 MB after processing' });
    }
    return { contentType: structural.contentType, bytes: Uint8Array.from(output) };
  } catch (error) {
    if (error instanceof TRPCError) throw error;
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid image data' });
  }
}
