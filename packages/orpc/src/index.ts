/**
 * `@modules-fm/orpc` — the contract layer.
 *
 * Subpath-aware exports for the common imports. Callers that need a
 * specific piece should import from the subpath to keep bundles small:
 *
 *   - `@modules-fm/orpc/procedures` — procedure factories (used by
 *      modules via `@modules-fm/module-kit`)
 *   - `@modules-fm/orpc/router-core` — core-router composition
 *   - `@modules-fm/orpc/server` — fetch handler for the Next route
 *   - `@modules-fm/orpc/client/server` — in-process RSC caller
 *   - `@modules-fm/orpc/client/react` — TanStack Query client factory
 *
 * This file is the grab-bag for everything else: context types and the
 * procedure factories for apps that just want the whole surface.
 */

export { buildContext } from './context.js';
export type {
  BaseContext,
  TenantContextExtras,
  PlatformAdminContextExtras,
  ModuleContextExtras,
  TenantModuleLoader,
  AuthUser,
  ResolvedTenant,
} from './context.js';

export {
  publicProcedure,
  authedProcedure,
  tenantProcedure,
  platformAdminProcedure,
  moduleProcedure,
  publicTenantProcedure,
} from './procedures.js';

export { coreRouter, type CoreRouter } from './router-core.js';

export {
  ORPCError,
  isDefinedError,
  safe,
  notImplemented,
  unauthorized,
  forbidden,
  notFound,
  badRequest,
  conflict,
} from './errors.js';
