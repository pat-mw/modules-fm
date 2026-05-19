/**
 * Module-owned tables for the `stream` module.
 *
 * Naming follows the platform convention (prefix `m_<moduleSlug>_`,
 * cascade-delete on tenants, every row carries `tenant_id` as the
 * first column after `id`). Re-exported from
 * `packages/modules/src/schemas.ts` and (via the modules schemas
 * barrel) from `packages/db/src/schema/index.ts` so drizzle-kit's
 * migration generator picks them up.
 *
 * Tables:
 *   - `m_stream_albums` — release/EP/single grouping. `slug` is
 *     tenant-scoped, drives `/music/albums/<slug>` URLs.
 *     `coverAssetId` references the existing `assets` table by id
 *     (no FK declared — same loose-cascade pattern as `shows.coverAssetId`).
 *   - `m_stream_tracks` — individual tracks. `albumId` is nullable
 *     (singles), `audioAssetId` is nullable (track shell without
 *     uploaded audio — supports the slice H "create row first, upload
 *     audio second" flow). Public catalog reads filter
 *     `audioAssetId IS NOT NULL`.
 *
 * Visibility model (slice F per `update_16_streaming-spec.md` §5.2):
 *   `'public'` — listed in catalog blocks, visible at canonical URL.
 *   `'private'` — hidden from catalog, canonical URL 404s, audio only
 *     accessible via authenticated `tenantProcedure` reads OR an
 *     active `m_stream_share_links` row (slice I).
 *   No `'unlisted'` — collapsed into "private + share link" in slice I.
 *
 * Index strategy:
 *   - `(tenant_id, slug)` UNIQUE on both — URL routing looks up by
 *     `(tenantId, slug)` and the constraint enforces tenant-scoped
 *     uniqueness.
 *   - Albums: `(tenant_id, release_date desc, position)` — composite
 *     covers the canonical "newest first, with artist override"
 *     sort used by `discography-grid`, `latest-release`, etc.
 *   - Tracks: `(tenant_id, album_id, position)` — composite covers
 *     "all tracks for album, ordered" (the album-detail page).
 *
 * `accent` is per-album (not per-track) — drives waveform glow,
 * AlbumCard gradients, etc. Hex colour string. Validated at the oRPC
 * boundary; the column is loose `text` here.
 *
 * `externalLinks` is a flat `Record<string, string>` — keys like
 * `spotify`, `bandcamp`, `apple-music`. Validated at the oRPC
 * boundary; column stores arbitrary JSONB.
 */

import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  date,
} from 'drizzle-orm/pg-core';

import { tenants } from '@modules-fm/db/schema/core';

export const streamVisibility = pgEnum('stream_visibility', [
  'public',
  'private',
]);

export const streamAlbums = pgTable(
  'm_stream_albums',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    releaseDate: date('release_date'), // nullable — drafts/EPs without firm date
    genre: text('genre'),
    description: text('description'), // markdown
    accent: text('accent').notNull().default('#888888'), // hex; validated at oRPC
    externalLinks: jsonb('external_links')
      .$type<Record<string, string>>()
      .default({})
      .notNull(),
    coverAssetId: uuid('cover_asset_id'), // loose ref to public.assets; cascade is best-effort at the module CRUD layer
    position: integer('position').notNull().default(0), // drag-reorder override
    visibility: streamVisibility('visibility').notNull().default('public'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex('m_stream_albums_tenant_slug_idx').on(t.tenantId, t.slug),
    index('m_stream_albums_tenant_order_idx').on(
      t.tenantId,
      t.releaseDate,
      t.position,
    ),
  ],
);

