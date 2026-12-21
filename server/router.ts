export { router, publicProcedure, authedProcedure, adminProcedure, middleware } from './trpc.js';

import { router } from './trpc.js';
import { authRouter } from './routes/auth.js';
import { talentRouter } from './routes/talent.js';
import { onboardingRouter } from './routes/onboarding.js';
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
import { employerSearchRouter } from './routes/employerSearch.js';
import { photoRouter } from './routes/photo.js';
import { phoneRouter } from './routes/phone.js';
import { quickworkBookingRouter } from './routes/quickworkBooking.js';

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
  // Employer saved searches (EMP-002): verified employers only.
  employerSearch: employerSearchRouter,
  // PDR-0035: talent photos.
  photo: photoRouter,
  // PDR-0036: phone check and QuickWork bookings.
  phone: phoneRouter,
  booking: quickworkBookingRouter,
});

export type AppRouter = typeof appRouter;
