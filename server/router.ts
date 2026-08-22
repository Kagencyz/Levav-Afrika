export { router, publicProcedure, authedProcedure, adminProcedure, middleware } from './trpc.js';

import { router } from './trpc.js';
import { authRouter } from './routes/auth.js';
import { talentRouter } from './routes/talent.js';
import { onboardingRouter } from './routes/onboarding.js';
import { dashboardRouter } from './routes/dashboard.js';
import { organizationRouter } from './routes/organization.js';
import { taxonomyRouter } from './routes/taxonomy.js';

export const appRouter = router({
  auth: authRouter,
  dashboard: dashboardRouter,
  onboarding: onboardingRouter,
  organization: organizationRouter,
  taxonomy: taxonomyRouter,
  talent: router({
    createOwnProfile: talentRouter.create,
    updateOwnProfile: talentRouter.update,
    getOwnProfile: talentRouter.getOwnProfile,
    addItem: talentRouter.addItem,
    updateItem: talentRouter.updateItem,
    deleteItem: talentRouter.deleteItem,
    uploadImage: talentRouter.uploadImage,
    setSectionVisibility: talentRouter.setSectionVisibility,
    // list/getById are plain public reads (no auth, no known issues) —
    // needed so TalentDirectory/TalentProfile can show real profiles to
    // every visitor, not just the browser that created them. `delete`
    // stays unregistered; nothing calls it yet.
    list: talentRouter.list,
    getById: talentRouter.getById,
  }),
});

export type AppRouter = typeof appRouter;
