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
  // Chrome theme emission lives one level up in
  // `dashboard/layout.tsx` so it covers full-viewport surfaces
  // outside the `(shell)` route group (e.g. the page builder at
  // `pages/[pageId]/*`). Sidebar still needs `tenantModules.list`
  // for the badge count.
  if (first) {
    const scoped = new Headers(incoming);
    scoped.set('x-tenant-id', first.id);
    const scopedCaller = await createServerCaller(scoped);
    const modules = await scopedCaller.tenantModules.list();
    moduleCount = modules.length;
  }

  // Force the wrapper to a fixed viewport height so child pages that
  // rely on `h-full` to size internal scroll regions (the theme
  // editor's left controls column + right preview, the page-builder
  // shells when they later move under this layout, etc.) get a real
  // bounded height to descend from. The shadcn primitive sets
  // `min-h-svh` by default — fine for short content, but `h-full`
  // resolves to 0 underneath an unbounded parent, so the theme
  // editor's inner `overflow-y-auto` panels collapse and the page
  // grows the document instead of scrolling inside.
  //
  // The pattern matches the prior shell's `fixed inset-0` wrapper +
  // `<main h-full overflow-y-auto>` model: window can't scroll, the
  // children container does.
  return (
    <SidebarProvider defaultOpen={defaultOpen} className="h-svh">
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
      <SidebarInset className="h-svh overflow-hidden">
        <ShellHeader />
        {/* `min-w-0` prevents the classic Tailwind flex shrinking
            gotcha: a flex item's default `min-width: auto` resolves
            to min-content, which lets descendants with wide
            intrinsic content (long `<select>` options, monospace
            slugs, etc.) push the page wrapper past the viewport on
            narrow screens. With min-w-0 the scroll container can
            actually shrink to its parent's width. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
