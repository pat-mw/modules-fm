/**
 * Server-only block-data loaders for the `stream` module.
 *
 * Mirrors the `shows` pattern: each block's `Render` is pure RSC
 * receiving `data` as a prop; this file resolves that data on the
 * server before the Render runs. Client-side block hosts (page-
 * builder canvas, preview) get the same shape via each block's
 * `useData` hook hitting the matching oRPC procedure.
 *
 * Slice D registered the procedures over mock data; this file shares
 * the same source so SSR + canvas + preview all stay consistent
 * until slice F swaps both to Drizzle reads.
 */

import type { TenantContext } from '@modules-fm/module-kit';

import type { LatestReleaseRenderData } from '../blocks/latest-release/Render';
import type { FeaturedAlbumRenderData } from '../blocks/featured-album/Render';
import type { DiscographyGridRenderData } from '../blocks/discography-grid/Render';
import type { TrackListRenderData } from '../blocks/track-list/Render';
import type { MiniPlayerBlockRenderData } from '../blocks/mini-player/Render';
import type { FeaturedAlbumConfig } from '../blocks/featured-album/schema';
import type { DiscographyGridConfig } from '../blocks/discography-grid/schema';
import type { TrackListConfig } from '../blocks/track-list/schema';
import type { MiniPlayerBlockConfig } from '../blocks/mini-player/schema';
import {
  MOCK_ALBUMS_BY_RELEASE,
  MOCK_ALBUM_BY_ID,
  MOCK_TRACK_BY_ID,
  tracksForAlbum,
} from './mock-data';

export const streamBlockLoaders = {
  'latest-release': async (
    _config: unknown,
    tenant: TenantContext,
  ): Promise<LatestReleaseRenderData> => {
    const album = MOCK_ALBUMS_BY_RELEASE[0] ?? null;
    if (!album) return { album: null, tracks: [], artist: tenant.name };
    return {
      album,
      tracks: tracksForAlbum(album.id),
      artist: tenant.name,
    };
  },

  'featured-album': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<FeaturedAlbumRenderData> => {
    const c = config as FeaturedAlbumConfig;
    // When the artist hasn't picked an album yet, fall back to the
    // latest release. Keeps the block useful as soon as it's dropped
    // onto a page; once they configure an explicit `albumId` it
    // takes over.
    const album =
      (c.albumId ? MOCK_ALBUM_BY_ID.get(c.albumId) : null) ??
      MOCK_ALBUMS_BY_RELEASE[0] ??
      null;
    if (!album) return { album: null, tracks: [], artist: tenant.name };
    return {
      album,
      tracks: tracksForAlbum(album.id),
      artist: tenant.name,
    };
  },

  'discography-grid': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<DiscographyGridRenderData> => {
    const c = config as DiscographyGridConfig;
    const all = MOCK_ALBUMS_BY_RELEASE;
    const filtered =
      c.albumIds === 'all'
        ? all
        : (c.albumIds
            .map((id) => MOCK_ALBUM_BY_ID.get(id))
            .filter((a): a is NonNullable<typeof a> => a !== undefined));
    const sorted = (() => {
      if (c.sort === 'oldest') {
        return [...filtered].sort((a, b) =>
          a.releaseDate.localeCompare(b.releaseDate),
        );
      }
      if (c.sort === 'newest') {
        return [...filtered].sort((a, b) =>
          b.releaseDate.localeCompare(a.releaseDate),
        );
      }
      return filtered;
    })();
    return { albums: sorted, artist: tenant.name };
  },

  'track-list': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<TrackListRenderData> => {
    const c = config as TrackListConfig;
    // Empty trackIds → fall back to the latest album's tracks. That's
    // the most useful default for a music site (vs an empty list).
    // Once the artist picks tracks explicitly the block honours their
    // selection.
    if (c.trackIds.length === 0) {
      const latest = MOCK_ALBUMS_BY_RELEASE[0];
      const tracks = latest ? tracksForAlbum(latest.id) : [];
      return { tracks, artist: tenant.name };
    }
    const tracks = c.trackIds
      .map((id) => MOCK_TRACK_BY_ID.get(id))
      .filter((t): t is NonNullable<typeof t> => t !== undefined);
    return { tracks, artist: tenant.name };
  },

  'mini-player': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<MiniPlayerBlockRenderData> => {
    const c = config as MiniPlayerBlockConfig;
    if (c.source.kind === 'album') {
      // Empty albumId → fall back to the latest release.
      const album =
        (c.source.albumId ? MOCK_ALBUM_BY_ID.get(c.source.albumId) : null) ??
        MOCK_ALBUMS_BY_RELEASE[0] ??
        null;
      const tracks = album ? tracksForAlbum(album.id) : [];
      return { album, tracks, artist: tenant.name };
    }
    // tracks-source: empty list → fall back to latest album's tracks too.
    if (c.source.trackIds.length === 0) {
      const latest = MOCK_ALBUMS_BY_RELEASE[0];
      const tracks = latest ? tracksForAlbum(latest.id) : [];
      return { album: latest ?? null, tracks, artist: tenant.name };
    }
    const tracks = c.source.trackIds
      .map((id) => MOCK_TRACK_BY_ID.get(id))
      .filter((t): t is NonNullable<typeof t> => t !== undefined);
    return { album: null, tracks, artist: tenant.name };
  },
};
