'use client';

/**
 * Client-side data hook for the `upcoming-shows` block.
 *
 * Mirrors the server-side `loadUpcomingShowsBlockData` in
 * `packages/modules/src/shows/server/loaders.ts` so the page-builder
 * canvas + preview render the same shape the public site does. The
 * server path runs the loader; the client path (canvas/preview) runs
 * this hook. Both feed the same `data` prop on `Render`.
 *
 * The cast on `useModuleOrpc<...>()` narrows the appRouter shape to
 * just `modules.shows.list`. module-kit doesn't depend on the router
 * package (would close a cycle), so the local cast is the standard
 * pattern — see `FeaturedShowEditor` for the same shape.
 */

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { Show } from '../../schema';
import type { ShowsSettings } from '../../settings';
import type { showsRouter } from '../../server/orpc';
import type { UpcomingShowsRenderData } from '../../server/loaders';
import type { UpcomingShowsConfig } from './schema';

type ShowsClient = RouterClient<{
  modules: {
    shows: { list: typeof showsRouter.list };
  };
}>;

function timezoneFor(tenant: TenantContext): string {
  const settings =
    (tenant.moduleSettings?.shows as ShowsSettings | undefined) ?? null;
  return settings?.timezone ?? 'UTC';
}

export function useUpcomingShowsData(
  config: UpcomingShowsConfig,
  tenant: TenantContext,
): UpcomingShowsRenderData {
  const orpcClient = useModuleOrpc() as ShowsClient | null;

  const showsQuery = useQuery({
    queryKey: ['upcoming-shows', 'block', { tenant: tenant.id }],
    queryFn: async (): Promise<Show[]> => {
      if (!orpcClient) return [];
      return orpcClient.modules.shows.list({ includePast: false }) as Promise<Show[]>;
    },
    enabled: orpcClient !== null,
    staleTime: 30_000,
  });

  const rows = (showsQuery.data ?? []).slice(0, config.limit);
  return { rows, timezone: timezoneFor(tenant) };
}
