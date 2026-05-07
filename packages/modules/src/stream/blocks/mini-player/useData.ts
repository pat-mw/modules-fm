'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { MiniPlayerBlockRenderData } from './Render';
import type { MiniPlayerBlockConfig } from './schema';

// Module-authenticated tier — see `streamRouter` for the two-tier
// read model. The `public.*` mirror would 404 in the dashboard.
type StreamClient = RouterClient<{
  modules: {
    stream: {
      albums: typeof streamRouter.albums;
      album: typeof streamRouter.album;
      latest: typeof streamRouter.latest;
      tracksByIds: typeof streamRouter.tracksByIds;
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
        let album: Awaited<
          ReturnType<typeof orpcClient.modules.stream.latest>
        > = null;
        if (albumId) {
          const all = await orpcClient.modules.stream.albums();
          album = all.find((a) => a.id === albumId) ?? null;
        }
        // Empty albumId or unknown id → fall back to the latest release
        // so the block has something to play immediately on drop.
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
      }
      // tracks-source: empty → use latest album's tracks.
      if (source.trackIds.length === 0) {
        const latest = await orpcClient.modules.stream.latest();
        if (!latest) return { album: null, tracks: [], artist: tenant.name };
        const detail = await orpcClient.modules.stream.album({
          slug: latest.slug,
        });
        return {
          album: latest,
          tracks: detail?.tracks ?? [],
          artist: tenant.name,
        };
      }
      const tracks = await orpcClient.modules.stream.tracksByIds({
        ids: source.trackIds,
      });
      return { album: null, tracks, artist: tenant.name };
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  return query.data ?? { album: null, tracks: [], artist: tenant.name };
}
