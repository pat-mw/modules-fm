import { headers as nextHeaders } from 'next/headers';
import { userAgent } from 'next/server';

import { MODULE_REGISTRY } from '@modules-fm/modules/registry';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { ModulesDisplay, type Breakpoint } from './_components/modules-physics';
import type { ModuleRow } from './_components/types';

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
 *
 * Presentation is delegated to `<ModulesDisplay>` — the physics
 * variant dispatcher (mobile = Skiper48 swipe carousel, tablet +
 * desktop = physics grid + Module Hub dock with verlet-rope
 * cables). The UA hint here seeds the initial render so SSR matches
 * the device class on first paint; the dispatcher's `matchMedia`
 * effect corrects on mount.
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
  const catalogStatusBySlug = new Map(
    catalogRows.map((r) => [r.slug, r.status]),
  );

  // Hide `hidden` modules the tenant isn't already using; show
  // `deprecated` without an Enable button; `active` behaves as
  // before. `undefined` status means the module exists in code but
  // hasn't been `pnpm modules:sync`'d into the catalog yet — treat
  // as unavailable for enablement until sync runs.
  const rows: ModuleRow[] = Object.entries(MODULE_REGISTRY)
    .map(([slug, mod]) => ({
      slug,
      manifest: mod.manifest,
      enabled: enabledSlugs.has(slug),
      catalogStatus: catalogStatusBySlug.get(slug),
    }))
    .filter((row) => row.enabled || row.catalogStatus !== 'hidden');

  // Seed the dispatcher with a UA-derived breakpoint so the SSR
  // markup matches the device class on first paint. UA can't reliably
  // distinguish tablet from desktop, so default to `desktop` for
  // anything non-mobile and let `matchMedia` correct to tablet on
  // mount.
  const ua = userAgent({ headers: incoming });
  const initialBreakpoint: Breakpoint = ua.device.type === 'mobile'
    ? 'mobile'
    : 'desktop';

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-6 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Modules</h1>
        <p className="text-muted-foreground text-sm">
          Enable feature modules to add blocks, routes, and settings to your
          site. Toggling a module invalidates the tenant&apos;s public pages
          immediately.
        </p>
      </header>

      <ModulesDisplay rows={rows} initial={initialBreakpoint} />
    </div>
  );
}
