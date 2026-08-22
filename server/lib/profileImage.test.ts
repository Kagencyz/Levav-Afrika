import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { MAX_PROFILE_IMAGE_BYTES, sanitizeProfileImage } from './profileImage.js';

describe('profile image validation', () => {
  it('rejects a script disguised with a PNG content type', () => {
    expect(() => sanitizeProfileImage(new TextEncoder().encode('<script>alert(1)</script>'), 'image/png')).toThrow(/does not match/);
  });

  it('rejects oversized input before storage', () => {
    expect(() => sanitizeProfileImage(new Uint8Array(MAX_PROFILE_IMAGE_BYTES + 1), 'image/png')).toThrow(/3 MB/);
  });

  it('strips APP1 EXIF data from a structurally valid JPEG', async () => {
    const jpeg = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } })
      .withMetadata({ orientation: 1 })
      .jpeg()
      .toBuffer();
    expect(new TextDecoder().decode(jpeg)).toContain('Exif');
    const result = sanitizeProfileImage(jpeg, 'image/jpeg');
    expect(new TextDecoder().decode(result.bytes)).not.toContain('Exif');
  });
});
