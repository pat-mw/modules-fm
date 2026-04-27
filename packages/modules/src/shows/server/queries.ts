/**
 * Direct-Drizzle query helpers for the `shows` module.
 *
 * Public route renderers (`ShowsIndex`, `ShowPage`) and block Renders
 * (`upcoming-shows`, `featured-show`) call these inside
 * `unstable_cache(...)` wrappers — server-side, in-process, no oRPC
 * round-trip. This matches the architecture spec's caching pattern
 * and avoids the overhead of going through the public router for
 * SSR (the `public.*` procedures still exist on the router for any
 * future external API consumer; they're not used here).
 *
 * Every helper takes `tenantId` first so callers must explicitly
 * pass the resolved tenant — there's no implicit context.
 */

import { and, asc, desc, eq, gte, lt } from 'drizzle-orm';

import { db } from '@modules-fm/db';

import { shows, type Show } from '../schema';

/**
 * Upcoming shows for a tenant, sorted by artist override then date.
 *
 * Caller is responsible for tagging the `unstable_cache` wrapper with
 * `tenant:{id}:shows` so the `revalidateTag` calls on mutation
 * (`create` / `update` / `remove` / `reorder`) bust the right tags.
 */
export async function loadUpcomingShows(
  tenantId: string,
  limit?: number,
): Promise<Show[]> {
  const query = db
    .select()
    .from(shows)
    .where(and(eq(shows.tenantId, tenantId), gte(shows.startsAt, new Date())))
    .orderBy(asc(shows.position), asc(shows.startsAt));
  return limit ? query.limit(limit) : query;
}

/**
 * All shows (past + upcoming) for a tenant, sorted the same way.
 * Used when `tenant.moduleSettings.shows.showPastShows` is true on
 * the public listing.
 */
export async function loadAllShows(
  tenantId: string,
  limit?: number,
): Promise<Show[]> {
  const query = db
    .select()
    .from(shows)
    .where(eq(shows.tenantId, tenantId))
    .orderBy(asc(shows.position), asc(shows.startsAt));
  return limit ? query.limit(limit) : query;
}

/**
 * Past shows only, most-recent first. Useful for any future
 * archive-style block; not consumed by the v1 listings.
 */
export async function loadPastShows(
  tenantId: string,
  limit?: number,
): Promise<Show[]> {
  const now = new Date();
  const query = db
    .select()
    .from(shows)
    .where(and(eq(shows.tenantId, tenantId), lt(shows.startsAt, now)))
    .orderBy(desc(shows.startsAt));
  return limit ? query.limit(limit) : query;
}

/**
 * Single show by tenant-scoped slug. Returns `null` for missing /
 * cross-tenant.
 */
export async function loadShowBySlug(
  tenantId: string,
  slug: string,
): Promise<Show | null> {
  const [row] = await db
    .select()
    .from(shows)
    .where(and(eq(shows.tenantId, tenantId), eq(shows.slug, slug)))
    .limit(1);
  return row ?? null;
}

/**
 * Single show by id. Used by `featured-show/Render` to resolve the
 * pointer-style config to a row.
 */
export async function loadShowById(
  tenantId: string,
  id: string,
): Promise<Show | null> {
  const [row] = await db
    .select()
    .from(shows)
    .where(and(eq(shows.tenantId, tenantId), eq(shows.id, id)))
    .limit(1);
  return row ?? null;
}
