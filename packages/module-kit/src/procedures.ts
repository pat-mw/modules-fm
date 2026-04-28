/**
 * oRPC procedure factories and context types, re-exported so modules
 * only ever import from `@modules-fm/module-kit`:
 *
 *   import {
 *     moduleProcedure,
 *     publicTenantProcedure,
 *     type ModuleContextExtras,
 *   } from '@modules-fm/module-kit';
 *
 * Keeping the re-export here (rather than making modules import from
 * `@modules-fm/orpc` directly) means the kit owns the full public surface
 * for module authors. If oRPC's procedure API shape changes, the kit is
 * the single adaptation layer.
 *
 * Note on value vs. type re-exports:
 *   - `moduleProcedure` / `publicTenantProcedure` are runtime values
 *     (procedure builders called at module-init time), so they must use
 *     `export { ... } from` — not `export type`.
 *   - The context extras are pure types; `export type { ... } from` is
 *     correct and keeps the runtime import graph narrow.
 */

export {
  moduleProcedure,
  publicTenantProcedure,
} from '@modules-fm/orpc';

export type {
  AuthUser,
  BaseContext,
  CoreRouter,
  ModuleContextExtras,
  ResolvedTenant,
  TenantContextExtras,
  TenantModuleLoader,
} from '@modules-fm/orpc';
