import { notFound } from 'next/navigation';

import { getPageWithBlocks } from '@modules-fm/db/queries';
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

  return (
    <main>
      <BlockListRenderer
        blocks={page.blocks}
        tenant={tenant}
        filterEnabledModules
        logTag="s/[host]"
      />
    </main>
  );
}
