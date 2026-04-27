/**
 * `@modules-fm/router` — the platform's composed root router.
 *
 * Sits at the top of the package dep graph: depends on
 * `@modules-fm/orpc` (for `coreRouter`) AND `@modules-fm/modules` (for
 * `moduleRouters`). Below those, the dep graph stays acyclic — neither
 * orpc nor modules pulls back on this package.
 *
 * `apps/web` is the only consumer today. It imports `appRouter` and
 * `AppRouter` from here, binds the fetch handler, and types its
 * per-app HTTP client. Future apps that serve the same platform
 * (preview, mobile companion, etc.) can do the same without
 * re-deriving the composition.
 *
 * The shape:
 *
 *   appRouter = {
 *     ...coreRouter,           // platform procedures (auth, tenants, …)
 *     modules: moduleRouters,  // module-contributed routers, keyed by slug
 *   }
 *
 * Adding or removing a module is a one-liner edit in
 * `packages/modules/src/routers.ts` — this file picks it up
 * automatically because `moduleRouters` is a plain object spread.
 */

import { coreRouter } from '@modules-fm/orpc/router-core';
import { moduleRouters } from '@modules-fm/modules/routers';

export const appRouter = {
  ...coreRouter,
  modules: moduleRouters,
} as const;

export type AppRouter = typeof appRouter;
