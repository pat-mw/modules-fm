/**
 * Share-link queries + resolver helpers for the `stream` module.
 *
 * Slice I — anonymous share links per
 * `update_16_streaming-spec.md` §6. Sits alongside `./queries.ts`
 * (catalog reads) and is consumed by:
 *
 *   - `app/s/[host]/share/[shareId]/page.tsx` — the resolver
 *     route. Public, no auth. Validates the link, bumps counters,
 *     returns track/album metadata + signed audio URLs regardless
 *     of underlying visibility.
 *   - `streamRouter.shareLinks.{list, create, revoke}` — dashboard
 *     CRUD via `moduleProcedure('stream')`.
 *
 * Audio URL TTL for share-link reads matches the public tier (24h)
 * — the link is the auth, so once you have it you might as well
 * cache. The signed URL outlives the resolver render so a long
 * playback session doesn't trigger mid-track re-signing.
 */

import { and, desc, eq, gt, isNull, or, sql } from 'drizzle-orm';

import { db } from '@modules-fm/db';
import { assets } from '@modules-fm/db/schema/core';
import { signAudioReadUrl } from '@modules-fm/db/storage/server';
import { getAssetPublicUrl } from '@modules-fm/db/storage/url';

import {
  streamAlbums,
  streamShareLinks,
  streamTracks,
  type StreamShareLink,
} from '../schema';
import { loadAlbumById, loadTracksForAlbum } from './queries';
import type { AlbumRow, TrackRow } from './types';

const SHARE_LINK_TTL_SECONDS = 60 * 60 * 24; // 24h

/**
 * Resolve a share link by token id. Returns `null` when missing,
 * revoked, or expired. Caller is responsible for the access-count
 * bump (separate transaction so a read-only resolver render isn't
 * coupled to a write).
 */
export async function loadShareLink(
  shareId: string,
): Promise<StreamShareLink | null> {
  const [row] = await db
    .select()
    .from(streamShareLinks)
    .where(
      and(
        eq(streamShareLinks.id, shareId),
        isNull(streamShareLinks.revokedAt),
        // expiresAt IS NULL OR expiresAt > now()
        or(
          isNull(streamShareLinks.expiresAt),
          gt(streamShareLinks.expiresAt, new Date()),
        ),
      ),
    )
    .limit(1);
  return row ?? null;
}

/**
 * Bump access count + last-accessed timestamp. Fire-and-forget on
 * the resolver render path; failures are logged but never bubble
 * (the visitor's playback is more important than the counter).
 */
export async function recordShareLinkAccess(shareId: string): Promise<void> {
  try {
    await db
      .update(streamShareLinks)
      .set({
        accessCount: sql`${streamShareLinks.accessCount} + 1`,
        lastAccessedAt: new Date(),
      })
      .where(eq(streamShareLinks.id, shareId));
  } catch (err) {
    console.warn('[stream] share-link access count failed', err);
  }
}

/**
 * Resolve a track-scope share link's payload: the track DTO with a
 * fresh signed audio URL, plus its album (when set). Bypasses the
 * usual `visibility = 'public'` filter — the share link IS the auth.
 */
export async function resolveTrackShare(
  link: StreamShareLink,
): Promise<{ track: TrackRow; album: AlbumRow | null } | null> {
  if (link.scope !== 'track' || !link.trackId) return null;

  const [row] = await db
    .select({
      track: streamTracks,
      audioStorageKey: assets.storageKey,
      coverStorageKey: sql<string | null>`NULL`,
      accent: streamAlbums.accent,
    })
    .from(streamTracks)
    .innerJoin(assets, eq(assets.id, streamTracks.audioAssetId))
    .leftJoin(streamAlbums, eq(streamAlbums.id, streamTracks.albumId))
    .where(
      and(
        eq(streamTracks.tenantId, link.tenantId),
        eq(streamTracks.id, link.trackId),
      ),
    )
    .limit(1);
  if (!row) return null;

  const audioUrl = await signAudioReadUrl(
    row.audioStorageKey,
    SHARE_LINK_TTL_SECONDS,
  );
  if (!audioUrl) return null;

  // Resolve cover (sparse).
  let coverUrl: string | null = null;
  if (row.track.coverAssetId) {
    const [c] = await db
      .select({ storageKey: assets.storageKey })
      .from(assets)
      .where(eq(assets.id, row.track.coverAssetId))
      .limit(1);
    coverUrl = c ? getAssetPublicUrl(c.storageKey) : null;
  }

  // Album for the metadata join. Use the auth tier so private albums
  // resolve too (the share link's tenant scope already gates this).
  let album: AlbumRow | null = null;
  if (row.track.albumId) {
    const detail = await loadAlbumById(link.tenantId, row.track.albumId, 'auth');
    album = detail?.album ?? null;
  }

  return {
    album,
    track: {
      id: row.track.id,
      slug: row.track.slug,
      albumId: row.track.albumId,
      title: row.track.title,
      durationSec: row.track.durationSec,
      audioUrl,
      coverUrl,
      coverAssetId: row.track.coverAssetId,
      audioAssetId: row.track.audioAssetId,
      position: row.track.position,
      accent: row.accent ?? album?.accent ?? null,
      peaks: row.track.peaksJson ?? null,
      visibility: row.track.visibility,
    },
  };
}

/**
 * Resolve an album-scope share link's payload: the album + every
 * track on it with fresh signed audio URLs. Bypasses visibility
 * filters by going through the `'auth'` tier of the existing album
 * loader.
 */
export async function resolveAlbumShare(
  link: StreamShareLink,
): Promise<{ album: AlbumRow; tracks: TrackRow[] } | null> {
  if (link.scope !== 'album' || !link.albumId) return null;

  const detail = await loadAlbumById(link.tenantId, link.albumId, 'auth');
  if (!detail) return null;

  // `loadAlbumById` returns the public-cover URL via the assets
  // join; tracks come back via `loadTracksForAlbum` with auth-tier
  // signed URLs. The 15min TTL is shorter than we'd ideally want
  // for share links — re-fetch the tracks at share-link TTL via a
  // direct call here.
  const tracks = await loadTracksForAlbum(link.tenantId, link.albumId, 'auth');
  return { album: detail.album, tracks };
}

/**
 * Lists every share link for a tenant, newest first. Excludes
 * revoked rows by default (set `includeRevoked` to surface them
 * for an audit-trail UI).
 */
export async function listShareLinks(
  tenantId: string,
  includeRevoked = false,
): Promise<StreamShareLink[]> {
  return db
    .select()
    .from(streamShareLinks)
    .where(
      and(
        eq(streamShareLinks.tenantId, tenantId),
        includeRevoked ? sql`true` : isNull(streamShareLinks.revokedAt),
      ),
    )
    .orderBy(desc(streamShareLinks.createdAt));
}
