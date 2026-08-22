import { describe, expect, it } from 'vitest';
import { sanitizeProfileImage } from './profileImage.js';

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const VALID_PNG = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'));

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  return value >>> 0;
});

function crc32(bytes: number[]) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function u32(value: number) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function chunk(type: string, data: number[]) {
  const typeBytes = [...new TextEncoder().encode(type)];
  return [...u32(data.length), ...typeBytes, ...data, ...u32(crc32([...typeBytes, ...data]))];
}

describe('profile image structural validation', () => {
  it('rejects a PNG signature followed by arbitrary non-image bytes', () => {
    const disguised = Uint8Array.from([
      ...PNG_SIGNATURE,
      ...new TextEncoder().encode('<script>bad()</script>'),
    ]);

    expect(() => sanitizeProfileImage(disguised, 'image/png')).toThrow();
  });

  it('removes PNG eXIf metadata rather than returning it unchanged', () => {
    const pngWithExifMarker = Uint8Array.from([
      ...VALID_PNG.slice(0, 33),
      ...chunk('eXIf', [71, 80, 83, 0]),
      ...VALID_PNG.slice(33),
    ]);

    const result = sanitizeProfileImage(pngWithExifMarker, 'image/png');
    expect(new TextDecoder().decode(result.bytes)).not.toContain('eXIf');
  });

  it('rejects a PNG container with no image data', () => {
    const emptyContainer = Uint8Array.from([
      ...PNG_SIGNATURE,
      ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
      ...chunk('IEND', []),
    ]);

    expect(() => sanitizeProfileImage(emptyContainer, 'image/png')).toThrow(/Invalid PNG data/);
  });

  it('rejects a JPEG container with no encoded image scan', () => {
    const emptyContainer = Uint8Array.from([0xff, 0xd8, 0xff, 0xd9]);

    expect(() => sanitizeProfileImage(emptyContainer, 'image/jpeg')).toThrow(/Invalid JPEG data/);
  });

  it('rejects JPEG dimensions above the documented 8192 pixel cap', () => {
    const overDimensioned = Uint8Array.from([
      0xff, 0xd8,
      0xff, 0xc0, 0x00, 0x11,
      0x08, 0x00, 0x01, 0x23, 0x28, 0x03,
      0x01, 0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00,
      0xff, 0xda, 0x00, 0x02, 0x00,
      0xff, 0xd9,
    ]);

    expect(() => sanitizeProfileImage(overDimensioned, 'image/jpeg')).toThrow(/dimensions/i);
  });

  it('rejects a PNG whose declared pixel count exceeds the decode budget', () => {
    const oversizedPixels = Uint8Array.from([
      ...PNG_SIGNATURE,
      ...chunk('IHDR', [0, 0, 23, 112, 0, 0, 23, 112, 8, 6, 0, 0, 0]),
      ...chunk('IDAT', [120, 156, 3, 0, 0, 0, 0, 1]),
      ...chunk('IEND', []),
    ]);

    expect(() => sanitizeProfileImage(oversizedPixels, 'image/png')).toThrow(/dimensions/i);
  });
});
