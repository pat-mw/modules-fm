/**
 * Server-only block-data loader registry.
 *
 * Sibling to `MODULE_REGISTRY` but intentionally separate so client
 * code can't reach the loaders' DB imports through the regular
 * registry path. The page-builder palette / inspector import
 * `MODULE_REGISTRY`; they NEVER import this file.
 *
 * Server-side `BlockListRenderer`
 * (`apps/web/lib/block-rendering/block-list-renderer.tsx`) reads from
 * here, calls the matching loader (if any) before rendering, and
 * passes the resulting `data` into the block's `Render` component
 * via `BlockRenderProps.data`.
 *
 * Block-only modules (hero, link-tree) don't need a loader; their
 * Renders are pure config + tenant. Adding a loader is opt-in.
 */

import type { TenantContext } from '@modules-fm/module-kit';

import { showsBlockLoaders } from './shows/server/loaders';
import { streamBlockLoaders } from './stream/server/loaders';

export type BlockDataLoader = (
  config: unknown,
  tenant: TenantContext,
) => Promise<unknown>;

export const SERVER_BLOCK_LOADERS: Record<
  string,
  Record<string, BlockDataLoader>
> = {
  shows: showsBlockLoaders,
  stream: streamBlockLoaders,
};
