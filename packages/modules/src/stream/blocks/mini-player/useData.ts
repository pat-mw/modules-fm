'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { MiniPlayerBlockRenderData } from './Render';
import type { MiniPlayerBlockConfig } from './schema';

type StreamClient = RouterClient<{
  modules: {
    stream: {
      public: {
        albums: typeof streamRouter.public.albums;
        album: typeof streamRouter.public.album;
        tracksByIds: typeof streamRouter.public.tracksByIds;
      };
    };
  };
}>;

export function useMiniPlayerBlockData(
  config: MiniPlayerBlockConfig,
  tenant: TenantContext,
): MiniPlayerBlockRenderData {
  const orpcClient = useModuleOrpc() as StreamClient | null;

  const query = useQuery({
    queryKey: ['stream', 'mini-player-block', { tenant: tenant.id, source: config.source }],
    queryFn: async (): Promise<MiniPlayerBlockRenderData> => {
      if (!orpcClient) return { album: null, tracks: [], artist: tenant.name };
      const source = config.source;
      if (source.kind === 'album') {
        const albumId = source.albumId;
        const all = await orpcClient.modules.stream.public.albums();
        const album = all.find((a) => a.id === albumId) ?? null;
        if (!album) return { album: null, tracks: [], artist: tenant.name };
        const detail = await orpcClient.modules.stream.public.album({
          slug: album.slug,
        });
        return {
          album,
          tracks: detail?.tracks ?? [],
          artist: tenant.name,
        };
      }
      const tracks = await orpcClient.modules.stream.public.tracksByIds({
        ids: source.trackIds,
      });
      return { album: null, tracks, artist: tenant.name };
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  return query.data ?? { album: null, tracks: [], artist: tenant.name };
}
