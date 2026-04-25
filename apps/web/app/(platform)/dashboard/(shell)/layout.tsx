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

  // Shell scroll model — bulletproof variant. The flex+h-screen
  // approach (update_09) proved fragile: in real use the document
  // could still scroll past the sidebar on tall pages.
  //
  // The fix: pin the sidebar with `fixed` positioning. The sidebar
  // is rendered with `fixed left-0 top-0 h-dvh` so it stays glued
  // to the viewport regardless of any ancestor's overflow rules
  // (and `dvh` accounts for mobile browser chrome on iOS).
  //
  // The `<main>` pane is offset by the sidebar's width (`pl-60`)
  // and clamped to `h-dvh overflow-y-auto`, so child pages —
  // including tall ones like /dashboard/theme — scroll INSIDE
  // the content area while the sidebar remains pinned.
  //
  // `lg:sticky` patterns inside child routes (e.g. the theme
  // editor's preview card) keep working because they stick to
  // `<main>`'s scroll container the same way they would stick
  // to the document.
  return (
    <div className="bg-background">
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
      <main className="h-dvh overflow-x-hidden overflow-y-auto pl-60">
        {children}
      </main>
    </div>
  );
}
