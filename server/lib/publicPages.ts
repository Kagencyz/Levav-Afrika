/** The pages anyone may read and search engines should know, with the name of their words (PDR-0060). */
export const SITE = 'https://www.levavtalent.com';
export const PUBLIC_PAGES = {
  '/': 'home',
  '/opportunities': 'jobs',
  '/job-alerts': 'alerts',
  '/employers': 'employers',
  '/about': 'about',
  '/how-we-use-ai': 'ai',
  '/contact': 'contact',
  '/privacy': 'privacy',
  '/terms': 'terms',
} as const;
export type PublicPath = keyof typeof PUBLIC_PAGES;
