/**
 * The core router surface.
 *
 * Composed here as a plain object so `apps/web`'s root router can
 * spread it alongside module routers from `@modules-fm/modules/routers`:
 *
 * ```ts
 * // apps/web/server/root-router.ts
 * import { coreRouter } from '@modules-fm/orpc/router-core';
 * import { moduleRouters } from '@modules-fm/modules/routers';
 *
 * export const appRouter = {
 *   ...coreRouter,
 *   modules: moduleRouters,
 * };
 * ```
 *
 * Keeping the composition in the app (not here) prevents `@modules-fm/orpc`
 * from taking a dep on `@modules-fm/modules` — the two packages stay
 * decoupled exactly as the monorepo dep graph requires.
 */

import { authRouter } from './routers/auth.js';
import { tenantsRouter } from './routers/tenants.js';
import { membersRouter } from './routers/members.js';
import { pagesRouter } from './routers/pages.js';
import { pageBlocksRouter } from './routers/pageBlocks.js';
import { tenantModulesRouter } from './routers/tenantModules.js';
import { domainsRouter } from './routers/domains.js';
import { assetsRouter } from './routers/assets.js';
import { adminRouter } from './routers/admin.js';

export const coreRouter = {
  auth: authRouter,
  tenants: tenantsRouter,
  members: membersRouter,
  pages: pagesRouter,
  pageBlocks: pageBlocksRouter,
  tenantModules: tenantModulesRouter,
  domains: domainsRouter,
  assets: assetsRouter,
  admin: adminRouter,
};

export type CoreRouter = typeof coreRouter;
