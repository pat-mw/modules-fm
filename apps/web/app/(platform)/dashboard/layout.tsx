import type { ReactNode } from 'react';

import { requireSession } from '@modules-fm/auth/server';

/**
 * Auth-gated layout for the artist dashboard. Calls `requireSession` so any
 * unauthenticated visitor is redirected to `/login?redirectTo=…` before any
 * dashboard RSC renders. The actual dashboard chrome (sidebar, tenant
 * switcher) lands with the page-builder work in a later scratchpad — this
 * is just the auth seam.
 */
export default async function DashboardLayout({ children }: { children: ReactNode }) {
  await requireSession();
  return <div className="min-h-screen">{children}</div>;
}
