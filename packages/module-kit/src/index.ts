/**
 * `@modules-fm/module-kit` — the SDK module authors import from.
 *
 * This package is source-only (consumers transpile) and contains:
 *
 *   - Types: `Manifest`, `Capabilities`, `BlockDef`, `ModuleExport`,
 *     `TenantContext`, `BlockRenderProps`, `BlockEditorProps`,
 *     `ModuleDashboardSlots` → `./types`
 *   - Identity helpers: `defineModule`, `defineBlock` → `./define`
 *   - Re-exported oRPC procedures: `moduleProcedure`,
 *     `publicTenantProcedure` + their context types → `./procedures`
 *   - Block-config migration: `Migration`, `defineMigration`,
 *     `runMigrations` → `./versioning`
 *
 * Module authors import everything from the root:
 *
 *   import {
 *     defineModule, defineBlock,
 *     moduleProcedure, publicTenantProcedure,
 *     defineMigration, runMigrations,
 *     type Manifest, type ModuleExport,
 *   } from '@modules-fm/module-kit';
 *
 * The subpath exports exist so consumers that want just one surface
 * (e.g. build-time scripts that only read `Manifest`) can skip the rest.
 *
 * Invariants (from `apps/docs/content/docs/monorepo.mdx`):
 *   - The kit never imports from `@modules-fm/modules` (the consumer).
 *   - The kit re-exports from `@modules-fm/orpc` (not the other way).
 */

export * from './types';
export * from './define';
export * from './procedures';
export * from './versioning';
