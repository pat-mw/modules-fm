import {
  SidebarInset,
  SidebarProvider,
} from '@modules-fm/ui/components/sidebar';

import { AppSidebar } from '../../_components/app-sidebar';
import { ShellHeader } from '../../_components/shell-header';
import type { DashboardChromeProps } from './chrome-types';

/**
 * Sidebar chrome — the shadcn `Sidebar` primitive (collapsible="icon"
 * on desktop, off-canvas Sheet on mobile via `useIsMobile`). Lifted
 * verbatim out of `(shell)/layout.tsx` as part of the nav-mode
 * dispatch refactor — no behavioural change vs. the pre-refactor
 * inline tree.
 *
 * Sibling: `<DashboardDockChrome>` for the floating Spotlight Navbar
 * variant. Both consume the same `DashboardChromeProps` shape.
 */
export function DashboardSidebarChrome({
  tenant,
  userEmail,
  isPlatformAdmin,
  moduleCount,
  defaultSidebarOpen,
  children,
}: DashboardChromeProps) {
  return (
    <SidebarProvider defaultOpen={defaultSidebarOpen} className="h-svh">
      <AppSidebar
        tenant={tenant}
        userEmail={userEmail}
        isPlatformAdmin={isPlatformAdmin}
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
