/**
 * Pictures supplied by the owner (26 Dec 2026). They are illustration: never shown with a name, a
 * quote or a "member" label, and never presented as Levav users (invariant 9).
 *
 * Each has a file for phones and, where the original is large enough, one for laptops. WebP keeps
 * them small for low-bandwidth connections, and every page reads fully without them (AFR-002).
 */
import goodNews560 from './good-news-560.webp';
import goodNews1011 from './good-news-1011.webp';
import teamTable640 from './team-table-640.webp';
import teamTable1024 from './team-table-1024.webp';
import tabletSmile640 from './tablet-smile-640.webp';
import desk640 from './desk-illustration-640.webp';
import desk1076 from './desk-illustration-1076.webp';
import phoneDesk640 from './phone-desk-640.webp';
import phoneDesk1200 from './phone-desk-1200.webp';
import workReview640 from './work-review-640.webp';
import workReview1000 from './work-review-1000.webp';
import meeting640 from './meeting-tall-640.webp';

export interface Picture {
  src: string;
  srcSet?: string;
  width: number;
  height: number;
  /** What it shows, for screen readers. */
  alt: string;
  /** CSS object-position, so faces stay in frame when cropped. */
  focus?: string;
}

export const PICTURES = {
  goodNews: { src: goodNews560, srcSet: `${goodNews560} 560w, ${goodNews1011} 1011w`, width: 560, height: 700, alt: 'A young man smiling with surprise at his phone', focus: '50% 25%' },
  team: { src: teamTable640, srcSet: `${teamTable640} 640w, ${teamTable1024} 1024w`, width: 640, height: 640, alt: 'Five colleagues talking around a table with laptops', focus: '50% 60%' },
  tablet: { src: tabletSmile640, width: 640, height: 800, alt: 'A young woman smiling at a tablet in an office', focus: '50% 20%' },
  desk: { src: desk640, srcSet: `${desk640} 640w, ${desk1076} 1076w`, width: 640, height: 711, alt: 'Illustration of a man at a desk with a laptop, looking up from his work' },
  phoneDesk: { src: phoneDesk640, srcSet: `${phoneDesk640} 640w, ${phoneDesk1200} 1200w`, width: 640, height: 427, alt: 'A woman at her desk smiling at her phone', focus: '55% 30%' },
  review: { src: workReview640, srcSet: `${workReview640} 640w, ${workReview1000} 1000w`, width: 640, height: 360, alt: 'Three colleagues going through a document in an office', focus: '50% 40%' },
  meeting: { src: meeting640, width: 640, height: 640, alt: 'Four colleagues smiling over a document', focus: '50% 30%' },
} satisfies Record<string, Picture>;
