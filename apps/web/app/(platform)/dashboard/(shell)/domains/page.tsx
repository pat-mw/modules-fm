import { headers as nextHeaders } from 'next/headers';

import { createServerCaller } from '@modules-fm/orpc/client/server';

import { CustomDomain } from './_components/custom-domain';
import { DomainsList } from './_components/domains-list';

export const metadata = { title: 'Domains · modules.fm' };

/**
 * `/dashboard/domains` — custom-domain management surface for the
 * signed-in user's current tenant.
 *
 * Loads the user's first tenant (the same single-tenant simplification
 * the server actions use — tenant switcher UI lands later), sets
 * `x-tenant-id`, and lists existing `custom_domains` rows alongside the
 * `<CustomDomain />` block for adding a new one.
 *
 * The dashboard layout already runs `requireSession()`; we don't re-gate
 * here.
 */
export default async function DomainsPage() {
  const incoming = await nextHeaders();
  const preCaller = await createServerCaller(incoming);
  const myTenants = await preCaller.tenants.listMine();
  const first = myTenants[0];

  if (!first) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-8 py-10">
        <h1 className="text-3xl font-semibold tracking-tight">Domains</h1>
        <p className="text-muted-foreground text-sm">
          You&apos;re not a member of any tenant yet. Seed one (
          <code className="bg-muted rounded px-1 py-0.5 font-mono text-xs">
            pnpm db:seed
          </code>
          ) or create one once the tenant-creation UI lands.
        </p>
      </div>
    );
  }

  const scoped = new Headers(incoming);
  scoped.set('x-tenant-id', first.tenant.id);
  const caller = await createServerCaller(scoped);
  // `removed` rows are kept in the DB for audit but hidden from the
  // management UI (per update_14's status-mapping table).
  const rows = (await caller.domains.list()).filter(
    (r) => r.status !== 'removed',
  );

  return (
    <div className="mx-auto max-w-4xl space-y-8 px-4 py-10 sm:px-6 md:px-8">
      <div className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Domains</h1>
        <p className="text-muted-foreground text-sm">
          Custom domains for{' '}
          <span className="font-mono">{first.tenant.name}</span>. Add a domain,
          set the DNS records, then click Verify to make it live.
        </p>
      </div>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Add a domain</h2>
        <CustomDomain />
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-medium">Your domains</h2>
        <DomainsList
          rows={rows.map((r) => ({
            id: r.id,
            domain: r.domain,
            status: r.status,
            isApex: r.isApex,
            createdAt: r.createdAt,
          }))}
        />
      </section>
    </div>
  );
}
