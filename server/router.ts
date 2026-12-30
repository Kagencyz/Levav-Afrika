export { router, publicProcedure, authedProcedure, adminProcedure, middleware } from './trpc.js';

import { router } from './trpc.js';
import { authRouter } from './routes/auth.js';
import { talentRouter } from './routes/talent.js';
import { onboardingRouter } from './routes/onboarding.js';
import { cvRouter } from './routes/cv.js';
import { dashboardRouter } from './routes/dashboard.js';
import { organizationRouter } from './routes/organization.js';
import { taxonomyRouter } from './routes/taxonomy.js';
import { jobsRouter } from './routes/jobs.js';
import { wriRouter } from './routes/wri.js';
import { cvImportRouter } from './routes/cvImport.js';
import { adminRouter } from './routes/admin.js';
import { scoutRouter } from './routes/scout.js';
import { pledgeRouter } from './routes/pledge.js';
import { paymentsRouter } from './routes/payments.js';
import { quickworkRouter } from './routes/quickwork.js';
import { certificatesRouter } from './routes/certificates.js';
import { quickworkReviewsRouter, quickworkShowcaseRouter } from './routes/quickworkShowcase.js';
import { photoRouter } from './routes/photo.js';
import { phoneRouter } from './routes/phone.js';
import { quickworkBookingRouter } from './routes/quickworkBooking.js';
import { quickworkNoticesRouter } from './routes/quickworkNotices.js';
import { quickworkOffersRouter } from './routes/quickworkOffers.js';
import { alertsRouter } from './routes/alerts.js';
import { jobAlertsRouter } from './routes/jobAlerts.js';
import { applicationsRouter } from './routes/applications.js';
import { lettersRouter } from './routes/letters.js';
import { levav28Router } from './routes/levav28.js';

export const appRouter = router({
  auth: authRouter,
  dashboard: dashboardRouter,
  onboarding: onboardingRouter,
  organization: organizationRouter,
  taxonomy: taxonomyRouter,
  jobs: jobsRouter,
  // WP-0701 (PDR-0021): the whole talent router. The old public list/getById
  // reads were removed: talent profiles are for verified employers only.
  talent: talentRouter,
  wri: wriRouter,
  cvImport: cvImportRouter,
  admin: adminRouter,
  scout: scoutRouter,
  // PDR-0032: the Levav Pledge.
  pledge: pledgeRouter,
  // PDR-0034: payments (Lenco), read-only for members.
  payments: paymentsRouter,
  // PDR-0033: QuickWork.
  quickwork: quickworkRouter,
  // PDR-0054: certificates for entries under Education.
  certificates: certificatesRouter,
  // PDR-0035: talent photos.
  photo: photoRouter,
  // PDR-0036: phone check and QuickWork bookings.
  phone: phoneRouter,
  booking: quickworkBookingRouter,
  offers: quickworkOffersRouter,
  notices: quickworkNoticesRouter,
  // PDR-0067: pictures of work, and reviews of paid bookings.
  showcase: quickworkShowcaseRouter,
  reviews: quickworkReviewsRouter,
  // Levav 28 practice (PDR-0023): the person confirms their own level.
  levav28: levav28Router,
  // PDR-0046: new-match alerts and cover letter polish.
  alerts: alertsRouter,
  // PDR-0059: job alerts by email.
  jobAlerts: jobAlertsRouter,
  // PDR-0052: applications emailed to employers when the member presses send.
  applications: applicationsRouter,
  // PDR-0053: better wording for the member's own CV.
  cv: cvRouter,
  letters: lettersRouter,
});

export type AppRouter = typeof appRouter;
