import { PICTURES, type Picture } from '@/assets/people';
import type { CopyKey } from '@/copy';

/** A picture beside one true thing Levav does. The people are illustration, never named as members. */
export interface PeopleSlide {
  picture: Picture;
  title: CopyKey;
  body: CopyKey;
}

export const TALENT_SLIDES: PeopleSlide[] = [
  { picture: PICTURES.goodNews, title: 'people.work.title', body: 'people.work.body' },
  { picture: PICTURES.phoneDesk, title: 'people.found.title', body: 'people.found.body' },
  { picture: { ...PICTURES.team, focus: '36% 60%' }, title: 'people.quick.title', body: 'people.quick.body' },
  { picture: PICTURES.tablet, title: 'people.practice.title', body: 'people.practice.body' },
];

export const EMPLOYER_SLIDES: PeopleSlide[] = [
  { picture: PICTURES.meeting, title: 'people.hire.title', body: 'people.hire.body' },
  { picture: PICTURES.team, title: 'people.book.title', body: 'people.book.body' },
];
