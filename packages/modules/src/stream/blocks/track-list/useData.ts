'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { TrackListRenderData } from './Render';
import type { TrackListConfig } from './schema';

// Module-authenticated tier — see `streamRouter` for the two-tier
// read model. The `public.*` mirror would 404 in the dashboard.
type StreamClient = RouterClient<{
  modules: {
    stream: {
      tracksByIds: typeof streamRouter.tracksByIds;
      latest: typeof streamRouter.latest;
      album: typeof streamRouter.album;
    };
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
      if (!orpcClient) return { tracks: [], artist: tenant.name };
      // Empty trackIds → fall back to the latest album's tracks so the
      // block is useful immediately when dropped onto a page. Matches
      // the server loader.
      if (config.trackIds.length === 0) {
        const latest = await orpcClient.modules.stream.latest();
        if (!latest) return { tracks: [], artist: tenant.name };
        const detail = await orpcClient.modules.stream.album({
          slug: latest.slug,
        });
        return { tracks: detail?.tracks ?? [], artist: tenant.name };
      }
      const tracks = await orpcClient.modules.stream.tracksByIds({
        ids: config.trackIds,
      });
      return { tracks, artist: tenant.name };
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  return query.data ?? { tracks: [], artist: tenant.name };
}
