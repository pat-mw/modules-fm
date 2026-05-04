import { headers as nextHeaders } from 'next/headers';

import { getUser } from '@modules-fm/auth/server';
import type { NavMode, TenantTheme } from '@modules-fm/db/schema/core';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { parseNavMode } from '../../_lib/nav-mode';
import { DashboardThemeToggle } from './_components/dashboard-theme-toggle';
import { NavModeSetting } from './_components/nav-mode-setting';

export const metadata = { title: 'Settings · modules.fm' };

/**
 * `true` when the tenant has saved at least one shadcn-var override
 * in either light or dark mode. Used to warn the user when they
 * enable the dashboard-chrome theme but haven't actually customised
 * anything (the chrome will look identical to platform defaults).
 */
function hasThemeOverrides(theme: TenantTheme): boolean {
  const light = theme.vars?.light ?? {};
  const dark = theme.vars?.dark ?? {};
  return Object.keys(light).length > 0 || Object.keys(dark).length > 0;
}

export default async function DashboardSettings() {
  const incoming = await nextHeaders();
  const caller = await createServerCaller(incoming);
  const [user, myTenants] = await Promise.all([
    getUser(),
    caller.tenants.listMine(),
  ]);
  const first = myTenants[0];

  // Tenant-scoped caller for the settings row. Mirrors the
  // (shell)/layout.tsx pattern.
  let tenantPrefs: { dashboardChromeTheme?: boolean; navMode?: NavMode } = {};
  if (first) {
    const scoped = new Headers(incoming);
    scoped.set('x-tenant-id', first.tenant.id);
    const scopedCaller = await createServerCaller(scoped);
    const settings = await scopedCaller.tenantSettings.get();
    tenantPrefs = settings.preferences ?? {};
  }
  const themeOverridden = first ? hasThemeOverrides(first.tenant.theme) : false;
  const navMode = parseNavMode(tenantPrefs.navMode);

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-8 py-10">
      <header className="space-y-1">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-muted-foreground text-sm">
          Your account, tenant details, and dashboard preferences.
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

      {first ? (
        <section className="border-border/60 bg-card space-y-4 rounded-lg border p-6">
          <h2 className="text-sm font-medium">Theme on dashboard</h2>
          <DashboardThemeToggle
            initial={tenantPrefs.dashboardChromeTheme ?? false}
            showNoThemeWarning={!themeOverridden}
          />
        </section>
      ) : null}

      {first ? (
        <section className="border-border/60 bg-card space-y-4 rounded-lg border p-6">
          <h2 className="text-sm font-medium">Navigation</h2>
          <NavModeSetting initial={navMode} />
        </section>
      ) : null}
    </div>
  );
}
