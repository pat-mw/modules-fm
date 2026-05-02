'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { TrackListRenderData } from './Render';
import type { TrackListConfig } from './schema';

type StreamClient = RouterClient<{
  modules: {
    stream: { public: { tracksByIds: typeof streamRouter.public.tracksByIds } };
  };
}>;

export function useTrackListData(
  config: TrackListConfig,
  tenant: TenantContext,
): TrackListRenderData {
  const orpcClient = useModuleOrpc() as StreamClient | null;

  const query = useQuery({
    queryKey: [
      'stream',
      'track-list',
      { tenant: tenant.id, ids: config.trackIds },
    ],
    queryFn: async (): Promise<TrackListRenderData> => {
      if (!orpcClient || config.trackIds.length === 0)
        return { tracks: [], artist: tenant.name };
      const tracks = await orpcClient.modules.stream.public.tracksByIds({
        ids: config.trackIds,
      });
      return { tracks, artist: tenant.name };
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  return query.data ?? { tracks: [], artist: tenant.name };
}
