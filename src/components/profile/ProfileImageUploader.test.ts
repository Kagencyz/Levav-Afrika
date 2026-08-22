import { describe, expect, it } from 'vitest';
import { profileImageStatus } from './ProfileImageUploader';

describe('profile image display states', () => {
  it('distinguishes a stored image load failure from an empty image slot', () => {
    expect(profileImageStatus('photo', false)).not.toBe(profileImageStatus('photo', true));
    expect(profileImageStatus('cover', false)).not.toBe(profileImageStatus('cover', true));
    expect(profileImageStatus('photo', true)).toMatch(/saved.*could not be loaded/i);
  });
});
