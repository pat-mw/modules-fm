/**
 * Schema barrel — the one import the `@modules-fm/db` schema barrel
 * reads to pull module-owned tables into the migration generator.
 *
 * Consumed via `packages/db/src/schema/index.ts`:
 *
 *   export * from '@modules-fm/modules/schemas';
 *
 * That single line gives drizzle-kit visibility into every module's
 * tables. Adding a module with its own table is one new line here.
 *
 * Strict re-export rule: every export from this file must be a
 * `pgTable` instance. drizzle-kit's schema scan walks every exported
 * value looking for tables, and chokes on arbitrary objects. Type
 * exports stay in the module's own `schema.ts` and are not re-
 * exported here.
 */

export { shows } from './shows/schema';
export {
  streamAlbums,
  streamTracks,
  streamShareLinks,
} from './stream/schema';
