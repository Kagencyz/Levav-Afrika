import { describe, expect, it } from 'vitest';
import { normalizeProfileImage } from './profileImage.js';

const CRC_TABLE = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) value = (value & 1) ? (0xedb88320 ^ (value >>> 1)) : (value >>> 1);
  return value >>> 0;
});

function u32(value: number) {
  return [(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff];
}

function chunk(type: string, data: number[]) {
  const typeBytes = [...new TextEncoder().encode(type)];
  let crc = 0xffffffff;
  for (const byte of [...typeBytes, ...data]) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return [...u32(data.length), ...typeBytes, ...data, ...u32((crc ^ 0xffffffff) >>> 0)];
}

describe('PNG image payload validation', () => {
  it('rejects a valid PNG container whose IDAT is only script text, not encoded pixels', async () => {
    const disguised = Uint8Array.from([
      137, 80, 78, 71, 13, 10, 26, 10,
      ...chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]),
      ...chunk('IDAT', [...new TextEncoder().encode('<script>alert(1)</script>')]),
      ...chunk('IEND', []),
    ]);

    await expect(normalizeProfileImage(disguised, 'image/png', 'photo')).rejects.toThrow(/Invalid image data/);
  });
});
