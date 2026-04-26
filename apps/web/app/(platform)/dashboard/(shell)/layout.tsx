import type { ReactNode } from 'react';
import { cookies as nextCookies, headers as nextHeaders } from 'next/headers';

import { getUser } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';
import {
  SidebarInset,
  SidebarProvider,
} from '@modules-fm/ui/components/sidebar';

import { AppSidebar } from '../_components/app-sidebar';
import { ShellHeader } from '../_components/shell-header';

/**
 * Dashboard shell. Loads the signed-in user's primary tenant via
 * `tenants.listMine` (single-tenant convention from update_17 — no
 * switcher yet) plus the count of enabled modules for the sidebar
 * badge, and renders the persistent sidebar + main content area around
 * every non-builder `/dashboard/*` page.
 *
 * The sidebar is the shadcn `Sidebar` primitive (collapsible="icon"
 * on desktop, off-canvas Sheet on mobile via `useIsMobile`). Open/closed
 * state is persisted in the `sidebar_state` cookie so it survives
 * navigation + reloads. The cookie is read here on the server so the
 * initial render matches the user's last choice — no flash from
 * default-open to collapsed.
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
  const defaultOpen = cookieStore.get('sidebar_state')?.value !== 'false';

  const caller = await createServerCaller(incoming);
  const [myTenants, whoami] = await Promise.all([
    caller.tenants.listMine(),
    caller.auth.whoami(),
  ]);
  const first = myTenants[0]?.tenant ?? null;

  let moduleCount = 0;
  if (first) {
    const scoped = new Headers(incoming);
    scoped.set('x-tenant-id', first.id);
    const scopedCaller = await createServerCaller(scoped);
    const modules = await scopedCaller.tenantModules.list();
    moduleCount = modules.length;
  }

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <AppSidebar
        tenant={
          first
            ? {
                slug: first.slug,
                name: first.name,
                primaryDomain: first.primaryDomain,
              }
            : null
        }
        userEmail={user?.email ?? null}
        isPlatformAdmin={whoami?.isPlatformAdmin ?? false}
        moduleCount={moduleCount}
      />
      <SidebarInset>
        <ShellHeader />
        {children}
      </SidebarInset>
    </SidebarProvider>
  );
}
