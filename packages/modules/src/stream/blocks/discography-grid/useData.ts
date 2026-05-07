'use client';

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { streamRouter } from '../../server/orpc';
import type { DiscographyGridRenderData } from './Render';
import type { DiscographyGridConfig } from './schema';

// Module-authenticated tier — see `streamRouter` for the two-tier
// read model. The `public.*` mirror would 404 in the dashboard.
type StreamClient = RouterClient<{
  modules: {
    stream: { albums: typeof streamRouter.albums };
  };
}>;

export function useDiscographyGridData(
  config: DiscographyGridConfig,
  tenant: TenantContext,
): DiscographyGridRenderData {
  const orpcClient = useModuleOrpc() as StreamClient | null;

  const query = useQuery({
    queryKey: [
      'stream',
      'discography-grid',
      { tenant: tenant.id, sort: config.sort, ids: config.albumIds },
    ],
    queryFn: async (): Promise<DiscographyGridRenderData> => {
      if (!orpcClient) return { albums: [], artist: tenant.name };
      const all = await orpcClient.modules.stream.albums();
      const filtered =
        config.albumIds === 'all'
          ? all
          : all.filter((a) =>
              (config.albumIds as string[]).includes(a.id),
            );
      const sorted = (() => {
        if (config.sort === 'oldest') {
          return [...filtered].sort((a, b) =>
            a.releaseDate.localeCompare(b.releaseDate),
          );
        }
        if (config.sort === 'newest') {
          return [...filtered].sort((a, b) =>
            b.releaseDate.localeCompare(a.releaseDate),
          );
        }
        return filtered;
      })();
      return { albums: sorted, artist: tenant.name };
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  return query.data ?? { albums: [], artist: tenant.name };
}
