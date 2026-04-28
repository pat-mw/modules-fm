'use client';

/**
 * Per-block client wrapper that calls the block's optional
 * `useData(config, tenant)` hook and passes the result to its
 * `Render` component via the `data` prop.
 *
 * Used by the page-builder canvas (`block-card.tsx`) and the preview
 * canvas (`preview-canvas.tsx`) — the two client-side render contexts
 * where the public-route's `SERVER_BLOCK_LOADERS` doesn't run. The
 * server path stays on `BlockListRenderer` with `dataByBlockId`.
 *
 * Hooks rules: each call site mounts one `<BlockRenderWithData>` per
 * block instance, keyed by the block's stable id. A given wrapper
 * instance always sees the same `def` for its lifetime, so
 * `def.useData?.(config, tenant)` collapses to either always-call or
 * never-call within that instance — consistent across renders.
 */

import type { BlockDef, TenantContext } from '@modules-fm/module-kit';

export function BlockRenderWithData<TConfig>({
  def,
  config,
  tenant,
}: {
  def: BlockDef<TConfig>;
  config: TConfig;
  tenant: TenantContext;
}) {
  const data = def.useData?.(config, tenant);
  const Render = def.Render;
  return <Render config={config} tenant={tenant} data={data} />;
}
