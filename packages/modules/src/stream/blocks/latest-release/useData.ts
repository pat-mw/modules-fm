'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { LatestReleaseRenderData } from './Render';

// Module-authenticated tier — see `streamRouter` for the two-tier
// read model. The `public.*` mirror would 404 in the dashboard.
type StreamClient = RouterClient<{
  modules: {
    stream: {
      latest: typeof streamRouter.latest;
      album: typeof streamRouter.album;
    };
  };
}>;

export function useLatestReleaseData(
  _config: unknown,
  tenant: TenantContext,
): LatestReleaseRenderData {
  const orpcClient = useModuleOrpc() as StreamClient | null;

  const query = useQuery({
    queryKey: ['stream', 'latest-release', { tenant: tenant.id }],
    queryFn: async (): Promise<LatestReleaseRenderData> => {
      if (!orpcClient) return { album: null, tracks: [], artist: tenant.name };
      const album = await orpcClient.modules.stream.latest();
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