export const streamTracks = pgTable(
  'm_stream_tracks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    albumId: uuid('album_id').references(() => streamAlbums.id, {
      onDelete: 'cascade',
    }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    position: integer('position'), // nullable — singles have no in-album position
    durationSec: integer('duration_sec'), // null until probed (slice G writes on register)
    /**
     * 140 normalised peaks ([0..1]) extracted browser-side at upload
     * via a Web Worker (decodeAudioData → mean-abs downsample). Drives
     * the real <Waveform> silhouette. Nullable: legacy rows + tracks
     * whose decode failed render via the LCG fallback in <Waveform>.
     */
    peaksJson: jsonb('peaks_json').$type<number[]>(),
    audioAssetId: uuid('audio_asset_id'), // null = shell row (no audio uploaded yet)
    coverAssetId: uuid('cover_asset_id'),
    visibility: streamVisibility('visibility').notNull().default('public'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    uniqueIndex('m_stream_tracks_tenant_slug_idx').on(t.tenantId, t.slug),
    index('m_stream_tracks_tenant_album_pos_idx').on(
      t.tenantId,
      t.albumId,
      t.position,
    ),
  ],
);

export type StreamAlbum = typeof streamAlbums.$inferSelect;
export type NewStreamAlbum = typeof streamAlbums.$inferInsert;
export type StreamTrack = typeof streamTracks.$inferSelect;
export type NewStreamTrack = typeof streamTracks.$inferInsert;

/* ─── share links ─────────────────────────────────────────────── */

/**
 * `scope` enum for `m_stream_share_links`. Determines whether the
 * link points at a single track or an entire album. The
 * `track_id`/`album_id` FK columns mirror the choice; the
 * `share_link_target_check` CHECK constraint enforces "exactly
 * one is set".
 */
export const streamShareLinkScope = pgEnum('stream_share_link_scope', [
  'track',
  'album',
]);

/**
 * Anonymous share links per `update_16_streaming-spec.md` §6. The
 * primary-key uuid is the token in the URL — random, ~122 bits of
 * entropy, not enumerable in practice. Visibility on the linked
 * row is irrelevant: a valid (not-revoked, not-expired) share link
 * grants signed-URL access regardless.
 *
 * Slice I scope: scope = `track | album`, optional `expiresAt`,
 * `revokedAt` for tombstoning, simple `accessCount` counter. Per-
 * version pinning (`versionId`) is reserved for slice J — the
 * column lands now so a future migration is just data, not schema.
 *
 * No `createdBy` FK today — multi-user-per-tenant ships its own
 * workstream first (see `scratchpads/tenants/multi-user-kickoff.md`).
 * Tenant scope is sufficient until then.
 */
export const streamShareLinks = pgTable(
  'm_stream_share_links',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    tenantId: uuid('tenant_id')
      .notNull()
      .references(() => tenants.id, { onDelete: 'cascade' }),
    scope: streamShareLinkScope('scope').notNull(),
    trackId: uuid('track_id').references(() => streamTracks.id, {
      onDelete: 'cascade',
    }),
    albumId: uuid('album_id').references(() => streamAlbums.id, {
      onDelete: 'cascade',
    }),
    versionId: uuid('version_id'), // reserved for slice J track-versioning
    label: text('label'),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    accessCount: integer('access_count').notNull().default(0),
    lastAccessedAt: timestamp('last_accessed_at', { withTimezone: true }),
    revokedAt: timestamp('revoked_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    // Exactly one of (trackId, albumId) is set — keyed off `scope`.
    check(
      'm_stream_share_links_target_check',
      sql`(
        (${t.scope} = 'track' AND ${t.trackId} IS NOT NULL AND ${t.albumId} IS NULL)
        OR
        (${t.scope} = 'album' AND ${t.albumId} IS NOT NULL AND ${t.trackId} IS NULL)
      )`,
    ),
    index('m_stream_share_links_tenant_idx').on(t.tenantId, t.createdAt),
    index('m_stream_share_links_track_idx').on(t.trackId),
    index('m_stream_share_links_album_idx').on(t.albumId),
  ],
);

export type StreamShareLink = typeof streamShareLinks.$inferSelect;
export type NewStreamShareLink = typeof streamShareLinks.$inferInsert;
