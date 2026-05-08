/**
 * Direct-Drizzle query helpers for the `stream` module.
 *
 * Mirrors the `shows/server/queries.ts` pattern: SSR loaders +
 * oRPC procedures both call these helpers, keeping read logic in
 * one place. Every function takes `tenantId` first — there's no
 * implicit context.
 *
 * Visibility tiers (per `update_16_streaming-spec.md` §5.3):
 *   - `'public'` callers see only `visibility = 'public'` rows.
 *     Audio URLs are signed with a **24h** TTL.
 *   - `'auth'` callers (any tenantProcedure consumer, slice H) see
 *     all visibilities. Audio URLs are signed with a **15min**
 *     TTL.
 *
 * Tracks without an `audioAssetId` are filtered out of all reads
 * here — until slice G ships the upload UI, the only way an asset
 * id lands on a row is via the seed. The schema keeps the column
 * nullable so slice H's "create row first, upload second" flow
 * works; the dashboard manager uses a separate auth-tier query
 * that does NOT filter on `audioAssetId IS NOT NULL`.
 */

import { and, asc, desc, eq, inArray, isNotNull, sql } from 'drizzle-orm';

import { db } from '@modules-fm/db';
import { assets } from '@modules-fm/db/schema/core';
import { signAudioReadUrl } from '@modules-fm/db/storage/server';
import { getAssetPublicUrl } from '@modules-fm/db/storage/url';

import { streamAlbums, streamTracks } from '../schema';
import type { AlbumRow, TrackRow } from './types';

export type CallerTier = 'public' | 'auth';

const TTL_PUBLIC_SECONDS = 60 * 60 * 24; // 24h
const TTL_AUTH_SECONDS = 60 * 15; // 15 min

function ttlFor(tier: CallerTier): number {
  return tier === 'public' ? TTL_PUBLIC_SECONDS : TTL_AUTH_SECONDS;
}

/**
 * Visibility predicate for a query builder. `'public'` filters to
 * `visibility = 'public'` only; `'auth'` returns every row.
 */
function visibilityCond(table: typeof streamAlbums | typeof streamTracks, tier: CallerTier) {
  return tier === 'public' ? eq(table.visibility, 'public') : sql`true`;
}

type AlbumDbRow = typeof streamAlbums.$inferSelect;

/**
 * Map a `streamAlbums` DB row + its joined cover storage key to the
 * `AlbumRow` DTO consumed by blocks.
 */
function toAlbumRow(row: AlbumDbRow, coverStorageKey: string | null): AlbumRow {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    releaseDate: row.releaseDate ?? '',
    genre: row.genre,
    coverUrl: coverStorageKey ? getAssetPublicUrl(coverStorageKey) : null,
    coverAssetId: row.coverAssetId,
    description: row.description,
    externalLinks:
      row.externalLinks && Object.keys(row.externalLinks).length > 0
        ? row.externalLinks
        : null,
    accent: row.accent,
    visibility: row.visibility,
  };
}

/**
 * Sign every track's audio URL in parallel. Returns DTOs with
 * `audioUrl` populated. Tracks whose sign request fails are
 * dropped (caller decides whether that's an error or a soft skip).
 */
async function buildTrackRows(
  rows: Array<typeof streamTracks.$inferSelect & {
    audioStorageKey: string | null;
    coverStorageKey: string | null;
    accent: string | null;
  }>,
  tier: CallerTier,
): Promise<TrackRow[]> {
  const ttl = ttlFor(tier);
  const out = await Promise.all(
    rows.map(async (r): Promise<TrackRow | null> => {
      // Tracks must have an audio asset to render; queries below
      // already filter `audioAssetId IS NOT NULL`, but defence-in-depth
      // here in case the join finds no matching `assets` row.
      if (!r.audioStorageKey) return null;
      const audioUrl = await signAudioReadUrl(r.audioStorageKey, ttl);
      if (!audioUrl) return null;
      return {
        id: r.id,
        slug: r.slug,
        albumId: r.albumId,
        title: r.title,
        durationSec: r.durationSec,
        audioUrl,
        coverUrl: r.coverStorageKey ? getAssetPublicUrl(r.coverStorageKey) : null,
        coverAssetId: r.coverAssetId,
        audioAssetId: r.audioAssetId,
        position: r.position,
        accent: r.accent,
        peaks: r.peaksJson ?? null,
        visibility: r.visibility,
      };
    }),
  );
  return out.filter((t): t is TrackRow => t !== null);
}

