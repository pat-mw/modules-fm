'use client';

/**
 * Client-side data hook for the `featured-show` block.
 *
 * Mirrors the server-side `loadFeaturedShowBlockData`. Reaches the
 * `getWithCover` procedure (added alongside `get` so the existing
 * Manager.tsx Edit dialog's `get` consumers don't need to change).
 * Returns the same `{ show, coverStorageKey, timezone }` shape the
 * server loader does, so `Render.tsx` consumes both paths
 * identically.
 *
 * Disabled when `config.showId` is empty — Render's "no show picked"
 * branch covers that case without a network round-trip.
 */

import { useQuery } from '@tanstack/react-query';
import type { RouterClient } from '@orpc/server';

import type { TenantContext } from '@modules-fm/module-kit';
import { useModuleOrpc } from '@modules-fm/module-kit/orpc-context';

import type { Show } from '../../schema';
import type { ShowsSettings } from '../../settings';
import type { showsRouter } from '../../server/orpc';
import type { FeaturedShowRenderData } from '../../server/loaders';
import type { FeaturedShowConfig } from './schema';

type ShowsClient = RouterClient<{
  modules: {
    shows: { getWithCover: typeof showsRouter.getWithCover };
  };
}>;

type GetWithCoverResult = {
  show: Show;
  coverStorageKey: string | null;
} | null;

function timezoneFor(tenant: TenantContext): string {
  const settings =
    (tenant.moduleSettings?.shows as ShowsSettings | undefined) ?? null;
  return settings?.timezone ?? 'UTC';
}

export function useFeaturedShowData(
  config: FeaturedShowConfig,
  tenant: TenantContext,
): FeaturedShowRenderData {
  const orpcClient = useModuleOrpc() as ShowsClient | null;

  const showQuery = useQuery({
    queryKey: ['featured-show', 'block', { tenant: tenant.id, id: config.showId }],
    queryFn: async (): Promise<GetWithCoverResult> => {
      if (!orpcClient || !config.showId) return null;
      return orpcClient.modules.shows.getWithCover({
        id: config.showId,
      }) as Promise<GetWithCoverResult>;
    },
    enabled: orpcClient !== null && !!config.showId,
    staleTime: 30_000,
  });

  return {
    show: showQuery.data?.show ?? null,
    coverStorageKey: showQuery.data?.coverStorageKey ?? null,
    timezone: timezoneFor(tenant),
  };
}
