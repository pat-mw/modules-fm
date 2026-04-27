/**
 * Schema barrel. Powers the runtime Drizzle client's typed `db.query.*`
 * surface — only re-exports core tables here, intentionally NOT
 * module-owned tables.
 *
 * Why: importing `@modules-fm/modules/schemas` from this file would
 * close a `db → modules` workspace cycle (modules already depends on
 * db). Turborepo blocks the build, and pnpm circular workspace deps
 * are a pain even when they install. Module-owned tables are visible
 * to drizzle-kit's migration generator via a multi-path `schema`
 * setting in `packages/db/drizzle.config.ts`, which reads source
 * files directly — no Node import resolution, no cycle.
 *
 * Module code that uses Drizzle (e.g. `shows/server/queries.ts`)
 * imports each table object directly from its module's `schema.ts`
 * (`import { shows } from '../schema'`), which is the cleaner path
 * regardless and avoids relying on the typed `db.query.shows` form.
 */

export * from './core';
