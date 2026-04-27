import Link from 'next/link';
import { headers as nextHeaders } from 'next/headers';
import { Blocks, Users, ChevronRight } from 'lucide-react';

import { createServerCaller } from '@modules-fm/orpc/client/server';

export const metadata = { title: 'Admin · modules.fm' };

/**
 * Platform-admin overview. Three summary cards surfacing the coarse
 * state of the platform (tenant count by status, module count by
 * status) plus quick-links into the two detail pages. Reads via
 * `admin.listTenants()` + `admin.listModules()` — both already
 * implemented from bootstrap and gated by `platformAdminProcedure`.
 */
export default async function AdminHome() {
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const [tenantRows, moduleRows] = await Promise.all([
    caller.admin.listTenants(),
    caller.admin.listModules(),
  ]);

  const tenantByStatus = bucket(tenantRows, (t) => t.status);
  const moduleByStatus = bucket(moduleRows, (m) => m.status);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 md:px-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">
          Platform admin
        </h1>
        <p className="text-muted-foreground text-sm">
          Catalog and tenant control. Suspending a tenant stops their
          public hosts from resolving; deprecating or hiding a module
          blocks new enablements but leaves existing ones working.
        </p>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Link
          href="/admin/modules"
          className="group border-border/60 bg-card hover:bg-accent/30 rounded-lg border p-5 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary rounded-md p-2">
              <Blocks className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium">
                Modules
                <ChevronRight className="text-muted-foreground group-hover:text-foreground size-4 transition-colors" />
              </div>
              <div className="text-muted-foreground text-xs">
                {moduleRows.length} total · {moduleByStatus.active ?? 0}{' '}
                active · {moduleByStatus.deprecated ?? 0} deprecated ·{' '}
                {moduleByStatus.hidden ?? 0} hidden
              </div>
            </div>
          </div>
        </Link>

        <Link
          href="/admin/tenants"
          className="group border-border/60 bg-card hover:bg-accent/30 rounded-lg border p-5 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="bg-primary/10 text-primary rounded-md p-2">
              <Users className="size-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 font-medium">
                Tenants
                <ChevronRight className="text-muted-foreground group-hover:text-foreground size-4 transition-colors" />
              </div>
              <div className="text-muted-foreground text-xs">
                {tenantRows.length} total · {tenantByStatus.active ?? 0}{' '}
                active · {tenantByStatus.suspended ?? 0} suspended ·{' '}
                {tenantByStatus.deleted ?? 0} deleted
              </div>
            </div>
          </div>
        </Link>
      </div>
    </div>
  );
}

function bucket<T, K extends string>(
  rows: readonly T[],
  keyFn: (row: T) => K,
): Record<K, number> {
  const out = {} as Record<K, number>;
  for (const row of rows) {
    const k = keyFn(row);
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}
