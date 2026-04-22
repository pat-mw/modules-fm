import { notFound } from 'next/navigation';

import { getPageWithBlocks } from '@modules-fm/db/queries';
import { runMigrations } from '@modules-fm/module-kit';
import { getModule } from '@modules-fm/modules/registry';
import { resolveTenant } from '@modules-fm/tenant';

/**
 * Tenant microsite catch-all. Given a rewritten host + optional slug (from
 * the middleware's `/s/<host>/<slug>` rewrite), this:
 *
 *   1. Resolves the tenant (host → DB, cached per `host:<host>`),
 *   2. Loads the page by `(tenantId, slug || 'home')` with its blocks
 *      (positional, tenant-scoped via the page join),
 *   3. Walks each block through its module's block renderer:
 *      - pick the module out of `MODULE_REGISTRY`,
 *      - pick the block off the module by `block_slug`,
 *      - if stored `module_version < manifest.version`, walk the
 *        migration chain via `runMigrations` (hero has no migrations
 *        today; the wiring lives here so future schema bumps are
 *        transparent to the renderer),
 *      - `schema.parse()` to enforce the contract at render time too
 *        (writes already validated on insert; re-validating catches
 *        migrations that drop to an invalid intermediate shape).
 *
 * Any block whose module is missing from the registry (e.g. a disabled
 * feature-flagged module, a module removed between deploys) is skipped
 * with a console warning — losing the block is preferable to 500ing the
 * whole microsite.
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
      {page.blocks.map((block) => {
        // Skip blocks whose module the tenant has disabled. The
        // `tenant_modules` row being absent is the canonical "module
        // off for this tenant" signal (architecture §6); without this
        // guard the public site keeps rendering orphan blocks after a
        // disable toggle lands.
        if (!tenant.enabledModules.includes(block.moduleSlug)) {
          return null;
        }
        const mod = getModule(block.moduleSlug);
        if (!mod) {
          console.warn(
            `[s/[host]] unknown module on page_blocks.id=${block.id}: ${block.moduleSlug}`,
          );
          return null;
        }
        const blockDef = mod.blocks[block.blockSlug];
        if (!blockDef) {
          console.warn(
            `[s/[host]] unknown block on page_blocks.id=${block.id}: ${block.moduleSlug}/${block.blockSlug}`,
          );
          return null;
        }

        // Walk migrations if the stored version is older than the
        // module's current version. `migrations` is an array on the
        // module's blocks entry in future versions; today every
        // block is v1 and the array is absent, so this short-circuits.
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
            `[s/[host]] invalid config for page_blocks.id=${block.id}:`,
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
          />
        );
      })}
    </main>
  );
}
