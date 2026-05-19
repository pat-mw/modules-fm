'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { FeaturedAlbumRenderData } from './Render';
import type { FeaturedAlbumConfig } from './schema';

// Hits the module-authenticated tier (`modules.stream.*`, not
// `modules.stream.public.*`). The dashboard's `Host` is the platform
// host, so `publicTenantProcedure` would 404 here — the top-level
// `moduleProcedure('stream')` mirror reads tenancy from
// `x-tenant-id` and works in both dashboard and tenant microsite
// client contexts.
type StreamClient = RouterClient<{
  modules: {
    stream: {
      albums: typeof streamRouter.albums;
      album: typeof streamRouter.album;
      latest: typeof streamRouter.latest;
    };
  };
}>;

export function useFeaturedAlbumData(
  config: FeaturedAlbumConfig,
  tenant: TenantContext,
): FeaturedAlbumRenderData {
  const orpcClient = useModuleOrpc() as StreamClient | null;

  const query = useQuery({
    queryKey: [
      'stream',
      'featured-album',
      { tenant: tenant.id, albumId: config.albumId },
    ],
    queryFn: async (): Promise<FeaturedAlbumRenderData> => {
      if (!orpcClient) return { album: null, tracks: [], artist: tenant.name };
      // No `albumId` set → fall back to the latest release. Keeps
      // the block useful as soon as it's dropped onto a page; matches
      // the server loader's behaviour.
      let album: Awaited<
        ReturnType<typeof orpcClient.modules.stream.latest>
      > = null;
      if (config.albumId) {
        const all = await orpcClient.modules.stream.albums();
        album = all.find((a) => a.id === config.albumId) ?? null;
      }
      if (!album) {
        album = await orpcClient.modules.stream.latest();
      }
      if (!album) return { album: null, tracks: [], artist: tenant.name };
      const detail = await orpcClient.modules.stream.album({
        slug: album.slug,
      });
      return {
        album,
        tracks: detail?.tracks ?? [],
        artist: tenant.name,
      };
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  return query.data ?? { album: null, tracks: [], artist: tenant.name };
}
