import type { ReactNode } from 'react';
import { cookies as nextCookies, headers as nextHeaders } from 'next/headers';

import { getUser } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { DEFAULT_NAV_MODE, parseNavMode } from '../_lib/nav-mode';
import { DashboardDockChrome } from './_components/dashboard-dock-chrome';
import { DashboardSidebarChrome } from './_components/dashboard-sidebar-chrome';
import type { DashboardChromeProps } from './_components/chrome-types';

/**
 * Dashboard shell. Loads the signed-in user's primary tenant via
 * `tenants.listMine` (single-tenant convention from update_17 — no
 * switcher yet), the count of enabled modules for the sidebar
 * badge, and the per-tenant `navMode` preference from
 * `tenantSettings.preferences`. Dispatches to either the sidebar
 * or dock chrome — both consume the same `DashboardChromeProps`
 * shape so adding a future mode (`topbar`, `command`, …) is one
 * `NAV_MODES` append + one new chrome component + one branch
 * here.
 *
 * The `sidebar_state` cookie still drives the sidebar variant's
 * collapse state on first paint; the dock variant ignores it.
 *
 * Auth gating lives one layer up in `dashboard/layout.tsx` so that
 * routes outside this `(shell)` group — specifically the full-viewport
 * page builder at `pages/[pageId]/*` — still inherit `requireSession()`
 * without being wrapped in this chrome.
 */
export default async function DashboardShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  const [user, cookieStore, incoming] = await Promise.all([
    getUser(),
    nextCookies(),
    nextHeaders(),
  ]);

  // `sidebar_state=false` ⇒ user collapsed the sidebar. Default open.
  const defaultSidebarOpen = cookieStore.get('sidebar_state')?.value !== 'false';

  const caller = await createServerCaller(incoming);
  const [myTenants, whoami] = await Promise.all([
    caller.tenants.listMine(),
    caller.auth.whoami(),
  ]);
  const first = myTenants[0]?.tenant ?? null;

  let moduleCount = 0;
  let navMode = DEFAULT_NAV_MODE;
  // Chrome theme emission lives one level up in
  // `dashboard/layout.tsx` so it covers full-viewport surfaces
  // outside the `(shell)` route group (e.g. the page builder at
  // `pages/[pageId]/*`). Sidebar still needs `tenantModules.list`
  // for the badge count, and we read the nav-mode preference from
  // the same scoped caller in one round-trip.
  if (first) {
    const scoped = new Headers(incoming);
    scoped.set('x-tenant-id', first.id);
    const scopedCaller = await createServerCaller(scoped);
    const [modules, settings] = await Promise.all([
      scopedCaller.tenantModules.list(),
      scopedCaller.tenantSettings.get(),
    ]);
    moduleCount = modules.length;
    navMode = parseNavMode(settings.preferences?.navMode);
  }

  const chromeProps: DashboardChromeProps = {
    tenant: first
      ? {
          slug: first.slug,
          name: first.name,
          primaryDomain: first.primaryDomain,
        }
      : null,
    userEmail: user?.email ?? null,
    isPlatformAdmin: whoami?.isPlatformAdmin ?? false,
    moduleCount,
    defaultSidebarOpen,
    children,
  };

  return navMode === 'dock' ? (
    <DashboardDockChrome {...chromeProps} />
  ) : (
    <DashboardSidebarChrome {...chromeProps} />
  );
}
