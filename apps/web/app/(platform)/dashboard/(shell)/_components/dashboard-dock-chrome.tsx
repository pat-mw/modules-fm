'use client';

/**
 * Dock chrome — the floating Spotlight Navbar variant. Selected
 * via `tenantSettings.preferences.navMode === 'dock'`. Sibling of
 * `<DashboardSidebarChrome>`; both consume `DashboardChromeProps`.
 *
 * Layout: full-viewport content area, dock floats fixed at the
 * bottom of the viewport. There's intentionally no top header —
 * the dock IS the chrome. (The sidebar variant's `<ShellHeader>`
 * lives inside `<SidebarProvider>` to host `<SidebarTrigger>`,
 * which has no analogue in dock mode.)
 *
 * The dock cluster groups three primitives:
 *   - `<SpotlightNavbar>` — the primary nav cells.
 *   - `<DockUtilityPopover>` — overflow surface for email, View
 *     Site, admin link, sign out.
 *   - `<ToggleTheme>` — the same system/light/dark radio used
 *     in the sidebar variant's footer.
 */

import { usePathname, useRouter } from 'next/navigation';
import { useMemo } from 'react';

import { ToggleTheme } from '@modules-fm/ui/components/toggle-theme';

import {
  ADMIN_ITEM,
  NAV_ITEMS,
  isNavItemActive,
  type NavItem,
} from '../../_components/nav-items';
import { DockUtilityPopover } from '../../_components/dock-utility-popover';
import { SpotlightNavbar } from '../../_components/spotlight-navbar';
import './../../_components/dock.css';
import type { DashboardChromeProps } from './chrome-types';

export function DashboardDockChrome({
  tenant,
  userEmail,
  isPlatformAdmin,
  children,
}: DashboardChromeProps) {
  const pathname = usePathname();
  const router = useRouter();

  // Build the nav-cell list once per render — admin is a conditional
  // tail entry, matching how `<AppSidebar>` renders it.
  const items: NavItem[] = useMemo(
    () => (isPlatformAdmin ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS),
    [isPlatformAdmin],
  );

  const activeIndex = useMemo(() => {
    const found = items.findIndex((item) =>
      isNavItemActive(pathname, item.href),
    );
    return found >= 0 ? found : 0;
  }, [items, pathname]);

  const handleItemClick = (item: NavItem) => {
    router.push(item.href);
  };

  return (
    <div className="dashboard-dock relative flex h-svh flex-col overflow-hidden">
      {/* `min-w-0` matches the sidebar variant's flex-shrink guard.
          See `dashboard-sidebar-chrome.tsx` for the explanation. */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto">
        {children}
      </main>
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center">
        <div className="pointer-events-auto flex items-center gap-2">
          <SpotlightNavbar
            items={items}
            defaultActiveIndex={activeIndex}
            onItemClick={handleItemClick}
          />
          <DockUtilityPopover
            tenant={tenant}
            userEmail={userEmail}
            isPlatformAdmin={isPlatformAdmin}
          />
          <ToggleTheme />
        </div>
      </div>
    </div>
  );
}
