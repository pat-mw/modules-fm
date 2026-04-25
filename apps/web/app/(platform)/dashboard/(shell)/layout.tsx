import type { ReactNode } from 'react';
import { headers as nextHeaders } from 'next/headers';

import { getUser } from '@modules-fm/auth/server';
import { createServerCaller } from '@modules-fm/orpc/client/server';

import { Sidebar } from '../_components/sidebar';

/**
 * Dashboard shell. Loads the signed-in user's primary tenant via
 * `tenants.listMine` (single-tenant convention from update_17 — no
 * switcher yet) plus the count of enabled modules for the sidebar
 * badge, and renders the persistent sidebar + main content area around
 * every non-builder `/dashboard/*` page.
 *
 * Auth gating lives one layer up in `dashboard/layout.tsx` so that
 * routes outside this `(shell)` group — specifically the full-viewport
 * page builder at `pages/[pageId]/*` — still inherit `requireSession()`
 * without being wrapped in this chrome.
 *
 * Procedures that need tenant scoping still set `x-tenant-id` at the
 * page level (see `domains/page.tsx`); the layout's tenant fetch is
 * purely for chrome (display name, View-site link, module count).
 */
export default async function DashboardShellLayout({
  children,
}: {
  children: ReactNode;
}) {
  const user = await getUser();
  const incoming = await nextHeaders();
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

  // Shell scroll model: the outer flex container is `h-screen
  // overflow-hidden`, so the document never scrolls past one
  // viewport. The sidebar (already `h-screen` internally with its
  // own `overflow-y-auto` nav scroll) stays pinned; the main pane
  // is `overflow-y-auto` so child pages — including tall ones like
  // /dashboard/theme — scroll INSIDE the content area while the
  // sidebar remains in view. `lg:sticky` patterns inside child
  // routes (e.g. the theme editor's preview card) keep working
  // because they stick to the new scroll container the same way.
  return (
    <div className="bg-background flex h-screen overflow-hidden">
      <Sidebar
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
      <main className="flex-1 overflow-x-hidden overflow-y-auto">
        {children}
      </main>
    </div>
  );
}
