import { runMigrations } from '@modules-fm/module-kit';
import { getModule } from '@modules-fm/modules/registry';
import type { ResolvedTenant } from '@modules-fm/orpc';

/**
 * Shared block-list renderer. The single render path used by:
 *   - the public tenant route at `app/s/[host]/[[...slug]]/page.tsx`
 *   - the page-builder preview at `pages/[pageId]/preview/`
 *   - the theme editor's inline preview at `(shell)/theme/`
 *
 * Each block is resolved through the module registry, walked through
 * its migration chain (no-op when stored version === manifest version),
 * Zod-parsed, and rendered with `(config, tenant)`. Blocks whose module
 * or block slug isn't in the registry, or whose config fails parsing,
 * are skipped with a console warning rather than crashing the parent.
 *
 * Public-route filters (`page.status === 'published'`, position sort)
 * stay at the call site. The optional `filterEnabledModules` flag
 * skips blocks whose `moduleSlug` isn't in `tenant.enabledModules`,
 * matching the disable-toggle semantics on the public route. Previews
 * leave it `false` so the artist sees their entire draft regardless
 * of disabled modules.
 *
 * Server-renderable: do NOT add `'use client'`. Block `Render`
 * components are server components; making this client-side would
 * pull them into the client bundle and break their server-only
 * imports.
 */

export type RenderableBlock = {
  id: string;
  moduleSlug: string;
  blockSlug: string;
  moduleVersion: number;
  config: unknown;
};

/**
 * Synchronous block-list renderer.
 *
 * Server-side data fetching for blocks happens at the call site (e.g.
 * the public tenant page pre-fetches via `SERVER_BLOCK_LOADERS` and
 * passes the result through `dataByBlockId`); client-side data
 * fetching happens via per-block `useData` hooks declared on the
 * `BlockDef` (called inside `block-card.tsx` / `preview-canvas.tsx`'s
 * own per-block wrappers, NOT here). This component itself stays
 * sync so it works in both server and client contexts without an
 * async boundary that breaks `'use client'` consumers.
 */
export function BlockListRenderer({
  blocks,
  tenant,
  filterEnabledModules = false,
  logTag = 'block-list',
  dataByBlockId,
}: {
  blocks: readonly RenderableBlock[];
  tenant: ResolvedTenant;
  filterEnabledModules?: boolean;
  /** Prefix for the console.warn lines on registry / parse misses. */
  logTag?: string;
  /**
   * Optional pre-computed per-block data map. Server callers fill
   * this from `SERVER_BLOCK_LOADERS`; client callers leave it
   * undefined and rely on each block's own `useData` hook (see
   * `block-card.tsx`'s `<BlockRenderWithData>` wrapper).
   */
  dataByBlockId?: Record<string, unknown>;
}) {
  return (
    <>
      {blocks.map((block) => {
        if (
          filterEnabledModules &&
          !tenant.enabledModules.includes(block.moduleSlug)
        ) {
          return null;
        }
        const mod = getModule(block.moduleSlug);
        if (!mod) {
          console.warn(
            `[${logTag}] unknown module on block ${block.id}: ${block.moduleSlug}`,
          );
          return null;
        }
        const blockDef = mod.blocks[block.blockSlug];
        if (!blockDef) {
          console.warn(
            `[${logTag}] unknown block on ${block.id}: ${block.moduleSlug}/${block.blockSlug}`,
          );
          return null;
        }

        const migratedConfig = runMigrations(
          block.moduleVersion,
          mod.manifest.version,
          block.config,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          ((blockDef as any).migrations ?? []) as [],
        );

        const parsed = blockDef.schema.safeParse(migratedConfig);
        if (!parsed.success) {
          console.warn(
            `[${logTag}] invalid config for block ${block.id}:`,
            parsed.error.flatten(),
          );
          return null;
        }

        const Render = blockDef.Render;
        return (
          <Render
            key={block.id}
            config={parsed.data}
            tenant={tenant}
            data={dataByBlockId?.[block.id]}
          />
        );
      })}
    </>
  );
}
