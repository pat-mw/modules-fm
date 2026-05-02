/**
 * oRPC router composition entry point. Consumed by `@modules-fm/router`'s
 * `appRouter` (composes `coreRouter + moduleRouters` so the platform's
 * `/api/orpc/*` exposes module-contributed surfaces).
 *
 * Why explicit per-module imports rather than walking
 * `MODULE_REGISTRY`: `ModuleExport.orpcRouter` is typed `unknown` on
 * the registry side (oRPC's router types are deeply generic — see
 * `module-kit/types.ts:151`). Pulling each module's router through a
 * named export here preserves its full procedure-level types end-to-
 * end into `RouterClient<AppRouter>` on the per-app client.
 *
 * Adding a module with a router is one new line each in the import
 * block and the export object. Modules without a router (block-only
 * `hero`, `links`) don't appear here.
 */

import { showsRouter } from './shows/server/orpc';
import { streamRouter } from './stream/server/orpc';

export const moduleRouters = {
  shows: showsRouter,
  stream: streamRouter,
} as const;

export type ModuleRouters = typeof moduleRouters;
