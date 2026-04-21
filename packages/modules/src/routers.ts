/**
 * oRPC router composition entry point. Consumed by `apps/web`'s root
 * router:
 *
 *   import { coreRouter } from '@modules-fm/orpc/router-core';
 *   import { moduleRouters } from '@modules-fm/modules/routers';
 *
 *   export const appRouter = {
 *     ...coreRouter,
 *     modules: moduleRouters,
 *   };
 *
 * Hero is block-only — no `orpcRouter` — so this object is empty on the
 * first land. When a module with a router arrives (e.g. `shows`), add it
 * here explicitly:
 *
 *   import showsModule from './shows';
 *   export const moduleRouters = {
 *     shows: showsModule.orpcRouter,
 *   };
 *
 * Why explicit rather than walking `MODULE_REGISTRY`: `ModuleExport.orpcRouter`
 * is typed `unknown` (oRPC's router types are deeply generic — see the
 * module-kit `types.ts` doc for why). Explicit per-module access here
 * preserves each router's full type end-to-end into the app's root router.
 */

export const moduleRouters = {} as const;

export type ModuleRouters = typeof moduleRouters;
