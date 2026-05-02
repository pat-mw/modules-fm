'use client';

/**
 * Sidebar-aware wrapper around `<ToggleTheme>`. Hides itself when
 * the parent `<SidebarProvider>` is in icon-only collapsed state
 * (desktop only — mobile uses an off-canvas Sheet that always
 * shows full labels), matching the existing `<UserEmailRow>`
 * convention in dashboard sidebars.
 *
 * Drop into a `<SidebarMenuItem>` inside `<SidebarFooter>`. Must
 * be rendered under a `<SidebarProvider>` — `useSidebar()` will
 * throw otherwise. Light/dark/system state lives in `next-themes`
 * (mount `<ThemeProvider>` once at the app root).
 */

import { useSidebar } from '@modules-fm/ui/components/sidebar';
import { ToggleTheme } from '@modules-fm/ui/components/toggle-theme';

export function SidebarModeToggle() {
  const { state, isMobile } = useSidebar();

  if (state === 'collapsed' && !isMobile) return null;

  return (
    <div className="flex justify-center px-2 py-1">
      <ToggleTheme />
    </div>
  );
}
