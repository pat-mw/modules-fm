import { headers as nextHeaders } from 'next/headers';

import { createServerCaller } from '@modules-fm/orpc/client/server';
import { Button } from '@modules-fm/ui/components/button';

import { restoreTenant, suspendTenant } from '../_actions';

export const metadata = { title: 'Admin · Tenants · modules.fm' };

const STATUS_LABEL: Record<string, string> = {
  active: 'Active',
  suspended: 'Suspended',
  deleted: 'Deleted',
};

const STATUS_CLASS: Record<string, string> = {
  active: 'bg-green-500/10 text-green-700 dark:text-green-400',
  suspended: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  deleted: 'bg-destructive/10 text-destructive',
};

/**
 * Tenant administration. Suspending flips `tenants.status` to
 * `suspended` and busts every host tag — the tenant resolver filters
 * on `status='active'`, so public hosts 404 until restored. Hard
 * deletion (the `deleted` enum value) is not exposed here; it's
 * destructive and needs a confirm UX + per-module `onUninstall` hooks
 * (architecture §7). Deferred to its own slice.
 */
export default async function AdminTenants() {
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const rows = await caller.admin.listTenants();
  const sorted = [...rows].sort((a, b) => a.slug.localeCompare(b.slug));

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6 md:px-8">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Tenants</h1>
        <p className="text-muted-foreground text-sm">
          Suspending stops a tenant&apos;s public hosts from resolving
          (subdomain + any active custom domains). Restoring reverses
          it. Deletion is not yet available from this page.
        </p>
      </header>

      {sorted.length === 0 ? (
        <div className="border-border/60 bg-card rounded-lg border p-6 text-center">
          <p className="text-muted-foreground text-sm">
            No tenants on the platform yet. Run{' '}
            <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
              pnpm db:seed
            </code>
            .
          </p>
        </div>
      ) : (
        <ul className="divide-border/60 border-border/60 bg-card divide-y rounded-lg border">
          {sorted.map((row) => (
            <li
              key={row.id}
              className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:gap-4"
            >
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-medium">{row.name}</h2>
                  <span className="text-muted-foreground font-mono text-xs">
                    {row.slug}
                  </span>
                  {row.primaryDomain ? (
                    <span className="text-muted-foreground font-mono text-xs">
                      {row.primaryDomain}
                    </span>
                  ) : null}
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-xs ${STATUS_CLASS[row.status] ?? ''}`}
                  >
                    {STATUS_LABEL[row.status] ?? row.status}
                  </span>
                </div>
                <p className="text-muted-foreground text-xs">
                  Created {new Date(row.createdAt).toLocaleDateString()}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {row.status === 'active' ? (
                  <form
                    action={async () => {
                      'use server';
                      await suspendTenant(row.id);
                    }}
                  >
                    <Button type="submit" size="sm" variant="outline">
                      Suspend
                    </Button>
                  </form>
                ) : row.status === 'suspended' ? (
                  <form
                    action={async () => {
                      'use server';
                      await restoreTenant(row.id);
                    }}
                  >
                    <Button type="submit" size="sm">
                      Restore
                    </Button>
                  </form>
                ) : (
                  <span className="text-muted-foreground text-xs">
                    No actions
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
