/**
 * Shared prop shape consumed by every dashboard chrome variant
 * (`<DashboardSidebarChrome>`, `<DashboardDockChrome>`, …). Keeping
 * this in one place means the dispatcher in `(shell)/layout.tsx`
 * builds the props once and the per-mode chromes destructure what
 * they need.
 */

import type { ReactNode } from 'react';

export type DashboardChromeProps = {
  tenant: { slug: string; name: string; primaryDomain: string | null } | null;
  userEmail: string | null;
  isPlatformAdmin: boolean;
  moduleCount: number;
  /**
   * Persisted from the `sidebar_state` cookie. Sidebar chrome reads
   * it to set `<SidebarProvider defaultOpen>`. Dock chrome ignores
   * it.
   */
  defaultSidebarOpen: boolean;
  children: ReactNode;
};
