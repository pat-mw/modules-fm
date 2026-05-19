import type { ModuleExport } from '@modules-fm/module-kit';

import heroModule from './hero';
import linksModule from './links';
import showsModule from './shows';
import streamModule from './stream';

/**
 * The single source of truth for "which modules exist in this deploy".
 *
 * Consumers:
 *   - `scripts/sync.ts` → upserts one `modules` catalog row per entry,
 *     snapshots every block's Zod schema to JSON Schema, regenerates
 *     `mount-paths.ts`.
 *   - `apps/web` block-renderer → keyed by `page_blocks.module_slug`,
 *     looks up the module, then its `blocks[page_blocks.block_slug]`,
 *     to find the `Render` component + current-version schema.
 *   - `routers.ts` → picks `.orpcRouter` off modules that have one.
 *   - `schemas.ts` → re-exports modules' schema barrels.
 *
 * Adding a new module is one edit: import its default export and add it
 * here keyed by slug. `defineModule` in the module's `index.ts` ensures
 * the shape is valid; this file just collects them.
 *
 * Keyed by slug (not number-indexed) so callers can `MODULE_REGISTRY[slug]`
 * without scanning, and TypeScript can surface typos at compile time
 * through `keyof typeof MODULE_REGISTRY`.
 */
export const MODULE_REGISTRY = {
  hero: heroModule,
  links: linksModule,
  shows: showsModule,
  stream: streamModule,
} as const satisfies Record<string, ModuleExport>;

export type ModuleSlug = keyof typeof MODULE_REGISTRY;

/**
 * Runtime lookup that narrows to `ModuleExport | undefined`. Callers that
 * have a string from the DB (not a literal) need this; the bracket form
 * with `ModuleSlug` is for call sites that already have a literal slug.
 */
export function getModule(slug: string): ModuleExport | undefined {
  return (MODULE_REGISTRY as Record<string, ModuleExport>)[slug];
}
