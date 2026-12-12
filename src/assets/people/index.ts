/**
 * Photographs supplied by the owner, who confirmed on 12 Dec 2026 that Levav
 * holds the right to use them. They are illustration: never shown with a
 * name, a quote or a "member" label, and never presented as Levav users
 * (invariant 9).
 *
 * Each photo has a 640 px file for phones and, where the original is large
 * enough, a 1280 px file for laptops; WebP keeps every hero image under
 * ~60 kB for low-bandwidth connections.
 */
import laptopOrange640 from './laptop-orange-640.webp';
import laptopOrange1280 from './laptop-orange-1280.webp';
import tabletOffice640 from './tablet-office-640.webp';
import macbookPortrait640 from './macbook-portrait-640.webp';
import macbookPortrait1280 from './macbook-portrait-1280.webp';
import phoneReading640 from './phone-reading-640.webp';
import sofaLaptop640 from './sofa-laptop-640.webp';
import laptopPurple640 from './laptop-purple-640.webp';
import laptopPurple1280 from './laptop-purple-1280.webp';

export interface PersonPhoto {
  /** 640 px wide (or the original width if smaller), used on phones. */
  small: string;
  /** Up to 1280 px wide, used on laptops and high-density screens. */
  large: string;
  /** Pixel width of `large`, for srcset. */
  largeWidth: number;
  /** What the photo shows, for screen readers. */
  alt: string;
  /** CSS object-position, so faces stay in frame when cropped. */
  focus?: string;
}

/** Hero: the first three are shown. */
export const PEOPLE: PersonPhoto[] = [
  { small: laptopOrange640, large: laptopOrange1280, largeWidth: 896, alt: 'A young woman smiling as she works on a laptop at her desk', focus: '55% 30%' },
  { small: tabletOffice640, large: tabletOffice640, largeWidth: 502, alt: 'A young woman smiling at a tablet in an office', focus: '50% 18%' },
  { small: macbookPortrait640, large: macbookPortrait1280, largeWidth: 819, alt: 'A young man holding a laptop, smiling at the camera', focus: '50% 28%' },
];

/** The "Beyond the search" tools section. */
export const TOOL_PHOTOS: PersonPhoto[] = [
  { small: phoneReading640, large: phoneReading640, largeWidth: 410, alt: 'A young woman reading good news on her phone', focus: '50% 40%' },
  { small: sofaLaptop640, large: sofaLaptop640, largeWidth: 510, alt: 'A young man working on a laptop on a sofa', focus: '40% 30%' },
  { small: laptopPurple640, large: laptopPurple1280, largeWidth: 896, alt: 'A woman smiling while typing on a laptop at home', focus: '55% 30%' },
];
