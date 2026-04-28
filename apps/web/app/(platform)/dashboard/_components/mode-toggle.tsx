'use client';

/**
 * Dashboard sidebar light/dark/system toggle. Mounts in
 * `<SidebarFooter>` of `app-sidebar.tsx` and is hidden when the
 * sidebar is collapsed (matching `<UserEmailRow>` — see app-sidebar
 * for the pattern).
 *
 * The visual is a 3-icon radio pill (Monitor / Sun / Moon) sourced
 * from https://21st.dev/r/sshahaider/toggle-theme, lifted into our
 * shadcn primitives at `@modules-fm/ui/components/toggle-theme`.
 * The `<next-themes>` hook is shared with the rest of the dashboard
 * — the underlying `<ThemeProvider>` is mounted in
 * `apps/web/app/providers.tsx`.
 */

import { useSidebar } from '@modules-fm/ui/components/sidebar';
import { ToggleTheme } from '@modules-fm/ui/components/toggle-theme';

export function ModeToggle() {
  const { state, isMobile } = useSidebar();

  // Hide when the sidebar is in icon-only collapsed state (desktop only —
  // mobile uses an off-canvas Sheet that always shows full labels).
  if (state === 'collapsed' && !isMobile) return null;

  return (
    <div className="flex justify-center px-2 py-1">
      <ToggleTheme />
    </div>
  );
}
