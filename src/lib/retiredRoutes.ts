/**
 * Prototype routes retired by PDR-0025. Each page behind these paths ran on
 * sample data (MOCK_* arrays, levavData, localStorage), so it could show a
 * member things that are not true. Old links and bookmarks now land on the
 * nearest working page. A path leaves this list when its surface is built on
 * real data and passes review.
 */
export const RETIRED_ROUTES: readonly (readonly [from: string, to: string])[] = [
  ['/feed', '/'],
  ['/learn', '/'],
  ['/impact', '/'],
  ['/quickwork', '/opportunities'],
  ['/smart-match', '/opportunities'],
  ['/market-intel', '/opportunities'],
  ['/levav28', '/wri'],
  ['/skill-gap', '/wri'],
  ['/talent/analytics', '/wri'],
  ['/messages', '/profile/create#requests'],
  ['/champion-apply', '/contact'],
  ['/onboarding', '/welcome'],
  ['/booking/:talentId', '/talent'],
  ['/employer/analytics', '/employer/jobs'],
  ['/admin', '/admin/jobs'],
  ['/payments/:bookingId', '/dashboard'],
  ['/contract/:bookingId', '/dashboard'],
  ['/projects', '/dashboard'],
  ['/screening', '/dashboard'],
  ['/content-studio', '/dashboard'],
  ['/settings', '/dashboard'],
  ['/shader-demo', '/'],
];
