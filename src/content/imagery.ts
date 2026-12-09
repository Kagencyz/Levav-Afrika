// Editorial photography for the landing page (PDR-0019 §9).
// Every image is on the free Unsplash licence (commercial use permitted) and
// credited to its photographer. None is presented as a Levav user, customer
// or employer. Replace with Levav's own commissioned photography when available.

export interface EditorialPhoto {
  /** Unsplash CDN path segment, e.g. "photo-1643580018337-5af73fe3c21a". */
  id: string;
  alt: string;
  photographer: string;
}

export const HERO_PHOTO: EditorialPhoto = {
  id: 'photo-1643580018337-5af73fe3c21a',
  alt: 'A building under construction in Lusaka with a tower crane above it',
  photographer: 'Bernard Chama',
};

export const SEEKER_PHOTO: EditorialPhoto = {
  id: 'photo-1678695972687-033fa0bdbac9',
  alt: 'A health worker in a white coat with a stethoscope',
  photographer: 'Ato Aikins',
};

export const EMPLOYER_PHOTO: EditorialPhoto = {
  id: 'photo-1621905252507-b35492cc74b4',
  alt: 'A construction worker in a yellow hard hat leaning against a wall',
  photographer: 'Emmanuel Ikwuegbu',
};

/** Work strip: field label keys come from the jobs category dictionary (§18). */
export const WORK_PHOTOS: Array<EditorialPhoto & { field: 'skilled-trades' | 'construction-engineering' | 'healthcare' | 'administration' }> = [
  { id: 'photo-1688240817677-d28b8e232dd4', alt: 'A craftsman working a piece of wood on the ground', photographer: 'Qwerqu McBrew', field: 'skilled-trades' },
  { id: 'photo-1764854773860-30908c6f537d', alt: 'A builder thatching a roof with straw', photographer: 'Mugabi Owen', field: 'construction-engineering' },
  { id: 'photo-1672655412906-8e10ba6ee373', alt: 'A professional in a lab coat and tie seated in a chair', photographer: 'Patrick Amofah', field: 'healthcare' },
  { id: 'photo-1714484964374-ff49ac595879', alt: 'An office tower with a clock face in Lusaka', photographer: 'Chitundu Phiri', field: 'administration' },
];

export function unsplashSrc(id: string, width: number) {
  return `https://images.unsplash.com/${id}?w=${width}&q=70&auto=format&fit=crop`;
}

export function unsplashSrcSet(id: string, widths: number[] = [480, 800, 1200, 1800]) {
  return widths.map((w) => `${unsplashSrc(id, w)} ${w}w`).join(', ');
}
