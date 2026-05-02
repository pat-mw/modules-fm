'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { FeaturedAlbumRenderData } from './Render';
import type { FeaturedAlbumConfig } from './schema';

type StreamClient = RouterClient<{
  modules: {
    stream: {
      public: {
        albums: typeof streamRouter.public.albums;
        album: typeof streamRouter.public.album;
      };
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
      if (!orpcClient || !config.albumId)
        return { album: null, tracks: [], artist: tenant.name };
      // Mock procedures don't expose getById — resolve via slug match.
      // Slice F's Drizzle layer can replace with a direct id lookup.
      const all = await orpcClient.modules.stream.public.albums();
      const album = all.find((a) => a.id === config.albumId) ?? null;
      if (!album) return { album: null, tracks: [], artist: tenant.name };
      const detail = await orpcClient.modules.stream.public.album({
        slug: album.slug,
      });
      return {
        album,
        tracks: detail?.tracks ?? [],
        artist: tenant.name,
      };
    },
    enabled: orpcClient !== null && config.albumId !== '',
    staleTime: 30_000,
  });

  return query.data ?? { album: null, tracks: [], artist: tenant.name };
}
