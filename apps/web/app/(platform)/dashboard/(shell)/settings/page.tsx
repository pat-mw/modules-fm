import { headers as nextHeaders } from 'next/headers';

import { getUser } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

export const metadata = { title: 'Settings · modules.fm' };

export default async function DashboardSettings() {
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const [user, myTenants] = await Promise.all([
    getUser(),
    caller.tenants.listMine(),
  ]);
  const first = myTenants[0];

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Your account and tenant details. Editing lands in a later slice — the
          current surface is read-only.
        </p>
      </header>

      <section className="border-border/60 bg-card space-y-4 rounded-lg border p-6">
        <h2 className="text-sm font-medium">Account</h2>
        <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Email</dt>
          <dd className="font-mono">{user?.email ?? '—'}</dd>
        </dl>
      </section>

      {first ? (
        <section className="border-border/60 bg-card space-y-4 rounded-lg border p-6">
          <h2 className="text-sm font-medium">Tenant</h2>
          <dl className="grid grid-cols-[120px_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Name</dt>
            <dd>{first.tenant.name}</dd>
            <dt className="text-muted-foreground">Slug</dt>
            <dd className="font-mono">{first.tenant.slug}</dd>
            <dt className="text-muted-foreground">Role</dt>
            <dd className="font-mono">{first.role}</dd>
            <dt className="text-muted-foreground">Primary domain</dt>
            <dd className="font-mono">{first.tenant.primaryDomain ?? '—'}</dd>
          </dl>
        </section>
      ) : null}
    </div>
  );
}