/**
 * List albums for a tenant, newest-first by release date (nulls last)
 * with `position` as the tiebreaker. Filters by visibility per tier.
 */
export async function loadAlbums(
  tenantId: string,
  tier: CallerTier,
  limit = 50,
): Promise<AlbumRow[]> {
  const coversTable = assets;
  const rows = await db
    .select({
      album: streamAlbums,
      coverStorageKey: coversTable.storageKey,
    })
    .from(streamAlbums)
    .leftJoin(coversTable, eq(coversTable.id, streamAlbums.coverAssetId))
    .where(and(eq(streamAlbums.tenantId, tenantId), visibilityCond(streamAlbums, tier)))
    .orderBy(desc(streamAlbums.releaseDate), asc(streamAlbums.position))
    .limit(limit);
  return rows.map((r) => toAlbumRow(r.album, r.coverStorageKey));
}

/** Most-recent album, or null. */
export async function loadLatestAlbum(
  tenantId: string,
  tier: CallerTier,
): Promise<AlbumRow | null> {
  const list = await loadAlbums(tenantId, tier, 1);
  return list[0] ?? null;
}

/** Single album by tenant-scoped slug + its tracks. */
export async function loadAlbumBySlug(
  tenantId: string,
  slug: string,
  tier: CallerTier,
): Promise<{ album: AlbumRow; tracks: TrackRow[] } | null> {
  const [albumRow] = await db
    .select({
      album: streamAlbums,
      coverStorageKey: assets.storageKey,
    })
    .from(streamAlbums)
    .leftJoin(assets, eq(assets.id, streamAlbums.coverAssetId))
    .where(
      and(
        eq(streamAlbums.tenantId, tenantId),
        eq(streamAlbums.slug, slug),
        visibilityCond(streamAlbums, tier),
      ),
    )
    .limit(1);
  if (!albumRow) return null;

  const tracks = await loadTracksForAlbum(tenantId, albumRow.album.id, tier);
  return { album: toAlbumRow(albumRow.album, albumRow.coverStorageKey), tracks };
}

/** Single album by id + its tracks. */
export async function loadAlbumById(
  tenantId: string,
  id: string,
  tier: CallerTier,
): Promise<{ album: AlbumRow; tracks: TrackRow[] } | null> {
  const [albumRow] = await db
    .select({
      album: streamAlbums,
      coverStorageKey: assets.storageKey,
    })
    .from(streamAlbums)
    .leftJoin(assets, eq(assets.id, streamAlbums.coverAssetId))
    .where(
      and(
        eq(streamAlbums.tenantId, tenantId),
        eq(streamAlbums.id, id),
        visibilityCond(streamAlbums, tier),
      ),
    )
    .limit(1);
  if (!albumRow) return null;

  const tracks = await loadTracksForAlbum(tenantId, albumRow.album.id, tier);
  return { album: toAlbumRow(albumRow.album, albumRow.coverStorageKey), tracks };
}

/** Tracks for a specific album, ordered by `position` asc. */
export async function loadTracksForAlbum(
  tenantId: string,
  albumId: string,
  tier: CallerTier,
): Promise<TrackRow[]> {
  // Single album fetch resolves the accent for all of its tracks
  // — cheaper than joining `streamAlbums` per-track row.
  const [albumAccentRow] = await db
    .select({ accent: streamAlbums.accent })
    .from(streamAlbums)
    .where(
      and(eq(streamAlbums.tenantId, tenantId), eq(streamAlbums.id, albumId)),
    )
    .limit(1);
  const accent = albumAccentRow?.accent ?? null;

  const rows = await db
    .select({
      track: streamTracks,
      audioStorageKey: assets.storageKey,
    })
    .from(streamTracks)
    .innerJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .where(
      and(
        eq(streamTracks.tenantId, tenantId),
        eq(streamTracks.albumId, albumId),
        isNotNull(streamTracks.audioAssetId),
        visibilityCond(streamTracks, tier),
      ),
    )
    .orderBy(asc(streamTracks.position));

  // Resolve cover storage keys in one batched query.
  const coverIds = rows
    .map((r) => r.track.coverAssetId)
    .filter((id): id is string => id !== null);
  const covers = coverIds.length
    ? await db
        .select({ id: assets.id, storageKey: assets.storageKey })
        .from(assets)
        .where(inArray(assets.id, coverIds))
    : [];
  const coverByAssetId = new Map(covers.map((c) => [c.id, c.storageKey]));

  return buildTrackRows(
    rows.map((r) => ({
      ...r.track,
      audioStorageKey: r.audioStorageKey,
      coverStorageKey: r.track.coverAssetId
        ? (coverByAssetId.get(r.track.coverAssetId) ?? null)
        : null,
      accent,
    })),
    tier,
  );
}

