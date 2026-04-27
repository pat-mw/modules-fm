import { runMigrations } from '@modules-fm/module-kit';
import { getModule } from '@modules-fm/modules/registry';
import { SERVER_BLOCK_LOADERS } from '@modules-fm/modules/server-loaders';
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

export async function BlockListRenderer({
  blocks,
  tenant,
  filterEnabledModules = false,
  logTag = 'block-list',
}: {
  blocks: readonly RenderableBlock[];
  tenant: ResolvedTenant;
  filterEnabledModules?: boolean;
  /** Prefix for the console.warn lines on registry / parse misses. */
  logTag?: string;
}) {
  // Resolve each block's parsed config + (optionally) loaded data
  // before rendering. Blocks whose module ships a server loader (per
  // `SERVER_BLOCK_LOADERS`) get their data fetched here so the
  // `Render` component can stay pure and client-bundleable.
  const prepared = await Promise.all(
    blocks.map(async (block) => {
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

      const loader = SERVER_BLOCK_LOADERS[block.moduleSlug]?.[block.blockSlug];
      const data = loader ? await loader(parsed.data, tenant) : undefined;

      return { block, blockDef, config: parsed.data, data };
    }),
  );

  return (
    <>
      {prepared.map((entry) => {
        if (!entry) return null;
        const { block, blockDef, config, data } = entry;
        const Render = blockDef.Render;
        return (
          <Render
            key={block.id}
            config={config}
            tenant={tenant}
            data={data}
          />
        );
      })}
    </>
  );
}
