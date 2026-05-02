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

import { adminRouter } from './routers/admin';
import { assetsRouter } from './routers/assets';
import { authRouter } from './routers/auth';
import { domainsRouter } from './routers/domains';
import { editorRouter } from './routers/editor';
import { healthRouter } from './routers/health';
import { membersRouter } from './routers/members';
import { pageBlocksRouter } from './routers/pageBlocks';
import { pagesRouter } from './routers/pages';
import { tenantModulesRouter } from './routers/tenantModules';
import { tenantSettingsRouter } from './routers/tenant-settings';
import { tenantsRouter } from './routers/tenants';

export const coreRouter = {
  health: healthRouter,
  auth: authRouter,
  tenants: tenantsRouter,
  members: membersRouter,
  pages: pagesRouter,
  pageBlocks: pageBlocksRouter,
  tenantModules: tenantModulesRouter,
  tenantSettings: tenantSettingsRouter,
  domains: domainsRouter,
  assets: assetsRouter,
  admin: adminRouter,
  editor: editorRouter,
};

export type CoreRouter = typeof coreRouter;
