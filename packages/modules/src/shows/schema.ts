/**
 * Module-owned table for the `shows` module.
 *
 * Naming follows the platform convention: prefix `m_<moduleSlug>_`,
 * cascade-delete on tenants, every row carries `tenant_id` as the
 * first column after `id`. Re-exported from
 * `packages/modules/src/schemas.ts` and (via the modules schemas
 * barrel) from `packages/db/src/schema/index.ts` so drizzle-kit's
 * migration generator picks it up.
 *
 * Index strategy:
 *   - `(tenant_id, slug)` UNIQUE → URL routing for
 *     `/shows/[showSlug]` looks up by `(tenantId, slug)` and the
 *     unique constraint enforces no slug collisions per tenant.
 *   - `(tenant_id, position, starts_at)` → composite covers the
 *     canonical sort: artist override (`position`) first, then
 *     chronological. `position` defaults to 0 so untouched shows
 *     order naturally by date.
 *
 * Description is markdown — rendered through
 * `@modules-fm/ui/components/markdown`'s `<Markdown>` (v1) inside
 * the show detail page.
 *
 * `coverAssetId` references the `assets` table by id but is not
 * declared as a foreign key. The cascade is best-effort on the
 * module's `remove` handler; orphan assets are accepted as a v1
 * limitation — full reference counting lands later.
 */

import {
  index,
  integer,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { tenants } from '@modules-fm/db/schema/core';

export const shows = pgTable(
  'm_shows_shows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    venue: text('venue').notNull(),
    city: text('city').notNull(),
    country: text('country'),
    description: text('description'), // markdown
    ticketUrl: text('ticket_url'),
    coverAssetId: uuid('cover_asset_id'),
    position: integer('position').notNull().default(0), // drag-reorder override
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('m_shows_shows_tenant_slug_idx').on(t.tenantId, t.slug),
    index('m_shows_shows_tenant_order_idx').on(t.tenantId, t.position, t.startsAt),
  ],
);

export type Show = typeof shows.$inferSelect;
export type NewShow = typeof shows.$inferInsert;
