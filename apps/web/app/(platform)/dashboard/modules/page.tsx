import Link from 'next/link';
import { headers as nextHeaders } from 'next/headers';
import { ChevronRight } from 'lucide-react';

import { MODULE_REGISTRY } from '@modules-fm/modules/registry';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import { Button } from '@modules-fm/ui/components/button';

import { disableModule, enableModule } from './_actions';
import { CapabilityBadges } from './_components/capability-badges';

export const metadata = { title: 'Modules · modules.fm' };

/**
 * List every module in code (`MODULE_REGISTRY`) and left-join against
 * the tenant's enabled set so the artist can toggle each one.
 *
 * Source-of-truth for "what modules exist" is code, not the DB catalog
 * — per architecture §6. The `modules` catalog table is a cache
 * populated by `pnpm modules:sync`; enabling/disabling reads from code
 * so a module that hasn't been `sync`'d yet still shows up (disabled
 * + disabled-able, since `enable` will 404 on the missing catalog row
 * until sync runs).
 */
export default async function DashboardModules() {
  const incoming = await nextHeaders();
  const pre = await createServerCaller(incoming);
  const myTenants = await pre.tenants.listMine();
  const first = myTenants[0];

  if (!first) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-8 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Modules</h1>
        <p className="text-muted-foreground text-sm">
          You&apos;re not a member of any tenant yet. Run{' '}
          <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
            pnpm db:seed
          </code>
          .
        </p>
      </div>
    );
  }

  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.tenant.id);
  const caller = await createServerCaller(scoped);
  const [enabledRows, catalogRows] = await Promise.all([
    caller.tenantModules.list(),
    caller.tenantModules.catalog(),
  ]);
  const enabledSlugs = new Set(enabledRows.map((r) => r.moduleSlug));
  const catalogStatusBySlug = new Map(catalogRows.map((r) => [r.slug, r.status]));

  // Hide `hidden` modules the tenant isn't already using; show
  // `deprecated` without an Enable button; `active` behaves as before.
  // `undefined` status means the module exists in code but hasn't been
  // `pnpm modules:sync`'d into the catalog yet — treat as unavailable
  // for enablement until sync runs.
  const rows = Object.entries(MODULE_REGISTRY)
    .map(([slug, mod]) => ({
      slug,
      manifest: mod.manifest,
      enabled: enabledSlugs.has(slug),
      catalogStatus: catalogStatusBySlug.get(slug),
    }))
    .filter(
      (row) => row.enabled || row.catalogStatus !== 'hidden',
    );

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Modules</h1>
        <p className="text-muted-foreground text-sm">
          Enable feature modules to add blocks, routes, and settings to your
          site. Toggling a module invalidates the tenant&apos;s public pages
          immediately.
        </p>
      </header>

      <ul className="divide-border/60 border-border/60 bg-card divide-y rounded-lg border">
        {rows.map((row) => (
          <li key={row.slug} className="flex items-start gap-4 p-4">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex items-center gap-2">
                <h2 className="font-medium">{row.manifest.name}</h2>
                <span className="text-muted-foreground font-mono text-xs">
                  v{row.manifest.version}
                </span>
                <span className="bg-muted text-muted-foreground rounded px-1.5 py-0.5 font-mono text-xs">
                  {row.manifest.category}
                </span>
              </div>
              {row.manifest.description ? (
                <p className="text-muted-foreground text-sm">
                  {row.manifest.description}
                </p>
              ) : null}
              <CapabilityBadges capabilities={row.manifest.capabilities} />
            </div>

            <div className="flex shrink-0 flex-col items-end gap-2">
              {row.enabled ? (
                <>
                  <form
                    action={async () => {
                      'use server';
                      await disableModule(row.slug);
                    }}
                  >
                    <Button type="submit" size="sm" variant="outline">
                      Disable
                    </Button>
                  </form>
                  <Link
                    href={`/dashboard/modules/${row.slug}`}
                    className="text-muted-foreground hover:text-foreground inline-flex items-center gap-0.5 text-xs"
                  >
                    Manage
                    <ChevronRight className="size-3" />
                  </Link>
                </>
              ) : row.catalogStatus === 'active' ? (
                <form
                  action={async () => {
                    'use server';
                    await enableModule(row.slug);
                  }}
                >
                  <Button type="submit" size="sm">
                    Enable
                  </Button>
                </form>
              ) : (
                <span className="text-muted-foreground border-border/60 rounded border px-2 py-1 text-xs">
                  {row.catalogStatus === 'deprecated'
                    ? 'Deprecated · unavailable'
                    : 'Unavailable'}
                </span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
