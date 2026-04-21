/**
 * Schema barrel — the one import the `@modules-fm/db` schema barrel reads
 * to pull module-owned tables into the migration generator.
 *
 * When a module lands with its own tables (e.g. `m_shows_shows`), it
 * exports them from `packages/modules/src/<slug>/schema.ts` and that file
 * is re-exported here:
 *
 *   export * from './shows/schema';
 *
 * Then `packages/db/src/schema/index.ts` adds a single line:
 *
 *   export * from '@modules-fm/modules/schemas';
 *
 * and drizzle-kit sees every module's tables through one stable import.
 *
 * Hero has no owned tables (block-only), so this file is intentionally
 * empty on the first land. Do NOT export anything non-table from here —
 * drizzle-kit's schema scan walks every exported value looking for pg
 * tables, and will choke on arbitrary objects.
 */

export {};
