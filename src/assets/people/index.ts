/**
 * Photographs of real Levav people, supplied by the owner with each person's
 * consent (all 18 or over). Nothing here is stock or generated (invariant 9).
 *
 * Add a photo: put `name-640.webp` and `name-1280.webp` in this folder
 * (scripts/people-photos.mjs makes both from an original), import them below
 * and add an entry. The hero shows the first three; until there are three,
 * it falls back to the type-only layout rather than show empty frames.
 */
export interface PersonPhoto {
  /** 640 px wide, used on phones. */
  small: string;
  /** 1280 px wide, used on laptops and high-density screens. */
  large: string;
  /** What the photo shows, for screen readers. */
  alt: string;
  /** CSS object-position, so faces stay in frame when cropped. */
  focus?: string;
}

export const PEOPLE: PersonPhoto[] = [];
