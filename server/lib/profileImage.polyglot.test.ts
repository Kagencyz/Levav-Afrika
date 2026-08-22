import { describe, expect, it } from 'vitest';
import { sanitizeProfileImage } from './profileImage.js';

describe('profile image payload validation', () => {
  it('rejects a JPEG-shaped script payload with no decoded image frame', () => {
    const script = [...new TextEncoder().encode('<script>alert(1)</script>')];
    const disguised = Uint8Array.from([
      0xff, 0xd8,
      0xff, 0xda, 0x00, 0x02,
      ...script,
      0xff, 0xd9,
    ]);

    expect(() => sanitizeProfileImage(disguised, 'image/jpeg')).toThrow(/Invalid JPEG data/);
  });
});