/** Single track by tenant-scoped slug + its album (if any). */
export async function loadTrackBySlug(
  tenantId: string,
  slug: string,
  tier: CallerTier,
): Promise<{ track: TrackRow; album: AlbumRow | null } | null> {
  const [row] = await db
    .select({
      track: streamTracks,
      audioStorageKey: assets.storageKey,
    })
    .from(streamTracks)
    .innerJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .where(
      and(
        eq(streamTracks.tenantId, tenantId),
        eq(streamTracks.slug, slug),
        isNotNull(streamTracks.audioAssetId),
        visibilityCond(streamTracks, tier),
      ),
    )
    .limit(1);
  if (!row) return null;

  // Resolve cover for this track (sparse).
  let coverStorageKey: string | null = null;
  if (row.track.coverAssetId) {
    const [cover] = await db
      .select({ storageKey: assets.storageKey })
      .from(assets)
      .where(eq(assets.id, row.track.coverAssetId))
      .limit(1);
    coverStorageKey = cover?.storageKey ?? null;
  }

  // Resolve album + its accent (used both as the join detail returned
  // and the track's per-album accent colour).
  let album: AlbumRow | null = null;
  let accent: string | null = null;
  if (row.track.albumId) {
    const detail = await loadAlbumById(tenantId, row.track.albumId, tier);
    album = detail?.album ?? null;
    accent = album?.accent ?? null;
  }

  const [trackRow] = await buildTrackRows(
    [
      {
        ...row.track,
        audioStorageKey: row.audioStorageKey,
        coverStorageKey,
        accent,
      },
    ],
    tier,
  );
  if (!trackRow) return null;

  return { track: trackRow, album };
}

/**
 * Resolve a hand-picked set of track ids in input order. Used by
 * the `track-list` and `mini-player` blocks. Skips ids without a
 * matching audio asset rather than throwing.
 */
export async function loadTracksByIds(
  tenantId: string,
  ids: string[],
  tier: CallerTier,
): Promise<TrackRow[]> {
  if (ids.length === 0) return [];
  const rows = await db
    .select({
      track: streamTracks,
      audioStorageKey: assets.storageKey,
      accent: streamAlbums.accent,
    })
    .from(streamTracks)
    .innerJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .leftJoin(streamAlbums, eq(streamAlbums.id, streamTracks.albumId))
    .where(
      and(
        eq(streamTracks.tenantId, tenantId),
        inArray(streamTracks.id, ids),
        isNotNull(streamTracks.audioAssetId),
        visibilityCond(streamTracks, tier),
      ),
    );

  const coverIds = rows
    .map((r) => r.track.coverAssetId)
    .filter((id): id is string => id !== null);
  const covers = coverIds.length
    ? await db
        .select({ id: assets.id, storageKey: assets.storageKey })
        .from(assets)
        .where(inArray(assets.id, coverIds))
    : [];
  const coverByAssetId = new Map(covers.map((c) => [c.id, c.storageKey]));

  const tracks = await buildTrackRows(
    rows.map((r) => ({
      ...r.track,
      audioStorageKey: r.audioStorageKey,
      coverStorageKey: r.track.coverAssetId
        ? (coverByAssetId.get(r.track.coverAssetId) ?? null)
        : null,
      accent: r.accent ?? null,
    })),
    tier,
  );
  // Preserve input id order (the artist's curation).
  const byId = new Map(tracks.map((t) => [t.id, t]));
  return ids.map((id) => byId.get(id)).filter((t): t is TrackRow => t !== undefined);
}

