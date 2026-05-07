/**
 * Server-only block-data loaders for the `stream` module.
 *
 * Mirrors the `shows` pattern: each block's `Render` is pure RSC
 * receiving `data` as a prop; this file resolves that data on the
 * server before the Render runs.
 *
 * Slice F (this file): swapped from in-memory mock data to direct
 * Drizzle queries via `./queries.ts`. The shared queries layer also
 * powers the oRPC procedures so SSR + dashboard preview stay in
 * lockstep.
 *
 * Caller tier here is **always `'public'`** — block Render code is
 * the visitor-facing path. `visibility = 'private'` rows are
 * excluded entirely; the dashboard manager (slice H) uses the
 * authenticated tier via the oRPC layer.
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
  loadAlbumById,
  loadAlbumBySlug,
  loadAlbums,
  loadLatestAlbum,
  loadTracksByIds,
  loadTracksForAlbum,
} from './queries';
import type { AlbumRow } from './types';

const PUBLIC = 'public' as const;

export const streamBlockLoaders = {
  'latest-release': async (
    _config: unknown,
    tenant: TenantContext,
  ): Promise<LatestReleaseRenderData> => {
    const album = await loadLatestAlbum(tenant.id, PUBLIC);
    if (!album) return { album: null, tracks: [], artist: tenant.name };
    const tracks = await loadTracksForAlbum(tenant.id, album.id, PUBLIC);
    return { album, tracks, artist: tenant.name };
  },

  'featured-album': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<FeaturedAlbumRenderData> => {
    const c = config as FeaturedAlbumConfig;
    // When the artist hasn't picked an album yet, fall back to the
    // latest release. Same affordance as the slice-D mock loader.
    let album: AlbumRow | null = null;
    if (c.albumId) {
      const detail = await loadAlbumById(tenant.id, c.albumId, PUBLIC);
      album = detail?.album ?? null;
    }
    if (!album) album = await loadLatestAlbum(tenant.id, PUBLIC);
    if (!album) return { album: null, tracks: [], artist: tenant.name };
    const tracks = await loadTracksForAlbum(tenant.id, album.id, PUBLIC);
    return { album, tracks, artist: tenant.name };
  },

  'discography-grid': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<DiscographyGridRenderData> => {
    const c = config as DiscographyGridConfig;
    const all = await loadAlbums(tenant.id, PUBLIC);
    const filtered =
      c.albumIds === 'all'
        ? all
        : all.filter((a) => (c.albumIds as string[]).includes(a.id));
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
    if (c.trackIds.length === 0) {
      const latest = await loadLatestAlbum(tenant.id, PUBLIC);
      const tracks = latest
        ? await loadTracksForAlbum(tenant.id, latest.id, PUBLIC)
        : [];
      return { tracks, artist: tenant.name };
    }
    const tracks = await loadTracksByIds(tenant.id, c.trackIds, PUBLIC);
    return { tracks, artist: tenant.name };
  },

  'mini-player': async (
    config: unknown,
    tenant: TenantContext,
  ): Promise<MiniPlayerBlockRenderData> => {
    const c = config as MiniPlayerBlockConfig;
    if (c.source.kind === 'album') {
      let album: AlbumRow | null = null;
      if (c.source.albumId) {
        const detail = await loadAlbumById(tenant.id, c.source.albumId, PUBLIC);
        album = detail?.album ?? null;
      }
      if (!album) album = await loadLatestAlbum(tenant.id, PUBLIC);
      if (!album) return { album: null, tracks: [], artist: tenant.name };
      const tracks = await loadTracksForAlbum(tenant.id, album.id, PUBLIC);
      return { album, tracks, artist: tenant.name };
    }
    if (c.source.trackIds.length === 0) {
      const latest = await loadLatestAlbum(tenant.id, PUBLIC);
      const tracks = latest
        ? await loadTracksForAlbum(tenant.id, latest.id, PUBLIC)
        : [];
      return { album: latest, tracks, artist: tenant.name };
    }
    const tracks = await loadTracksByIds(tenant.id, c.source.trackIds, PUBLIC);
    return { album: null, tracks, artist: tenant.name };
  },
};
