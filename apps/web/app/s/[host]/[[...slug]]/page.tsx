import { notFound } from 'next/navigation';

import { getPageWithBlocks } from '@modules-fm/db/queries';
import { runMigrations } from '@modules-fm/module-kit';
import { getModule } from '@modules-fm/modules/registry';
import { SERVER_BLOCK_LOADERS } from '@modules-fm/modules/server-loaders';
import { resolveTenant } from '@modules-fm/tenant';

import { BlockListRenderer } from '../../../../lib/block-rendering/block-list-renderer';

/**
 * Tenant microsite catch-all. Given a rewritten host + optional slug (from
 * the middleware's `/s/<host>/<slug>` rewrite), this:
 *
 *   1. Resolves the tenant (host → DB, cached per `host:<host>`),
 *   2. Loads the page by `(tenantId, slug || 'home')` with its blocks
 *      (positional, tenant-scoped via the page join),
 *   3. Hands the blocks to the shared `<BlockListRenderer>`, which
 *      walks each through its module's migration chain, schema-parses,
 *      and renders. Public-route only: pass `filterEnabledModules` so
 *      blocks whose module the tenant has disabled don't render.
 *      Unpublished pages 404 here at the call site.
 */
export default async function TenantSitePage({
  params,
}: {
  params: Promise<{ host: string; slug?: string[] }>;
}) {
  const { host, slug } = await params;
  const tenant = await resolveTenant(decodeURIComponent(host));
  if (!tenant) {
    notFound();
  }

  const pageSlug = slug?.[0] ?? 'home';
  const page = await getPageWithBlocks(tenant.id, pageSlug);
  if (!page || page.status !== 'published') {
    notFound();
  }

  // Pre-fetch per-block data server-side via SERVER_BLOCK_LOADERS.
  // Each module that ships a loader (today: shows) returns a shape
  // its block Renders read via `props.data`. Pure-Render blocks
  // (hero, link-tree) leave the entry undefined.
  const dataByBlockId = await resolveBlockData(page.blocks, tenant);

  return (
    <main>
      <BlockListRenderer
        blocks={page.blocks}
        tenant={tenant}
        filterEnabledModules
        logTag="s/[host]"
        dataByBlockId={dataByBlockId}
      />
    </main>
  );
}

/**
 * Resolve each block's data via the server-side loader registry.
 * Runs in parallel; entries without a loader stay `undefined`.
 * Mirrors the parsing the BlockListRenderer does so the data loader
 * sees a Zod-validated config.
 */
async function resolveBlockData(
  blocks: readonly { id: string; moduleSlug: string; blockSlug: string; moduleVersion: number; config: unknown }[],
  tenant: Awaited<ReturnType<typeof resolveTenant>>,
): Promise<Record<string, unknown>> {
  if (!tenant) return {};
  const entries = await Promise.all(
    blocks.map(async (block) => {
      const loader =
        SERVER_BLOCK_LOADERS[block.moduleSlug]?.[block.blockSlug];
      if (!loader) return null;
      const mod = getModule(block.moduleSlug);
      const blockDef = mod?.blocks?.[block.blockSlug];
      if (!mod || !blockDef) return null;
      const migrated = runMigrations(
        block.moduleVersion,
        mod.manifest.version,
        block.config,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        ((blockDef as any).migrations ?? []) as [],
      );
      const parsed = blockDef.schema.safeParse(migrated);
      if (!parsed.success) return null;
      const data = await loader(parsed.data, tenant);
      return [block.id, data] as const;
    }),
  );
  return Object.fromEntries(
    entries.filter((e): e is readonly [string, unknown] => e !== null),
  );
}
