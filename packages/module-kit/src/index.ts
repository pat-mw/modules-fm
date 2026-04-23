/**
 * `@modules-fm/module-kit` — the SDK module authors import from.
 *
 * This package is source-only (consumers transpile). The root barrel
 * is **client-safe**: importing it from a React client component (e.g.
 * the page builder's inspector pulling a block's `Editor`) must NOT
 * pull server-only code into the client bundle. To preserve that
 * guarantee, oRPC procedures are **not** re-exported here — they live
 * on the `./procedures` subpath and pull `next/headers` transitively
 * via `@modules-fm/orpc`, which Next refuses to bundle into a client
 * component.
 *
 * Surfaces:
 *   - Types: `Manifest`, `Capabilities`, `BlockDef`, `ModuleExport`,
 *     `TenantContext`, `BlockRenderProps`, `BlockEditorProps`,
 *     `ModuleDashboardSlots` → this barrel + `./types`
 *   - Identity helpers: `defineModule`, `defineBlock` → this barrel +
 *     `./define`
 *   - Block-config migration: `Migration`, `defineMigration`,
 *     `runMigrations` → this barrel + `./versioning`
 *   - oRPC procedures: `moduleProcedure`, `publicTenantProcedure` +
 *     their context types → **`./procedures` only** (server contexts)
 *
 * Module authors importing runtime values pick based on what they need:
 *
 *   // manifest / blocks (client + server safe)
 *   import { defineModule, defineBlock, type ModuleExport } from '@modules-fm/module-kit';
 *
 *   // server router (server-only)
 *   import { moduleProcedure, publicTenantProcedure } from '@modules-fm/module-kit/procedures';
 *
 * Invariants (from `apps/docs/content/docs/monorepo.mdx`):
 *   - The kit never imports from `@modules-fm/modules` (the consumer).
 *   - The kit re-exports from `@modules-fm/orpc` only through
 *     `./procedures` — never through the barrel — so the client
 *     bundle stays clean.
 */

export * from './types';
export * from './define';
export * from './versioning';
