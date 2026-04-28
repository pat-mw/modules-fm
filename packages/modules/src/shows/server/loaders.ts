/**
 * Server-only block-data loaders for the shows module.
 *
 * Why a separate file (and a separate registry path):
 * `MODULE_REGISTRY` is imported by client code (the page-builder
 * palette + inspector). If a block's `Render` component statically
 * imports server-only modules (`@modules-fm/db`, `next/cache`,
 * `next/headers`), those imports get dragged into the client bundle
 * via the registry chain, and the bundler crashes on `fs` / `net` /
 * `perf_hooks`.
 *
 * The split:
 *   - `Render.tsx` is pure: takes `config`, `tenant`, and `data`,
 *     renders. No DB, no `unstable_cache`. Client-bundleable.
 *   - `loaders.ts` (this file) does the DB fetching. Imported only
 *     by the server-side `BlockListRenderer` via
 *     `packages/modules/src/server-loaders.ts`. Never imported by
 *     client code.
 *
 * Each loader is keyed by the block's slug. Returns whatever shape
 * the matching `Render` reads through `props.data`.
 */

import { unstable_cache } from 'next/cache';

import { loadAsset } from '@modules-fm/db/storage/server';
import type { TenantContext } from '@modules-fm/module-kit';

import { loadShowById, loadUpcomingShows } from './queries';
import type { ShowsSettings } from '../settings';
import type { Show } from '../schema';
import type { UpcomingShowsConfig } from '../blocks/upcoming-shows/schema';
import type { FeaturedShowConfig } from '../blocks/featured-show/schema';

/**
 * Each row carries its cover asset's `storageKey` already resolved
 * (or `null` when the show has no cover or the asset row is gone),
 * so the block's pure `Render` can paint a thumbnail without
 * importing the server-only `loadAsset` helper. The client-side
 * `useData` hook reaches `modules.shows.listUpcomingWithCovers`
 * which produces the same shape.
 */
export type UpcomingShowsRowWithCover = Show & {
  coverStorageKey: string | null;
};

export type UpcomingShowsRenderData = {
  rows: UpcomingShowsRowWithCover[];
  timezone: string;
};

export type FeaturedShowRenderData = {
  show: Show | null;
  timezone: string;
  /**
   * Pre-resolved cover-asset storageKey. Resolved server-side here
   * so the block `Render` can pass it to `<AssetImageBare>` without
   * needing the server-only `loadAsset` import.
   */
  coverStorageKey: string | null;
};

function timezoneFor(tenant: TenantContext): string {
  const settings =
    (tenant.moduleSettings?.shows as ShowsSettings | undefined) ?? null;
  return settings?.timezone ?? 'UTC';
}

async function loadUpcomingShowsBlockData(
  config: UpcomingShowsConfig,
  tenant: TenantContext,
): Promise<UpcomingShowsRenderData> {
  const tenantId = tenant.id;
  const limit = config.limit;
  const load = unstable_cache(
    async (): Promise<UpcomingShowsRowWithCover[]> => {
      const rows = await loadUpcomingShows(tenantId, limit);
      // Resolve each show's cover-asset storageKey once at load time
      // so the pure Render can `<AssetImageBare storageKey>` without
      // importing the server-only `loadAsset` helper. Pure-Render
      // contract: no DB / no `next/cache` from the rendering side.
      return Promise.all(
        rows.map(async (show) => {
          let coverStorageKey: string | null = null;
          if (show.coverAssetId) {
            const asset = await loadAsset(tenantId, show.coverAssetId);
            coverStorageKey = asset?.storageKey ?? null;
          }
          return { ...show, coverStorageKey };
        }),
      );
    },
    ['shows:block:upcoming', tenantId, String(limit)],
    { tags: [`tenant:${tenantId}:shows`], revalidate: 300 },
  );
  const rows = await load();
  return { rows, timezone: timezoneFor(tenant) };
}

async function loadFeaturedShowBlockData(
  config: FeaturedShowConfig,
  tenant: TenantContext,
): Promise<FeaturedShowRenderData> {
  const tenantId = tenant.id;
  const timezone = timezoneFor(tenant);
  if (!config.showId) {
    return { show: null, timezone, coverStorageKey: null };
  }
  const load = unstable_cache(
    () => loadShowById(tenantId, config.showId),
    ['shows:block:featured', tenantId, config.showId],
    {
      tags: [`tenant:${tenantId}:shows:${config.showId}`],
      revalidate: 300,
    },
  );
  const show = await load();
  let coverStorageKey: string | null = null;
  if (show?.coverAssetId) {
    const asset = await loadAsset(tenantId, show.coverAssetId);
    coverStorageKey = asset?.storageKey ?? null;
  }
  return { show, timezone, coverStorageKey };
}

export const showsBlockLoaders = {
  'upcoming-shows': loadUpcomingShowsBlockData as (
    config: unknown,
    tenant: TenantContext,
  ) => Promise<unknown>,
  'featured-show': loadFeaturedShowBlockData as (
    config: unknown,
    tenant: TenantContext,
  ) => Promise<unknown>,
};
