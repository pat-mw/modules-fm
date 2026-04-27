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

export type UpcomingShowsRenderData = {
  rows: Show[];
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
    () => loadUpcomingShows(tenantId, limit),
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