/**
 * All tracks for a tenant, regardless of album / audio-asset
 * presence. Slice H dashboard manager uses this — artist needs to
 * see shells (rows without audio yet) so they can attach a file.
 *
 * Visibility filter still applies per tier: callers on the
 * `'public'` tier won't see private tracks even via this entry
 * point. The `audioAssetId IS NOT NULL` filter is dropped — the
 * returned `audioUrl` is the empty string when a track has no
 * audio yet (caller renders a "needs upload" affordance instead
 * of dispatching play).
 */
export async function loadAllTracks(
  tenantId: string,
  tier: CallerTier,
): Promise<TrackRow[]> {
  const rows = await db
    .select({
      track: streamTracks,
      audioStorageKey: assets.storageKey,
      accent: streamAlbums.accent,
    })
    .from(streamTracks)
    .leftJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .leftJoin(streamAlbums, eq(streamAlbums.id, streamTracks.albumId))
    .where(
      and(
        eq(streamTracks.tenantId, tenantId),
        visibilityCond(streamTracks, tier),
      ),
    )
    .orderBy(asc(streamTracks.albumId), asc(streamTracks.position));

  const coverIds = rows
    .map((r) => r.track.coverAssetId)
    .filter((id): id is string => id !== null);
  const covers = coverIds.length
    ? await db
        .select({ id: assets.id, storageKey: assets.storageKey })
        .from(assets)
        .where(inArray(assets.id, coverIds))
    : [];
  const coverByAssetId = new Map(covers.map((c) => [c.id, c.storageKey]));

  // Build rows manually rather than via `buildTrackRows` so tracks
  // without an audio asset can return with `audioUrl: ''` (the
  // engine won't dispatch them; the dashboard renders a
  // "no audio yet" badge).
  const ttl = ttlFor(tier);
  return Promise.all(
    rows.map(async (r): Promise<TrackRow> => {
      const audioUrl = r.audioStorageKey
        ? ((await signAudioReadUrl(r.audioStorageKey, ttl)) ?? '')
        : '';
      return {
        id: r.track.id,
        slug: r.track.slug,
        albumId: r.track.albumId,
        title: r.track.title,
        durationSec: r.track.durationSec,
        audioUrl,
        coverUrl: r.track.coverAssetId
          ? (() => {
              const sk = coverByAssetId.get(r.track.coverAssetId);
              return sk ? getAssetPublicUrl(sk) : null;
            })()
          : null,
        coverAssetId: r.track.coverAssetId,
        audioAssetId: r.track.audioAssetId,
        position: r.track.position,
        accent: r.accent ?? null,
        peaks: r.track.peaksJson ?? null,
        visibility: r.track.visibility,
      };
    }),
  );
}

/**
 * Tracks not attached to any album ("singles"). Used by
 * `MusicIndex` to surface standalone work. Order: most recently
 * created first.
 */
export async function loadStandaloneTracks(
  tenantId: string,
  tier: CallerTier,
  limit = 50,
): Promise<TrackRow[]> {
  const rows = await db
    .select({
      track: streamTracks,
      audioStorageKey: assets.storageKey,
    })
    .from(streamTracks)
    .innerJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .where(
      and(
        eq(streamTracks.tenantId, tenantId),
        sql`${streamTracks.albumId} IS NULL`,
        isNotNull(streamTracks.audioAssetId),
        visibilityCond(streamTracks, tier),
      ),
    )
    .orderBy(desc(streamTracks.createdAt))
    .limit(limit);

  const coverIds = rows
    .map((r) => r.track.coverAssetId)
    .filter((id): id is string => id !== null);
  const covers = coverIds.length
    ? await db
        .select({ id: assets.id, storageKey: assets.storageKey })
        .from(assets)
        .where(inArray(assets.id, coverIds))
    : [];
  const coverByAssetId = new Map(covers.map((c) => [c.id, c.storageKey]));

  return buildTrackRows(
    rows.map((r) => ({
      ...r.track,
      audioStorageKey: r.audioStorageKey,
      coverStorageKey: r.track.coverAssetId
        ? (coverByAssetId.get(r.track.coverAssetId) ?? null)
        : null,
      accent: null, // singles have no album accent
    })),
    tier,
  );
}
